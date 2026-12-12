import type { BatchRecord } from "./api";
import type { SensorLog } from "./dashboard";

export type HistoryExportFormat = "csv" | "xlsx";

function safeNodeId(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function numericValue(value: number | string | null): number | string {
  if (value === null || value === "") return "";
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : "";
}

export async function exportBatchHistory(
  batch: BatchRecord,
  logs: SensorLog[],
  format: HistoryExportFormat,
): Promise<void> {
  const rows = [
    ["เวลา", "ชุด", "°C ใน", "°C นอก", "%RH", "น้ำหนัก g", "RPM", "kWh"],
    ...logs.map((log) => [
      log.recorded_at,
      safeNodeId(log.node_id),
      numericValue(log.temp_in),
      numericValue(log.temp_out),
      numericValue(log.humidity),
      numericValue(log.weight),
      numericValue(log.fan_rpm),
      numericValue(log.energy_kwh),
    ]),
  ];
  const filename = `drying-batch-${batch.batch_id}.${format}`;
  if (format === "csv") {
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const XLSX = await import("xlsx");
  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Sensor logs");
  XLSX.writeFile(workbook, filename, { bookType: "xlsx" });
}
