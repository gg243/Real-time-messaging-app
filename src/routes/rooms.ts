// src/routes/rooms.ts
import { Router } from "express";
import { prisma } from "../prisma";
import { authenticateToken, AuthRequest } from "../middlewares/auth";

const router = Router();

// Create room (protected)
router.post("/", authenticateToken, async (req: AuthRequest, res) => {
  const { name, isPrivate } = req.body;
  if (!name) return res.status(400).json({ error: "Name required" });

  const room = await prisma.room.create({
    data: { name, isPrivate: !!isPrivate },
  });
  // add creator as member
  if (req.userId) {
    await prisma.roomMember.create({
      data: { roomId: room.id, userId: req.userId },
    });
  }
  res.json({ room });
});

// Join room (protected)
router.post(
  "/:roomId/join",
  authenticateToken,
  async (req: AuthRequest, res) => {
    const { roomId } = req.params;
    const userId = req.userId!;
    const room = await prisma.room.findUnique({
      where: { id: Number(roomId) },
    });
    if (!room) return res.status(404).json({ error: "Room not found" });

    // if private, only allow by invite - for now we require auth (invite logic could be added)
    if (room.isPrivate) {
      // you could validate an invite token here
    }

    const existing = await prisma.roomMember.findUnique({
      where: { roomId_userId: { roomId: Number(roomId), userId } },
    });
    if (existing) return res.status(400).json({ error: "Already a member" });

    const membership = await prisma.roomMember.create({
      data: { roomId: Number(roomId), userId },
    });
    res.json({ membership });
  }
);

// Get rooms for user
router.get("/my", authenticateToken, async (req: AuthRequest, res) => {
  const userId = req.userId!;
  const memberships = await prisma.roomMember.findMany({
    where: { userId },
    include: { room: true },
  });
  res.json({ rooms: memberships.map((m) => m.room) });
});

router.get("/", async (_req, res) => {
  const rooms = await prisma.room.findMany();
  res.json({ rooms });
});

export default router;
