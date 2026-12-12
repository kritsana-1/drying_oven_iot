import { Router } from "express";
import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "../config/db";
import {
  getAuthenticatedUser,
  requireAdmin,
} from "../middleware/authMiddleware";

interface UserRow extends RowDataPacket {
  user_id: number;
  email: string;
  full_name: string;
  role: "admin" | "user";
  last_login: string | null;
}

const router = Router();
router.use(requireAdmin);

router.get("/", async (_request, response) => {
  try {
    const [users] = await db.execute<UserRow[]>(
      `SELECT user_id, email, full_name, role, last_login
       FROM users ORDER BY full_name, email`,
    );
    response.json(users);
  } catch (error) {
    console.error("Failed to fetch users:", error);
    response.status(500).json({ error: "Failed to fetch users" });
  }
});

router.patch("/:id/role", async (request, response) => {
  const userId = Number(request.params.id);
  const role: unknown = request.body?.role;
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    response.status(400).json({ error: "Invalid user ID" });
    return;
  }
  if (role !== "admin" && role !== "user") {
    response.status(400).json({ error: "Role must be admin or user" });
    return;
  }

  const authenticatedUser = getAuthenticatedUser(request);
  if (!authenticatedUser) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }
  if (userId === authenticatedUser.user_id && role === "user") {
    response.status(403).json({
      error: "ไม่สามารถลดสิทธิ์บัญชีของตนเองได้ ต้องให้ผู้ดูแลระบบท่านอื่นเป็นผู้ดำเนินการ",
    });
    return;
  }

  let connection: PoolConnection | undefined;
  let transactionStarted = false;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;

    await connection.execute<RowDataPacket[]>(
      "SELECT user_id FROM users WHERE role = 'admin' ORDER BY user_id FOR UPDATE",
    );
    const [adminCounts] = await connection.execute<RowDataPacket[]>(
      "SELECT COUNT(*) AS adminCount FROM users WHERE role = 'admin'",
    );
    const adminCount = Number(adminCounts[0]?.adminCount ?? 0);
    const [targetRows] = await connection.execute<UserRow[]>(
      `SELECT user_id, email, full_name, role, last_login
       FROM users WHERE user_id = ? FOR UPDATE`,
      [userId],
    );
    const target = targetRows[0];
    if (!target) {
      await connection.rollback();
      transactionStarted = false;
      response.status(404).json({ error: "User not found" });
      return;
    }

    if (target.role === "admin" && role === "user" && adminCount <= 1) {
      await connection.rollback();
      transactionStarted = false;
      response.status(409).json({
        error: "ไม่สามารถลดสิทธิ์ผู้ดูแลระบบคนสุดท้ายของระบบได้",
      });
      return;
    }

    await connection.execute<ResultSetHeader>(
      "UPDATE users SET role = ? WHERE user_id = ?",
      [role, userId],
    );
    await connection.commit();
    transactionStarted = false;
    response.json({ ...target, role });
  } catch (error) {
    if (transactionStarted && connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Failed to roll back user role update:", rollbackError);
      }
    }
    console.error("Failed to update user role:", error);
    response.status(500).json({ error: "Failed to update user role" });
  } finally {
    connection?.release();
  }
});

export default router;
