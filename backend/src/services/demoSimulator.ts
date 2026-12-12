import type {
  PoolConnection,
  ResultSetHeader,
  RowDataPacket,
} from "mysql2/promise";
import { db } from "../config/db";

const ACTIVE_BATCH_STATUS = "กำลังดำเนินการ";
const SIMULATION_INTERVAL_MS = 3_000;
const BASELINE_POINT_COUNT = 5;
const BASELINE_INTERVAL_MS = 60_000;
const NODE_IDS = ["NODE-01", "NODE-02"] as const;
const SENSOR_FIELDS = [
  "temp_in",
  "temp_out",
  "humidity",
  "weight",
  "fan_rpm",
  "energy_kwh",
] as const;

interface BatchRow extends RowDataPacket {
  batch_id: number;
  material_name: string;
  initial_weight: number | string;
  target_weight: number | string;
  target_humidity_min: number | string;
  target_humidity_max: number | string;
  batch_status: string;
}

interface NodeRow extends RowDataPacket {
  node_id: string;
}

interface SensorReadings {
  temp_in: number;
  temp_out: number;
  humidity: number;
  weight: number;
  fan_rpm: number;
  energy_kwh: number;
}

interface SimulationState {
  batchId: number;
  initialWeight: number;
  targetWeight: number;
  targetHumidityMin: number;
  targetHumidityMax: number;
  weights: [number, number];
  humidities: [number, number];
  energy: [number, number];
  tick: number;
}

interface SimulatorContext {
  state: SimulationState | null;
  stoppedAtTargetBatchId: number | null;
  isStandby: boolean;
}

function roundTo(value: number, digits: number): number {
  return Number(value.toFixed(digits));
}

function batchValues(batch: BatchRow): Omit<SimulationState, "weights" | "humidities" | "energy" | "tick"> {
  const values = {
    batchId: Number(batch.batch_id),
    initialWeight: Number(batch.initial_weight),
    targetWeight: Number(batch.target_weight),
    targetHumidityMin: Number(batch.target_humidity_min),
    targetHumidityMax: Number(batch.target_humidity_max),
  };
  if (
    !Number.isSafeInteger(values.batchId) ||
    values.batchId <= 0 ||
    !Number.isFinite(values.initialWeight) ||
    !Number.isFinite(values.targetWeight) ||
    !Number.isFinite(values.targetHumidityMin) ||
    !Number.isFinite(values.targetHumidityMax) ||
    values.initialWeight <= values.targetWeight ||
    values.targetHumidityMin > values.targetHumidityMax
  ) {
    throw new Error(`Active batch ${batch.batch_id} has invalid simulation targets`);
  }
  return values;
}

function weightStep(state: Pick<SimulationState, "initialWeight" | "targetWeight">): number {
  return Math.min(
    0.03,
    Math.max(0.005, (state.initialWeight - state.targetWeight) / 6_000),
  );
}

function createSimulationState(batch: BatchRow): SimulationState {
  const values = batchValues(batch);
  const step = weightStep(values);
  const initialHumidity = values.targetHumidityMax;
  return {
    ...values,
    weights: [
      Math.max(values.targetWeight, values.initialWeight - 4 * step),
      Math.max(values.targetWeight, values.initialWeight - 4 * step * 0.85),
    ],
    humidities: [
      Math.max(values.targetHumidityMin, initialHumidity - 0.04),
      Math.min(100, Math.max(values.targetHumidityMin, initialHumidity - 0.04) + 1.7),
    ],
    energy: [0.004, 0.005],
    tick: 0,
  };
}

function readingsForNode(nodeIndex: number, state: SimulationState): SensorReadings {
  const temperatureBase = nodeIndex === 0 ? 56.25 : 54.75;
  const fanBase = nodeIndex === 0 ? 1_407 : 1_377;
  return {
    temp_in: roundTo(
      temperatureBase + Math.sin(state.tick * 0.7 + nodeIndex) * 0.65,
      1,
    ),
    temp_out: roundTo(
      31.5 + nodeIndex * 0.03 + Math.sin(state.tick * 0.5) * 0.25,
      1,
    ),
    humidity: roundTo(state.humidities[nodeIndex], 1),
    weight: roundTo(state.weights[nodeIndex], 2),
    fan_rpm:
      fanBase + Math.round(Math.sin(state.tick * 0.6) * 6),
    energy_kwh: roundTo(state.energy[nodeIndex], 3),
  };
}

