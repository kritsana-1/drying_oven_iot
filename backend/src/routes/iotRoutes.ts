import { Router } from "express";
import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "../config/db";

const router = Router();
const sensorFields = [
  "temp_in",
  "temp_out",
  "humidity",
  "weight",
  "fan_rpm",
  "energy_kwh",
] as const;
type SensorField = (typeof sensorFields)[number];
type SensorValues = Partial<Record<SensorField, number | null>>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSensorValues(value: unknown): SensorValues | null {
  if (!isRecord(value)) return null;
  const parsed: SensorValues = {};
  for (const field of sensorFields) {
    const reading = value[field];
    if (reading === undefined) continue;
    if (reading === null) {
      parsed[field] = null;
    } else if (typeof reading === "number" && Number.isFinite(reading)) {
      parsed[field] = reading;
    } else {
      return null;
    }
  }
  if (Object.keys(parsed).length === 0) return null;
  return parsed;
}

async function saveTelemetry(
  connection: PoolConnection,
  batchId: number,
  nodeId: string,
  values: SensorValues,
  synced: boolean,
): Promise<number> {
  const columns = sensorFields.filter((field) => field in values);
  const fields = ["batch_id", "node_id", ...columns, "recorded_at", "is_synced"];
  const placeholders = fields.map(() => "?").join(", ");
  const parameters = [
    batchId,
    nodeId,
    ...columns.map((field) => values[field] ?? null),
    new Date(),
    synced,
  ];
  const [result] = await connection.execute<ResultSetHeader>(
    `INSERT INTO sensor_logs (${fields.join(", ")})
     VALUES (${placeholders})`,
    parameters,
  );
  await connection.execute(
    "UPDATE nodes SET status = 'online', last_seen = NOW() WHERE node_id = ?",
    [nodeId],
  );
  return result.insertId;
}

async function findBatchId(requestedBatchId: unknown): Promise<number | null> {
  if (requestedBatchId !== undefined) {
    const batchId = Number(requestedBatchId);
    if (!Number.isSafeInteger(batchId) || batchId <= 0) return null;
    const [rows] = await db.execute<RowDataPacket[]>(
      "SELECT batch_id FROM drying_batches WHERE batch_id = ?",
      [batchId],
    );
    return rows.length ? batchId : null;
  }
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT batch_id FROM drying_batches
     WHERE batch_status = 'กำลังดำเนินการ'
     ORDER BY batch_id DESC LIMIT 1`,
  );
  return rows[0] ? Number(rows[0].batch_id) : null;
}

router.post("/telemetry", async (request, response) => {
  const body: unknown = request.body;
  const nodeId = isRecord(body) ? body.node_id : undefined;
  const readings = isRecord(body) ? parseSensorValues(body) : null;
  if (typeof nodeId !== "string" || !nodeId.trim() || !readings) {
    response.status(400).json({ error: "Invalid telemetry payload" });
    return;
  }

  let connection: PoolConnection | undefined;
  try {
    const normalizedNodeId = nodeId.trim();
    const [nodes] = await db.execute<RowDataPacket[]>(
      "SELECT node_id FROM nodes WHERE node_id = ? LIMIT 1",
      [normalizedNodeId],
    );
    if (nodes.length === 0) {
      response.status(404).json({ error: "Node not found" });
      return;
    }
    await db.execute(
      "UPDATE nodes SET status = 'online', last_seen = NOW() WHERE node_id = ?",
      [normalizedNodeId],
    );

    const batchId = await findBatchId(isRecord(body) ? body.batch_id : undefined);
    if (!batchId) {
      if (isRecord(body) && body.batch_id !== undefined) {
        response.status(400).json({ error: "Invalid batch_id" });
        return;
      }
      response.json({
        node_id: normalizedNodeId,
        batch_id: null,
        log_id: null,
        stored: false,
        message: "Heartbeat recorded; no active batch is available",
      });
      return;
    }
    connection = await db.getConnection();
    const logId = await saveTelemetry(connection, batchId, normalizedNodeId, readings, false);
    response.status(201).json({
      log_id: logId,
      batch_id: batchId,
      node_id: normalizedNodeId,
      recorded_at: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Failed to save IoT telemetry:", error);
    response.status(500).json({ error: "Failed to save IoT telemetry" });
  } finally {
    connection?.release();
  }
});

router.post("/sync-batch", async (request, response) => {
  const body: unknown = request.body;
  if (!isRecord(body) || typeof body.node_id !== "string" || !body.node_id.trim()) {
    response.status(400).json({ error: "Invalid batch sync payload" });
    return;
  }
  const requestedBatchId = body.batch_id;
  const batchId = await findBatchId(requestedBatchId);
  if (!batchId) {
    response.status(400).json({ error: "A valid batch_id is required" });
    return;
  }
  if (!Array.isArray(body.logs) || body.logs.length > 1000) {
    response.status(400).json({ error: "logs must be an array of up to 1000 readings" });
    return;
  }

  const entries = body.logs.map((log) => parseSensorValues(log));
  if (entries.some((entry) => entry === null)) {
    response.status(400).json({ error: "Each log must contain valid sensor readings" });
    return;
  }

  let connection: PoolConnection | undefined;
  let transactionStarted = false;
  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    const ids: number[] = [];
    for (const readings of entries) {
      ids.push(await saveTelemetry(connection, batchId, body.node_id.trim(), readings!, true));
    }
    await connection.commit();
    transactionStarted = false;
    response.status(201).json({ batch_id: batchId, synced_count: ids.length, log_ids: ids });
  } catch (error) {
    if (transactionStarted && connection) {
      await connection.rollback();
    }
    console.error("Failed to synchronize IoT batch:", error);
    response.status(500).json({ error: "Failed to synchronize IoT batch" });
  } finally {
    connection?.release();
  }
});

export default router;
