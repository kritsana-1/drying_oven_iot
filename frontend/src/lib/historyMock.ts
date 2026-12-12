import type { BatchHistoryRecord } from "./adminMock";

export interface HistorySensorLog {
  log_id: number;
  batch_id: number;
  node_id: string;
  temp_in: number;
  temp_out: number;
  humidity: number;
  weight: number;
  fan_rpm: number;
  energy_kwh: number;
  recorded_at: string;
}

export type HistoryExportFormat = "csv" | "xlsx";

const historyHeaders = [
  "เวลา",
  "ชุด",
  "°C ใน",
  "°C นอก",
  "%RH",
  "น้ำหนัก g",
  "RPM",
  "kWh",
];

export const initialHistoryLogs: Record<number, HistorySensorLog[]> = {
  1: [
    { log_id: 1, batch_id: 1, node_id: "OVEN-01", temp_in: 56.0, temp_out: 31.0, humidity: 42.0, weight: 100.00, fan_rpm: 1400, energy_kwh: 0.020, recorded_at: "7/12/69 13:56" },
    { log_id: 2, batch_id: 1, node_id: "OVEN-02", temp_in: 55.2, temp_out: 31.0, humidity: 43.1, weight: 99.80, fan_rpm: 1385, energy_kwh: 0.020, recorded_at: "7/12/69 13:56" },
    { log_id: 3, batch_id: 1, node_id: "OVEN-01", temp_in: 57.5, temp_out: 31.2, humidity: 38.4, weight: 82.40, fan_rpm: 1405, energy_kwh: 0.085, recorded_at: "7/12/69 14:01" },
    { log_id: 4, batch_id: 1, node_id: "OVEN-02", temp_in: 56.4, temp_out: 31.2, humidity: 39.8, weight: 83.10, fan_rpm: 1390, energy_kwh: 0.085, recorded_at: "7/12/69 14:01" },
    { log_id: 5, batch_id: 1, node_id: "OVEN-01", temp_in: 58.1, temp_out: 31.3, humidity: 34.2, weight: 65.00, fan_rpm: 1410, energy_kwh: 0.140, recorded_at: "7/12/69 14:05" },
    { log_id: 6, batch_id: 1, node_id: "OVEN-02", temp_in: 57.0, temp_out: 31.3, humidity: 35.5, weight: 65.80, fan_rpm: 1395, energy_kwh: 0.140, recorded_at: "7/12/69 14:05" },
  ],
  2: [
    { log_id: 7, batch_id: 2, node_id: "OVEN-01", temp_in: 52.4, temp_out: 29.8, humidity: 49.5, weight: 150.00, fan_rpm: 1420, energy_kwh: 1.240, recorded_at: "7/12/69 10:39" },
    { log_id: 8, batch_id: 2, node_id: "OVEN-02", temp_in: 51.8, temp_out: 29.8, humidity: 50.2, weight: 151.20, fan_rpm: 1398, energy_kwh: 1.240, recorded_at: "7/12/69 10:39" },
    { log_id: 9, batch_id: 2, node_id: "OVEN-01", temp_in: 55.7, temp_out: 30.5, humidity: 40.1, weight: 106.40, fan_rpm: 1415, energy_kwh: 2.860, recorded_at: "7/12/69 12:15" },
    { log_id: 10, batch_id: 2, node_id: "OVEN-02", temp_in: 54.9, temp_out: 30.5, humidity: 41.3, weight: 108.00, fan_rpm: 1392, energy_kwh: 2.860, recorded_at: "7/12/69 12:15" },
    { log_id: 11, batch_id: 2, node_id: "OVEN-01", temp_in: 58.2, temp_out: 31.2, humidity: 32.4, weight: 62.00, fan_rpm: 1410, energy_kwh: 4.720, recorded_at: "7/12/69 13:51" },
    { log_id: 12, batch_id: 2, node_id: "OVEN-02", temp_in: 57.4, temp_out: 31.2, humidity: 33.6, weight: 63.10, fan_rpm: 1390, energy_kwh: 4.720, recorded_at: "7/12/69 13:51" },
  ],
};

