import { Router } from "express";
import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "../config/db";
import { requireAdmin } from "../middleware/authMiddleware";

interface BatchHistoryRow extends RowDataPacket {
  batch_id: number;
  user_id: number;
  material_name: string;
  initial_weight: number | string;
  target_weight: number | string;
  target_humidity_min: number | string;
  target_humidity_max: number | string;
  start_time: string;
  end_time: string | null;
  batch_status: string;
}

interface SensorLogRow extends RowDataPacket {
  log_id: number;
  batch_id: number;
  node_id: string;
  temp_in: number | string | null;
  temp_out: number | string | null;
  humidity: number | string | null;
  weight: number | string | null;
  fan_rpm: number | string | null;
  energy_kwh: number | string | null;
  recorded_at: string;
}

const router = Router();
const COMPLETED_BATCH_STATUS = "เสร็จสิ้น";

function parseBatchId(value: string): number | null {
  const batchId = Number(value);
  return Number.isSafeInteger(batchId) && batchId > 0 ? batchId : null;
}

router.get("/", async (request, response) => {
  const searchValue = request.query.search;
  if (searchValue !== undefined && typeof searchValue !== "string") {
    response.status(400).json({ error: "พารามิเตอร์ค้นหาไม่ถูกต้อง" });
    return;
  }
  const search = searchValue?.trim() ?? "";
  if (search.length > 100) {
    response.status(400).json({ error: "คำค้นหาต้องมีความยาวไม่เกิน 100 ตัวอักษร" });
    return;
  }

  try {
    const searchClause = search ? "AND material_name LIKE ?" : "";
    const parameters = search
      ? [COMPLETED_BATCH_STATUS, `%${search}%`]
      : [COMPLETED_BATCH_STATUS];
    const [batches] = await db.execute<BatchHistoryRow[]>(
      `SELECT batch_id, user_id, material_name, initial_weight, target_weight,
              target_humidity_min, target_humidity_max, start_time, end_time,
              batch_status
       FROM drying_batches
       WHERE batch_status = ? ${searchClause}
       ORDER BY start_time DESC, batch_id DESC`,
      parameters,
    );
    response.json(batches);
  } catch (error) {
    console.error("Failed to fetch drying history:", error);
    response.status(500).json({ error: "Failed to fetch drying history" });
  }
});

router.get("/:batchId/logs", async (request, response) => {
  const batchId = parseBatchId(request.params.batchId);
  if (batchId === null) {
    response.status(400).json({ error: "รหัสรอบการอบไม่ถูกต้อง" });
    return;
  }

  const fullValue = request.query.full;
  if (
    fullValue !== undefined &&
    !["true", "false", "1", "0"].includes(String(fullValue))
  ) {
    response.status(400).json({ error: "พารามิเตอร์ full ต้องเป็น true หรือ false" });
    return;
  }
  const full = fullValue === "true" || fullValue === "1";

  try {
    const [batches] = await db.execute<RowDataPacket[]>(
      "SELECT batch_id, batch_status FROM drying_batches WHERE batch_id = ?",
      [batchId],
    );
    if (batches.length === 0) {
      response.status(404).json({ error: "ไม่พบรอบการอบที่ระบุ" });
      return;
    }
    if (batches[0].batch_status !== COMPLETED_BATCH_STATUS) {
      response.status(409).json({ error: "แสดงประวัติได้เฉพาะรอบการอบที่เสร็จสิ้นแล้ว" });
      return;
    }

    const [logs] = await db.execute<SensorLogRow[]>(
      `SELECT log_id, batch_id, node_id, temp_in, temp_out, humidity,
              weight, fan_rpm, energy_kwh, recorded_at
       FROM sensor_logs
       WHERE batch_id = ?
       ORDER BY recorded_at DESC, log_id DESC ${full ? "" : "LIMIT 100"}`,
      [batchId],
    );
    response.json(logs);
  } catch (error) {
    console.error("Failed to fetch sensor history:", error);
    response.status(500).json({ error: "Failed to fetch sensor history" });
  }
});

