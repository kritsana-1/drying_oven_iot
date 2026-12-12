import { describe, expect, it } from "vitest";
import { toChartData, type SensorLog } from "./dashboard";

const makeLog = (
  log_id: number,
  node_id: string,
  recorded_at: string,
  weight: number | string | null,
): SensorLog => ({
  log_id,
  batch_id: 1,
  node_id,
  temp_in: null,
  temp_out: null,
  humidity: null,
  weight,
  fan_rpm: null,
  energy_kwh: null,
  recorded_at,
});

describe("toChartData", () => {
  it("pairs both nodes by timestamp while retaining timestamps with one reading", () => {
    const data = toChartData([
      makeLog(3, "NODE-02", "2026-12-09 10:01:00", "87.5"),
      makeLog(1, "NODE-01", "2026-12-09 10:00:00", 92),
      makeLog(2, "NODE-02", "2026-12-09 10:00:00", 91),
    ]);

    expect(data).toEqual([
      { recorded_at: "2026-12-09 10:00:00", node1: 92, node2: 91 },
      { recorded_at: "2026-12-09 10:01:00", node1: null, node2: 87.5 },
    ]);
  });

  it("ignores unrelated nodes and non-numeric chart values", () => {
    const data = toChartData([
      makeLog(1, "NODE-01", "2026-12-09 10:00:00", "not-a-number"),
      makeLog(2, "NODE-03", "2026-12-09 10:00:00", 88),
    ]);

    expect(data).toEqual([
      { recorded_at: "2026-12-09 10:00:00", node1: null, node2: null },
    ]);
  });
});