function baselineReadings(
  nodeIndex: number,
  pointIndex: number,
  state: SimulationState,
): SensorReadings {
  const step = weightStep(state);
  const nodeHumidity = Math.max(
    state.targetHumidityMin,
    state.targetHumidityMax - pointIndex * 0.01,
  );
  return {
    temp_in: roundTo(
      (nodeIndex === 0 ? 56.25 : 54.75) + Math.sin(pointIndex * 0.8) * 0.65,
      1,
    ),
    temp_out: roundTo(31.5 + nodeIndex * 0.03 + Math.sin(pointIndex) * 0.25, 1),
    humidity: roundTo(
      Math.min(100, nodeHumidity + (nodeIndex === 1 ? 1.7 : 0)),
      1,
    ),
    weight: roundTo(
      Math.max(
        state.targetWeight,
        state.initialWeight -
          pointIndex * step * (nodeIndex === 0 ? 1 : 0.85),
      ),
      2,
    ),
    fan_rpm:
      (nodeIndex === 0 ? 1_407 : 1_377) +
      Math.round(Math.sin(pointIndex) * 6),
    energy_kwh: roundTo(pointIndex * (nodeIndex === 0 ? 0.001 : 0.0012), 3),
  };
}

async function insertReading(
  connection: PoolConnection,
  batchId: number,
  nodeId: string,
  readings: SensorReadings,
  recordedAt: Date,
): Promise<void> {
  const columns = [...SENSOR_FIELDS];
  const [result] = await connection.execute<ResultSetHeader>(
    `INSERT INTO sensor_logs
       (batch_id, node_id, ${columns.join(", ")}, recorded_at, is_synced)
     VALUES (?, ?, ${columns.map(() => "?").join(", ")}, ?, 0)`,
    [
      batchId,
      nodeId,
      ...columns.map((field) => readings[field]),
      recordedAt,
    ],
  );
  if (result.affectedRows !== 1) {
    throw new Error(`Could not insert simulated telemetry for ${nodeId}`);
  }
  const [nodeUpdate] = await connection.execute<ResultSetHeader>(
    "UPDATE nodes SET status = 'online', last_seen = NOW() WHERE node_id = ?",
    [nodeId],
  );
  if (nodeUpdate.affectedRows !== 1) {
    throw new Error(`Could not update simulator heartbeat for ${nodeId}`);
  }
}

async function getActiveBatch(): Promise<BatchRow | null> {
  const [rows] = await db.query<BatchRow[]>(
    `SELECT batch_id, material_name, initial_weight, target_weight,
            target_humidity_min, target_humidity_max, batch_status
     FROM drying_batches
     WHERE batch_status = ?
     ORDER BY start_time DESC
     LIMIT 1`,
    [ACTIVE_BATCH_STATUS],
  );
  return rows[0] ?? null;
}

async function getRegisteredNodes(): Promise<NodeRow[]> {
  const [rows] = await db.query<NodeRow[]>(
    `SELECT node_id
     FROM nodes
     WHERE node_id IN (?, ?)
     ORDER BY node_id`,
    [...NODE_IDS],
  );
  const nodeById = new Map(rows.map((node) => [node.node_id, node]));
  const missingNodes = NODE_IDS.filter((nodeId) => !nodeById.has(nodeId));
  if (missingNodes.length > 0) {
    throw new Error(`Required simulator nodes are not registered: ${missingNodes.join(", ")}`);
  }
  return NODE_IDS.map((nodeId) => nodeById.get(nodeId)!);
}

async function seedBaseline(state: SimulationState): Promise<boolean> {
  const nodes = await getRegisteredNodes();
  const connection = await db.getConnection();
  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const [activeRows] = await connection.execute<BatchRow[]>(
      `SELECT batch_id, material_name, initial_weight, target_weight,
              target_humidity_min, target_humidity_max, batch_status
       FROM drying_batches
       WHERE batch_id = ?
       FOR UPDATE`,
      [state.batchId],
    );
    if (!activeRows[0] || activeRows[0].batch_status !== ACTIVE_BATCH_STATUS) {
      await connection.rollback();
      transactionStarted = false;
      return false;
    }

    const now = Date.now();
    for (let pointIndex = 0; pointIndex < BASELINE_POINT_COUNT; pointIndex += 1) {
      const recordedAt = new Date(
        now - (BASELINE_POINT_COUNT - 1 - pointIndex) * BASELINE_INTERVAL_MS,
      );
      for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex += 1) {
        await insertReading(
          connection,
          state.batchId,
          nodes[nodeIndex].node_id,
          baselineReadings(nodeIndex, pointIndex, state),
          recordedAt,
        );
      }
    }
    await connection.commit();
    transactionStarted = false;
    return true;
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Failed to roll back demo simulator baseline:", rollbackError);
      }
    }
    throw error;
  } finally {
    connection.release();
  }
}

