import { afterEach, describe, expect, it, vi } from "vitest";
import type { BatchRecord } from "./api";
import type { SensorLog } from "./dashboard";
import { exportBatchHistory } from "./historyExport";

const batch: BatchRecord = {
  batch_id: 7,
  user_id: 1,
  material_name: "กล้วย",
  initial_weight: 100,
  target_weight: 65,
  target_humidity_min: 30,
  target_humidity_max: 45,
  start_time: "2026-12-11 13:00:00",
  end_time: "2026-12-11 14:00:00",
  batch_status: "เสร็จสิ้น",
};

const log: SensorLog = {
  log_id: 1,
  batch_id: 7,
  node_id: '=OVEN-01, "sample"',
  temp_in: 56,
  temp_out: 31,
  humidity: 42,
  weight: 100,
  fan_rpm: 1400,
  energy_kwh: 0.02,
  recorded_at: "2026-12-11 13:56:00",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("exportBatchHistory", () => {
  it("downloads CSV with a UTF-8 BOM and safely escaped sensor values", async () => {
    const click = vi.fn();
    const anchor = { href: "", download: "", click };
    const createObjectURL = vi.fn<(object: Blob) => string>(() => "blob:history-export");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    vi.stubGlobal("document", {
      createElement: vi.fn(() => anchor),
    });
    vi.stubGlobal("window", {
      setTimeout: vi.fn((callback: () => void) => {
        callback();
        return 1;
      }),
    });

    await exportBatchHistory(batch, [log], "csv");

    const csvBlob = createObjectURL.mock.calls[0][0];
    const bytes = new Uint8Array(await csvBlob.arrayBuffer());
    const csv = new TextDecoder().decode(bytes.slice(3));
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(csv).toContain('"\'=OVEN-01, ""sample"""');
    expect(anchor.download).toBe("drying-batch-7.csv");
    expect(click).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:history-export");
  });
});
