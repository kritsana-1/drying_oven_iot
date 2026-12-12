import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { db } from "../config/db";

const router = Router();

router.get("/", async (_request, response) => {
  try {
    const [alerts] = await db.query<RowDataPacket[]>(
      `SELECT alert_id, node_id, alert_type, description, created_at
       FROM system_alerts ORDER BY created_at DESC, alert_id DESC`,
    );
    response.json(alerts);
  } catch (error) {
    console.error("Failed to fetch system alerts:", error);
    response.status(500).json({ error: "Failed to fetch system alerts" });
  }
});

export default router;
