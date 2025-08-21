// src/routes/messages.ts
import { Router } from "express";
import { prisma } from "../prisma";
import { authenticateToken, AuthRequest } from "../middlewares/auth";

const router = Router();

// Send message (REST fallback)
router.post("/", authenticateToken, async (req: AuthRequest, res) => {
  const { roomId, content } = req.body;
  const userId = req.userId!;
  if (!content || !content.trim())
    return res.status(400).json({ error: "Empty message" });

  // rate limiter should be used in socket path; here a simple check
  const message = await prisma.message.create({
    data: { roomId: Number(roomId), userId, content },
  });
  res.json({ message });
});

// Get messages with pagination
router.get("/:roomId", async (req, res) => {
  const { roomId } = req.params;
  const page = Number(req.query.page || 1);
  const pageSize = Number(req.query.pageSize || 50);
  const messages = await prisma.message.findMany({
    where: { roomId: Number(roomId) },
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: { user: { select: { id: true, username: true } } },
  });
  res.json({ messages: messages.reverse() }); // oldest first
});

export default router;
