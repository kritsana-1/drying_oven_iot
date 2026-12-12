import { describe, expect, it } from "vitest";
import { initialCompletedBatches } from "./adminMock";
import {
  buildHistoryCsv,
  filterHistoryBatches,
  getHistoryLogs,
} from "./historyMock";

describe("drying history data", () => {
  it("filters materials case-insensitively and ignores surrounding whitespace", () => {
    expect(filterHistoryBatches(initialCompletedBatches, " กล้วย ")).toEqual([
      initialCompletedBatches[0],
    ]);
    expect(filterHistoryBatches(initialCompletedBatches, "")).toEqual(initialCompletedBatches);
    expect(filterHistoryBatches(initialCompletedBatches, "not found")).toEqual([]);
  });

  it("provides the specified six readings for each sample batch", () => {
    const bananaLogs = getHistoryLogs(initialCompletedBatches[0]);
    const mangoLogs = getHistoryLogs(initialCompletedBatches[1]);

    expect(bananaLogs).toHaveLength(6);
    expect(bananaLogs[0]).toMatchObject({
      node_id: "OVEN-01",
      temp_in: 56,
      weight: 100,
      recorded_at: "7/12/69 13:56",
    });
    expect(bananaLogs[4].weight).toBe(65);
    expect(mangoLogs).toHaveLength(6);
    expect(mangoLogs[0].weight).toBe(150);
    expect(mangoLogs[4].weight).toBe(62);
  });

  it("creates UTF-8-BOM CSV and escapes formula-like cell content", () => {
    const csv = buildHistoryCsv([{
      log_id: 1,
      batch_id: 1,
      node_id: '=cmd, "value"',
      temp_in: 56,
      temp_out: 31,
      humidity: 42,
      weight: 100,
      fan_rpm: 1400,
      energy_kwh: 0.02,
      recorded_at: "7/12/69 13:56",
    }]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("เวลา,ชุด,°C ใน");
    expect(csv).toContain('"\'=cmd, ""value"""');
  });
});