function parseAdminTimestamp(value: string): Date | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4}) (\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const [, day, month, rawYear, hour, minute] = match;
  const year = Number(rawYear) < 100 ? 2000 + Number(rawYear) : Number(rawYear);
  return new Date(year, Number(month) - 1, Number(day), Number(hour), Number(minute));
}

function formatAdminDateTime(date: Date): string {
  const day = date.getDate();
  const month = date.getMonth() + 1;
  const year = String(date.getFullYear()).slice(-2);
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  return `${day}/${month}/${year} ${hour}:${minute}`;
}

export function getHistoryLogs(batch: BatchHistoryRecord): HistorySensorLog[] {
  const seededLogs = initialHistoryLogs[batch.id];
  if (seededLogs) return seededLogs;

  const start = parseAdminTimestamp(batch.startTime);
  const end = parseAdminTimestamp(batch.endTime);
  const startValue = start ?? new Date();
  const endValue = end ?? startValue;
  const middleValue = new Date((startValue.getTime() + endValue.getTime()) / 2);
  const weights = [
    batch.initialWeight,
    (batch.initialWeight + batch.targetWeight) / 2,
    batch.targetWeight,
  ];
  const times = [startValue, middleValue, endValue].map(formatAdminDateTime);
  return weights.flatMap((weight, index) => {
    const recordedAt = times[index];
    const energy = Number(((index + 1) * 0.065).toFixed(3));
    return [
      {
        log_id: batch.id * 100 + index * 2 + 1,
        batch_id: batch.id,
        node_id: "OVEN-01",
        temp_in: Number((54 + index * 1.2).toFixed(1)),
        temp_out: Number((30.5 + index * 0.2).toFixed(1)),
        humidity: Number((45 - index * 5).toFixed(1)),
        weight: Number(weight.toFixed(2)),
        fan_rpm: 1400 + index * 5,
        energy_kwh: energy,
        recorded_at: recordedAt,
      },
      {
        log_id: batch.id * 100 + index * 2 + 2,
        batch_id: batch.id,
        node_id: "OVEN-02",
        temp_in: Number((53.2 + index * 1.2).toFixed(1)),
        temp_out: Number((30.5 + index * 0.2).toFixed(1)),
        humidity: Number((46 - index * 5).toFixed(1)),
        weight: Number((weight + (index === 2 ? 0.8 : 1.2)).toFixed(2)),
        fan_rpm: 1385 + index * 5,
        energy_kwh: energy,
        recorded_at: recordedAt,
      },
    ];
  });
}

function protectFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function escapeCsvCell(value: string | number): string {
  const text = typeof value === "string" ? protectFormula(value) : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildHistoryCsv(logs: HistorySensorLog[]): string {
  const rows = logs.map((log) => [
    log.recorded_at,
    log.node_id,
    log.temp_in,
    log.temp_out,
    log.humidity,
    log.weight,
    log.fan_rpm,
    log.energy_kwh,
  ]);
  return `\uFEFF${[historyHeaders, ...rows]
    .map((row) => row.map(escapeCsvCell).join(","))
    .join("\r\n")}`;
}

export async function exportHistoryBatch(
  batch: BatchHistoryRecord,
  logs: HistorySensorLog[],
  format: HistoryExportFormat,
): Promise<void> {
  const rows = logs.map((log) => [
    log.recorded_at,
    log.node_id,
    log.temp_in,
    log.temp_out,
    log.humidity,
    log.weight,
    log.fan_rpm,
    log.energy_kwh,
  ]);
  const fileName = `drying-history-${batch.id}.${format}`;

  if (format === "csv") {
    const blob = new Blob([buildHistoryCsv(logs)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    return;
  }

  const XLSX = await import("xlsx");
  const worksheet = XLSX.utils.aoa_to_sheet([
    historyHeaders,
    ...rows.map((row) => [
      protectFormula(String(row[0])),
      protectFormula(String(row[1])),
      ...row.slice(2),
    ]),
  ]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Sensor logs");
  XLSX.writeFile(workbook, fileName, { bookType: "xlsx" });
}

export function filterHistoryBatches(
  batches: BatchHistoryRecord[],
  query: string,
): BatchHistoryRecord[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  if (!normalizedQuery) return batches;
  return batches.filter((batch) =>
    batch.materialName.toLocaleLowerCase().includes(normalizedQuery),
  );
}
