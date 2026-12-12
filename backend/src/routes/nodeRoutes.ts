import { Router } from "express";
import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "../config/db";
import { requireAdmin } from "../middleware/authMiddleware";
import { parseNewNode, parseNodeUpdate } from "./routeValidation";

interface NodeRow extends RowDataPacket {
  node_id: string;
  node_name: string;
  position: string;
  status: string;
  last_seen: string | null;
}

const router = Router();

router.use(requireAdmin);

function isDatabaseErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === code
  );
}

router.get("/", async (_request, response) => {
  try {
    const [nodes] = await db.query<NodeRow[]>(
      `SELECT node_id, node_name, COALESCE(position, '') AS position,
              CASE WHEN last_seen >= DATE_SUB(NOW(), INTERVAL 2 MINUTE)
                   THEN 'online' ELSE 'offline' END AS status,
              last_seen
       FROM nodes
       ORDER BY node_id`,
    );
    response.json(nodes);
  } catch (error) {
    console.error("Failed to fetch IoT nodes:", error);
    response.status(500).json({ error: "Failed to fetch IoT nodes" });
  }
});

router.post("/", async (request, response) => {
  const node = parseNewNode(request.body);
  if (typeof node === "string") {
    response.status(400).json({ error: node });
    return;
  }

  try {
    await db.execute(
      `INSERT INTO nodes (node_id, node_name, position, status, last_seen)
       VALUES (?, ?, ?, 'offline', NULL)`,
      [node.node_id, node.node_name, node.position || null],
    );
    response.status(201).json({
      ...node,
      position: node.position,
      status: "offline",
      last_seen: null,
    });
  } catch (error) {
    if (isDatabaseErrorCode(error, "ER_DUP_ENTRY")) {
      response.status(409).json({ error: "รหัสชุดอุปกรณ์นี้มีอยู่แล้ว" });
      return;
    }
    console.error("Failed to create IoT node:", error);
    response.status(500).json({ error: "Failed to create IoT node" });
  }
});

router.put("/:id", async (request, response) => {
  const nodeId = request.params.id.trim();
  if (!nodeId) {
    response.status(400).json({ error: "กรุณาระบุรหัสชุดอุปกรณ์" });
    return;
  }
  const node = parseNodeUpdate(request.body);
  if (typeof node === "string") {
    response.status(400).json({ error: node });
    return;
  }

  try {
    await db.execute(
      `UPDATE nodes
       SET node_name = ?, position = ?
       WHERE node_id = ?`,
      [node.node_name, node.position || null, nodeId],
    );
    const [rows] = await db.execute<NodeRow[]>(
      `SELECT node_id, node_name, COALESCE(position, '') AS position,
              CASE WHEN last_seen >= DATE_SUB(NOW(), INTERVAL 2 MINUTE)
                   THEN 'online' ELSE 'offline' END AS status,
              last_seen
       FROM nodes
       WHERE node_id = ?`,
      [nodeId],
    );
    if (rows.length === 0) {
      response.status(404).json({ error: "ไม่พบชุดอุปกรณ์ที่ระบุ" });
      return;
    }
    response.json(rows[0]);
  } catch (error) {
    console.error("Failed to update IoT node:", error);
    response.status(500).json({ error: "Failed to update IoT node" });
  }
});

router.delete("/:id", async (request, response) => {
  const nodeId = request.params.id.trim();
  if (!nodeId) {
    response.status(400).json({ error: "กรุณาระบุรหัสชุดอุปกรณ์" });
    return;
  }

  let connection: PoolConnection | undefined;
  let transactionStarted = false;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;

    const [nodes] = await connection.execute<NodeRow[]>(
      `SELECT node_id, node_name, position, status, last_seen
       FROM nodes
       WHERE node_id = ?
       FOR UPDATE`,
      [nodeId],
    );
    if (nodes.length === 0) {
      await connection.rollback();
      transactionStarted = false;
      response.status(404).json({ error: "ไม่พบชุดอุปกรณ์ที่ระบุ" });
      return;
    }

    const [logs] = await connection.execute<RowDataPacket[]>(
      "SELECT log_id FROM sensor_logs WHERE node_id = ? LIMIT 1",
      [nodeId],
    );
    if (logs.length > 0) {
      await connection.rollback();
      transactionStarted = false;
      response.status(409).json({
        error: "ไม่สามารถลบชุดอุปกรณ์ที่มีประวัติข้อมูลเซนเซอร์ได้",
      });
      return;
    }

    await connection.execute<ResultSetHeader>(
      "DELETE FROM nodes WHERE node_id = ?",
      [nodeId],
    );
    await connection.commit();
    transactionStarted = false;
    response.json({ message: "ลบชุดอุปกรณ์แล้ว", node_id: nodeId });
  } catch (error) {
    if (transactionStarted && connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Failed to roll back IoT node deletion:", rollbackError);
      }
    }
    if (isDatabaseErrorCode(error, "ER_ROW_IS_REFERENCED_2")) {
      response.status(409).json({
        error: "ไม่สามารถลบชุดอุปกรณ์ที่มีประวัติข้อมูลเซนเซอร์ได้",
      });
      return;
    }
    console.error("Failed to delete IoT node:", error);
    response.status(500).json({ error: "Failed to delete IoT node" });
  } finally {
    connection?.release();
  }
});

export default router;
