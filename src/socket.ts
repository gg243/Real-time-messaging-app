// src/socket.ts
import { Server as HttpServer } from "http";
import { Server, Socket } from "socket.io";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import { prisma } from "./prisma";
import { allowMessage } from "./utils/rateLimiter";

dotenv.config();
const JWT_SECRET = process.env.JWT_SECRET || "devsecret";

type SocketWithAuth = Socket & { userId?: number };

export function initSocket(server: HttpServer) {
  const io = new Server(server, { cors: { origin: "*" } });

  // presence: map userId -> socket.id(s)
  const online = new Map<number, Set<string>>();

  io.use((socket, next) => {
    const token = (socket.handshake.auth && socket.handshake.auth.token) || (socket.handshake.headers["authorization"] ? (socket.handshake.headers["authorization"] as string).split(" ")[1] : null);
    if (!token) return next(new Error("Authentication error"));
    try {
      const payload = jwt.verify(token, JWT_SECRET) as any;
      (socket as SocketWithAuth).userId = payload.id;
      return next();
    } catch (err) {
      return next(new Error("Authentication error"));
    }
  });

  io.on("connection", (socketRaw: Socket) => {
    const socket = socketRaw as SocketWithAuth;
    const userId = socket.userId!;
    // mark user online
    if (!online.has(userId)) online.set(userId, new Set());
    online.get(userId)!.add(socket.id);

    // broadcast user_status to rooms the user belongs to
    (async () => {
      // update lastSeen not needed while online
      await prisma.user.update({ where: { id: userId }, data: { lastSeen: null } }).catch(()=>{});
      const memberships = await prisma.roomMember.findMany({ where: { userId } });
      for (const m of memberships) {
        io.to(`room_${m.roomId}`).emit("user_status", { userId, status: "online" });
      }
    })();

    socket.on("join_room", async (data: { roomId: number }) => {
      const { roomId } = data;
      // check membership or room privacy
      const room = await prisma.room.findUnique({ where: { id: roomId } });
      if (!room) return socket.emit("error", "Room not found");
      // ensure member
      const member = await prisma.roomMember.findUnique({ where: { roomId_userId: { roomId, userId } } });
      if (!member) {
        // If private, disallow automatic join
        if (room.isPrivate) return socket.emit("error", "Private room - invite required");
        // add membership
        await prisma.roomMember.create({ data: { roomId, userId } });
      }
      socket.join(`room_${roomId}`);
      socket.emit("joined_room", { roomId });
      io.to(`room_${roomId}`).emit("user_status", { userId, status: "online" });
    });

    socket.on("typing", (data: { roomId: number; typing: boolean }) => {
      const { roomId, typing } = data;
      socket.to(`room_${roomId}`).emit("typing", { userId, typing });
    });

    socket.on("send_message", async (data: { roomId: number; content: string }) => {
      const { roomId, content } = data;
      if (!content || !content.trim()) return socket.emit("error", "Empty message");

      // rate limiter
      if (!allowMessage(userId)) return socket.emit("error", "Rate limit exceeded");

      // ensure membership
      const member = await prisma.roomMember.findUnique({ where: { roomId_userId: { roomId, userId } } });
      if (!member) return socket.emit("error", "Not a member of room");

      const message = await prisma.message.create({
        data: { roomId, userId, content }
      });

      const payload = {
        id: message.id,
        roomId,
        userId,
        content,
        createdAt: message.createdAt
      };

      // broadcast to room
      io.to(`room_${roomId}`).emit("receive_message", payload);
    });

    socket.on("disconnect", async () => {
      // remove socket id
      const set = online.get(userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          online.delete(userId);
          // set last seen
          await prisma.user.update({ where: { id: userId }, data: { lastSeen: new Date() } }).catch(()=>{});
          const memberships = await prisma.roomMember.findMany({ where: { userId } });
          for (const m of memberships) {
            io.to(`room_${m.roomId}`).emit("user_status", { userId, status: "offline", lastSeen: new Date() });
          }
        }
      }
    });
  });

  return io;
}
