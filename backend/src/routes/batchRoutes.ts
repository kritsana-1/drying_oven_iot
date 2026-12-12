import { Router } from "express";
import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "../config/db";
import {
  getAuthenticatedUser,
  requireAdmin,
} from "../middleware/authMiddleware";
import { parseNewBatch } from "./routeValidation";

interface BatchRow extends RowDataPacket {
  batch_id: number;
  user_id: number;
  material_name: string;
  initial_weight: number | string;
  target_humidity_min: number | string;
  target_humidity_max: number | string;
  target_weight: number | string;
  start_time: string;
  end_time: string | null;
  batch_status: string;
}

interface UserRow extends RowDataPacket {
  user_id: number;
}

const router = Router();
const ACTIVE_BATCH_STATUS = "กำลังดำเนินการ";
const COMPLETED_BATCH_STATUS = "เสร็จสิ้น";
const ACTIVE_BATCH_LOCK = "drying_oven_iot_active_batch";

router.use(requireAdmin);

async function acquireActiveBatchLock(
  connection: PoolConnection,
): Promise<boolean> {
  const [rows] = await connection.query<RowDataPacket[]>(
    "SELECT GET_LOCK(?, 10) AS acquired",
    [ACTIVE_BATCH_LOCK],
  );
  return Number(rows[0]?.acquired) === 1;
}

async function releaseActiveBatchLock(
  connection: PoolConnection,
  acquired: boolean,
): Promise<boolean> {
  if (!acquired) return true;
  try {
    const [rows] = await connection.query<RowDataPacket[]>(
      "SELECT RELEASE_LOCK(?) AS released",
      [ACTIVE_BATCH_LOCK],
    );
    const released = Number(rows[0]?.released) === 1;
    if (!released) {
      console.error("MySQL did not release the active batch lock");
    }
    return released;
  } catch (error) {
    console.error("Failed to release active batch lock:", error);
    return false;
  }
}

router.get("/", async (_request, response) => {
  try {
    const [batches] = await db.query<BatchRow[]>(
      `SELECT batch_id, user_id, material_name, initial_weight, target_weight,
              target_humidity_min, target_humidity_max, start_time, end_time,
              batch_status
       FROM drying_batches
       ORDER BY start_time DESC, batch_id DESC`,
    );
    response.json(batches);
  } catch (error) {
    console.error("Failed to fetch drying batches:", error);
    response.status(500).json({ error: "Failed to fetch drying batches" });
  }
});

router.post("/", async (request, response) => {
  const authenticatedUser = getAuthenticatedUser(request);
  if (!authenticatedUser) {
    response.status(401).json({ error: "Authentication required" });
    return;
  }
  const body =
    typeof request.body === "object" && request.body !== null
      ? { ...request.body, user_id: authenticatedUser.user_id }
      : request.body;
  const batch = parseNewBatch(body);
  if (typeof batch === "string") {
    response.status(400).json({ error: batch });
    return;
  }

  let connection: PoolConnection | undefined;
  let lockAcquired = false;
  let transactionStarted = false;
  try {
    const [users] = await db.query<UserRow[]>(
      "SELECT user_id FROM users WHERE user_id = ? LIMIT 1",
      [batch.user_id],
    );
    if (users.length === 0) {
      response.status(400).json({ error: "ไม่พบผู้ใช้ตามรหัสที่ระบุ" });
      return;
    }

    connection = await db.getConnection();
    lockAcquired = await acquireActiveBatchLock(connection);
    if (!lockAcquired) {
      response.status(503).json({ error: "ระบบไม่สามารถเริ่มรอบการอบได้ในขณะนี้" });
      return;
    }

    await connection.beginTransaction();
    transactionStarted = true;
    const [activeBatches] = await connection.query<BatchRow[]>(
      `SELECT batch_id
       FROM drying_batches
       WHERE batch_status = ?
       LIMIT 1
       FOR UPDATE`,
      [ACTIVE_BATCH_STATUS],
    );
    if (activeBatches.length > 0) {
      await connection.rollback();
      transactionStarted = false;
      response.status(409).json({ error: "มีรอบการอบที่กำลังดำเนินการอยู่แล้ว" });
      return;
    }

    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO drying_batches
         (user_id, material_name, initial_weight, target_weight,
          target_humidity_min, target_humidity_max, start_time, batch_status)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), ?)`,
      [
        batch.user_id,
        batch.material_name,
        batch.initial_weight,
        batch.target_weight,
        batch.target_humidity_min,
        batch.target_humidity_max,
        ACTIVE_BATCH_STATUS,
      ],
    );
    const [createdBatches] = await connection.execute<BatchRow[]>(
      `SELECT batch_id, user_id, material_name, initial_weight, target_weight,
              target_humidity_min, target_humidity_max, start_time, end_time,
              batch_status
       FROM drying_batches
       WHERE batch_id = ?`,
      [result.insertId],
    );
    if (!createdBatches[0]) {
      throw new Error("Created drying batch could not be retrieved");
    }
    await connection.commit();
    transactionStarted = false;

    response.status(201).json(createdBatches[0]);
  } catch (error) {
    if (transactionStarted && connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Failed to roll back batch creation:", rollbackError);
      }
    }
    console.error("Failed to start drying batch:", error);
    response.status(500).json({ error: "Failed to start drying batch" });
  } finally {
    if (connection) {
      const released = await releaseActiveBatchLock(connection, lockAcquired);
      if (lockAcquired && !released) connection.destroy();
      else connection.release();
    }
  }
});

router.patch("/:id/end", async (request, response) => {
  const batchId = Number(request.params.id);
  if (!Number.isSafeInteger(batchId) || batchId <= 0) {
    response.status(400).json({ error: "รหัสรอบการอบไม่ถูกต้อง" });
    return;
  }

  let connection: PoolConnection | undefined;
  let lockAcquired = false;
  let transactionStarted = false;
  try {
    connection = await db.getConnection();
    lockAcquired = await acquireActiveBatchLock(connection);
    if (!lockAcquired) {
      response.status(503).json({ error: "ระบบไม่สามารถปิดรอบการอบได้ในขณะนี้" });
      return;
    }

    await connection.beginTransaction();
    transactionStarted = true;
    const [result] = await connection.execute<ResultSetHeader>(
      `UPDATE drying_batches
       SET batch_status = ?, end_time = NOW()
       WHERE batch_id = ? AND batch_status = ?`,
      [COMPLETED_BATCH_STATUS, batchId, ACTIVE_BATCH_STATUS],
    );

    if (result.affectedRows === 0) {
      const [batches] = await connection.execute<BatchRow[]>(
        "SELECT batch_id, batch_status FROM drying_batches WHERE batch_id = ?",
        [batchId],
      );
      await connection.rollback();
      transactionStarted = false;
      if (batches.length === 0) {
        response.status(404).json({ error: "ไม่พบรอบการอบที่ระบุ" });
      } else {
        response.status(409).json({ error: "รอบการอบนี้ไม่ได้อยู่ในสถานะกำลังดำเนินการ" });
      }
      return;
    }

    await connection.commit();
    transactionStarted = false;
    response.json({
      batch_id: batchId,
      batch_status: COMPLETED_BATCH_STATUS,
    });
  } catch (error) {
    if (transactionStarted && connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Failed to roll back batch completion:", rollbackError);
      }
    }
    console.error("Failed to end drying batch:", error);
    response.status(500).json({ error: "Failed to end drying batch" });
  } finally {
    if (connection) {
      const released = await releaseActiveBatchLock(connection, lockAcquired);
      if (lockAcquired && !released) connection.destroy();
      else connection.release();
    }
  }
});

export default router;
