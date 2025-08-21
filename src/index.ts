// src/index.ts
import express from "express";
import http from "http";
import cors from "cors";
import dotenv from "dotenv";
dotenv.config();

import authRoutes from "./routes/auth";
import roomsRoutes from "./routes/rooms";
import messagesRoutes from "./routes/messages";
import { initSocket } from "./socket";

const app = express();
app.use(cors());
app.use(express.json());

app.use("/auth", authRoutes);
app.use("/rooms", roomsRoutes);
app.use("/messages", messagesRoutes);

app.get("/", (_req, res) => res.send("Chat backend running 🚀"));

const server = http.createServer(app);
const io = initSocket(server);

const PORT = Number(process.env.PORT || 4000);
server.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
