import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { db } from "../config/db";
import { calculateProgressPercentage } from "./dashboardProgress";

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

interface NodeRow extends RowDataPacket {
  node_id: string;
  node_name: string;
  position: string;
  status: string;
  last_seen: string | null;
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
  is_synced: number | boolean;
}

const router = Router();
const ACTIVE_BATCH_STATUS = "กำลังดำเนินการ";

router.get("/realtime", async (_request, response) => {
  try {
    const [activeBatchRows] = await db.query<BatchRow[]>(
      `SELECT batch_id, user_id, material_name, initial_weight,
              target_humidity_min, target_humidity_max, target_weight,
              start_time, end_time, batch_status
       FROM drying_batches
       WHERE batch_status = ?
       ORDER BY start_time DESC
       LIMIT 1`,
      [ACTIVE_BATCH_STATUS],
    );
    let batch = activeBatchRows[0] ?? null;
    if (!batch) {
      const [latestBatchRows] = await db.query<BatchRow[]>(
        `SELECT batch_id, user_id, material_name, initial_weight,
                target_humidity_min, target_humidity_max, target_weight,
                start_time, end_time, batch_status
         FROM drying_batches
         ORDER BY start_time DESC
         LIMIT 1`,
      );
      batch = latestBatchRows[0] ?? null;
    }

    const [nodes] = await db.query<NodeRow[]>(
      `SELECT node_id, node_name, position,
              CASE WHEN last_seen >= DATE_SUB(NOW(), INTERVAL 2 MINUTE)
                   THEN 'online' ELSE 'offline' END AS status,
              last_seen
       FROM nodes
       WHERE node_id IN ('NODE-01', 'NODE-02')
       ORDER BY node_id`,
    );

    let chartLogs: SensorLogRow[] = [];
    if (batch) {
      const [rows] = await db.query<SensorLogRow[]>(
        `SELECT log_id, batch_id, node_id, temp_in, temp_out, humidity,
                weight, fan_rpm, energy_kwh, recorded_at, is_synced
         FROM sensor_logs
         WHERE batch_id = ?
         ORDER BY recorded_at ASC, log_id ASC`,
        [batch.batch_id],
      );
      chartLogs = rows;
    }

    const latestLogs = batch
      ? await Promise.all(
          nodes.map(async (node) => {
            const [rows] = await db.query<SensorLogRow[]>(
              `SELECT log_id, batch_id, node_id, temp_in, temp_out, humidity,
                      weight, fan_rpm, energy_kwh, recorded_at, is_synced
               FROM sensor_logs
               WHERE batch_id = ? AND node_id = ?
               ORDER BY recorded_at DESC, log_id DESC
               LIMIT 1`,
              [batch.batch_id, node.node_id],
            );
            return [node.node_id, rows[0] ?? null] as const;
          }),
        )
      : [];
    const latestByNode = Object.fromEntries(latestLogs);
    const currentBatchLatestByNode = new Map<string, SensorLogRow>();
    for (const log of chartLogs) {
      currentBatchLatestByNode.set(log.node_id, log);
    }
    const currentWeights = nodes
      .filter((node) => node.node_id === "NODE-01" || node.node_id === "NODE-02")
      .map((node) => currentBatchLatestByNode.get(node.node_id)?.weight)
      .map((weight) => (weight == null ? null : Number(weight)))
      .filter((weight): weight is number => weight !== null && Number.isFinite(weight));
    const initialWeight = batch ? Number(batch.initial_weight) : NaN;
    const targetWeight = batch ? Number(batch.target_weight) : NaN;
    const averageWeight = currentWeights.length
      ? currentWeights.reduce((total, weight) => total + weight, 0) /
        currentWeights.length
      : null;
    const progressPercent =
      batch === null
        ? null
        : calculateProgressPercentage(
            initialWeight,
            targetWeight,
            currentWeights,
          );

    response.json({
      batch,
      nodes: nodes.map((node) => ({
        ...node,
        latest_log: latestByNode[node.node_id] ?? null,
      })),
      chartLogs,
      average_weight: averageWeight,
      progress_percent: progressPercent,
    });
  } catch (error) {
    console.error("Failed to fetch real-time dashboard data:", error);
    response.status(500).json({ error: "Failed to fetch dashboard data" });
  }
});

export default router;