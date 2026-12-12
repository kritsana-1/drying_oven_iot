export type SensorMetric =
  | "temp_in"
  | "temp_out"
  | "humidity"
  | "weight"
  | "fan_rpm"
  | "energy_kwh";

export interface Batch {
  batch_id: number;
  material_name: string;
  initial_weight: number | string;
  target_humidity_min: number | string;
  target_humidity_max: number | string;
  target_weight: number | string;
  start_time: string;
  end_time: string | null;
  batch_status: string;
}

export interface SensorLog {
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

export interface DashboardNode {
  node_id: string;
  node_name: string;
  position: string;
  status: string;
  last_seen: string | null;
  latest_log: SensorLog | null;
}

export interface DashboardResponse {
  batch: Batch | null;
  nodes: DashboardNode[];
  chartLogs: SensorLog[];
  average_weight: number | null;
  progress_percent: number | null;
}

export interface ChartPoint {
  recorded_at: string;
  node1: number | null;
  node2: number | null;
}

export function toChartData(logs: SensorLog[]): ChartPoint[] {
  const pointsByTimestamp = new Map<string, ChartPoint>();
  const orderedLogs = [...logs].sort((a, b) => {
    const timeOrder = a.recorded_at.localeCompare(b.recorded_at);
    return timeOrder || a.log_id - b.log_id;
  });

  for (const log of orderedLogs) {
    if (log.node_id !== "NODE-01" && log.node_id !== "NODE-02") continue;

    const point = pointsByTimestamp.get(log.recorded_at) ?? {
      recorded_at: log.recorded_at,
      node1: null,
      node2: null,
    };
    const value = Number(log.weight);
    const weight = log.weight == null || !Number.isFinite(value) ? null : value;

    if (log.node_id === "NODE-01") point.node1 = weight;
    else point.node2 = weight;

    pointsByTimestamp.set(log.recorded_at, point);
  }

  return [...pointsByTimestamp.values()];
}