router.post("/bulk-delete", requireAdmin, async (request, response) => {
  const batchIds: unknown = request.body?.batch_ids;
  if (
    !Array.isArray(batchIds) ||
    batchIds.length === 0 ||
    batchIds.length > 500 ||
    batchIds.some((id) => !Number.isSafeInteger(id) || Number(id) <= 0)
  ) {
    response.status(400).json({ error: "batch_ids must contain 1 to 500 valid IDs" });
    return;
  }
  const ids = [...new Set(batchIds as number[])];
  if (ids.length !== batchIds.length) {
    response.status(400).json({ error: "batch_ids must not contain duplicates" });
    return;
  }

  let connection: PoolConnection | undefined;
  let transactionStarted = false;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const placeholders = ids.map(() => "?").join(", ");
    const [batches] = await connection.execute<BatchHistoryRow[]>(
      `SELECT batch_id, user_id, material_name, initial_weight, target_weight,
              target_humidity_min, target_humidity_max, start_time, end_time,
              batch_status
       FROM drying_batches
       WHERE batch_id IN (${placeholders})
       FOR UPDATE`,
      ids,
    );
    if (batches.length !== ids.length) {
      await connection.rollback();
      transactionStarted = false;
      response.status(404).json({ error: "ไม่พบรอบการอบอย่างน้อยหนึ่งรายการ" });
      return;
    }
    if (batches.some((batch) => batch.batch_status !== COMPLETED_BATCH_STATUS)) {
      await connection.rollback();
      transactionStarted = false;
      response.status(409).json({ error: "ลบได้เฉพาะรอบการอบที่เสร็จสิ้นแล้ว" });
      return;
    }

    const [logResult] = await connection.execute<ResultSetHeader>(
      `DELETE FROM sensor_logs WHERE batch_id IN (${placeholders})`,
      ids,
    );
    const [batchResult] = await connection.execute<ResultSetHeader>(
      `DELETE FROM drying_batches
       WHERE batch_id IN (${placeholders}) AND batch_status = ?`,
      [...ids, COMPLETED_BATCH_STATUS],
    );
    if (batchResult.affectedRows !== ids.length) {
      throw new Error("Not all selected completed batches were deleted");
    }

    await connection.commit();
    transactionStarted = false;
    response.json({
      deleted_batches: batchResult.affectedRows,
      deleted_sensor_logs: logResult.affectedRows,
    });
  } catch (error) {
    if (transactionStarted && connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Failed to roll back bulk history deletion:", rollbackError);
      }
    }
    console.error("Failed to bulk delete drying history:", error);
    response.status(500).json({ error: "Failed to bulk delete drying history" });
  } finally {
    connection?.release();
  }
});

router.delete("/:batchId", requireAdmin, async (request, response) => {
  const batchId = parseBatchId(request.params.batchId);
  if (batchId === null) {
    response.status(400).json({ error: "รหัสรอบการอบไม่ถูกต้อง" });
    return;
  }

  let connection: PoolConnection | undefined;
  let transactionStarted = false;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;

    const [batches] = await connection.execute<BatchHistoryRow[]>(
      `SELECT batch_id, user_id, material_name, initial_weight, target_weight,
              target_humidity_min, target_humidity_max, start_time, end_time,
              batch_status
       FROM drying_batches
       WHERE batch_id = ?
       FOR UPDATE`,
      [batchId],
    );
    if (batches.length === 0) {
      await connection.rollback();
      transactionStarted = false;
      response.status(404).json({ error: "ไม่พบรอบการอบที่ระบุ" });
      return;
    }
    if (batches[0].batch_status !== COMPLETED_BATCH_STATUS) {
      await connection.rollback();
      transactionStarted = false;
      response.status(409).json({ error: "ลบได้เฉพาะรอบการอบที่เสร็จสิ้นแล้ว" });
      return;
    }

    const [logResult] = await connection.execute<ResultSetHeader>(
      "DELETE FROM sensor_logs WHERE batch_id = ?",
      [batchId],
    );
    const [batchResult] = await connection.execute<ResultSetHeader>(
      "DELETE FROM drying_batches WHERE batch_id = ? AND batch_status = ?",
      [batchId, COMPLETED_BATCH_STATUS],
    );
    if (batchResult.affectedRows !== 1) {
      throw new Error("Completed drying batch could not be deleted");
    }

    await connection.commit();
    transactionStarted = false;
    response.json({
      batch_id: batchId,
      deleted_sensor_logs: logResult.affectedRows,
    });
  } catch (error) {
    if (transactionStarted && connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Failed to roll back drying history deletion:", rollbackError);
      }
    }
    console.error("Failed to delete drying history:", error);
    response.status(500).json({ error: "Failed to delete drying history" });
  } finally {
    connection?.release();
  }
});

export default router;