function advanceSimulation(state: SimulationState): void {
  const step = weightStep(state);
  state.weights[0] = Math.max(state.targetWeight, state.weights[0] - step);
  state.weights[1] = Math.max(state.targetWeight, state.weights[1] - step * 0.85);

  const humidityStep = Math.max(
    0.002,
    (state.targetHumidityMax - state.targetHumidityMin) / 6_000,
  );
  state.humidities[0] = Math.max(
    state.targetHumidityMin,
    state.humidities[0] - humidityStep,
  );
  state.humidities[1] = Math.min(
    100,
    Math.max(state.targetHumidityMin, state.humidities[1] - humidityStep),
  );
  state.energy[0] = roundTo(state.energy[0] + 0.001, 3);
  state.energy[1] = roundTo(state.energy[1] + 0.0012, 3);
  state.tick += 1;
}

async function writeLiveReadings(state: SimulationState): Promise<void> {
  const nodes = await getRegisteredNodes();
  const connection = await db.getConnection();
  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const [activeRows] = await connection.execute<BatchRow[]>(
      `SELECT batch_id, material_name, initial_weight, target_weight,
              target_humidity_min, target_humidity_max, batch_status
       FROM drying_batches
       WHERE batch_id = ?
       FOR UPDATE`,
      [state.batchId],
    );
    if (!activeRows[0] || activeRows[0].batch_status !== ACTIVE_BATCH_STATUS) {
      await connection.rollback();
      transactionStarted = false;
      return;
    }

    for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex += 1) {
      await insertReading(
        connection,
        state.batchId,
        nodes[nodeIndex].node_id,
        readingsForNode(nodeIndex, state),
        new Date(),
      );
    }
    await connection.commit();
    transactionStarted = false;
  } catch (error) {
    if (transactionStarted) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Failed to roll back demo simulator telemetry:", rollbackError);
      }
    }
    throw error;
  } finally {
    connection.release();
  }
}

async function runSimulationCycle(context: SimulatorContext): Promise<void> {
  const activeBatch = await getActiveBatch();
  if (!activeBatch) {
    context.state = null;
    context.stoppedAtTargetBatchId = null;
    if (!context.isStandby) {
      console.log("[Demo simulator] Standby: waiting for an active drying batch.");
    }
    context.isStandby = true;
    return;
  }

  const batchId = Number(activeBatch.batch_id);
  if (context.stoppedAtTargetBatchId === batchId) {
    context.state = null;
    context.isStandby = true;
    return;
  }

  if (context.state?.batchId !== batchId) {
    context.state = createSimulationState(activeBatch);
    context.isStandby = false;
    console.log(
      `[Demo simulator] Starting batch ${batchId} (${activeBatch.material_name}); seeding baseline telemetry.`,
    );
    if (!(await seedBaseline(context.state))) {
      context.state = null;
      context.isStandby = true;
      return;
    }
  }

  const state = context.state;
  if (!state) return;
  advanceSimulation(state);
  await writeLiveReadings(state);

  console.log(
    `[Demo simulator] Batch ${batchId}: ` +
      NODE_IDS.map((nodeId, index) => {
        const values = readingsForNode(index, state);
        return `${nodeId} ${values.temp_in}C ${values.humidity}%RH ` +
          `${values.weight.toFixed(2)}g ${values.fan_rpm}RPM ${values.energy_kwh.toFixed(3)}kWh`;
      }).join(" | "),
  );

  if (state.weights.some((weight) => weight <= state.targetWeight)) {
    context.stoppedAtTargetBatchId = batchId;
    context.state = null;
    context.isStandby = true;
    console.log(
      `[Demo simulator] Batch ${batchId} reached its target weight; returning to standby.`,
    );
  }
}

export function startDemoSimulator(): () => void {
  const context: SimulatorContext = {
    state: null,
    stoppedAtTargetBatchId: null,
    isStandby: true,
  };
  let cycleRunning = false;
  const runCycle = async () => {
    if (cycleRunning) return;
    cycleRunning = true;
    try {
      await runSimulationCycle(context);
    } catch (error) {
      console.error(
        "[Demo simulator] Simulation cycle failed:",
        error instanceof Error ? error.message : error,
      );
    } finally {
      cycleRunning = false;
    }
  };

  console.log("[Demo simulator] Enabled; checking for active batches every 3 seconds.");
  void runCycle();
  const interval = setInterval(() => void runCycle(), SIMULATION_INTERVAL_MS);
  return () => {
    clearInterval(interval);
    console.log("[Demo simulator] Stopped.");
  };
}
