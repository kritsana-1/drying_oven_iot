import { useEffect, useMemo, useState } from "react";
import { Clock3, Download, LoaderCircle, Search } from "lucide-react";
import { apiRequest, type BatchRecord } from "../lib/api";
import type { SensorLog } from "../lib/dashboard";
import {
  exportBatchHistory,
  type HistoryExportFormat,
} from "../lib/historyExport";
import { useNotification } from "../lib/NotificationContext";

function displayTime(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value.replace(" ", "T"));
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("th-TH", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function displayNumber(value: number | string | null, digits: number): string {
  if (value == null || value === "") return "—";
  const number = Number(value);
  return Number.isFinite(number) ? number.toFixed(digits) : "—";
}

function HistoryPage() {
  const { notify } = useNotification();
  const [batches, setBatches] = useState<BatchRecord[]>([]);
  const [logs, setLogs] = useState<SensorLog[]>([]);
  const [logsBatchId, setLogsBatchId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [selectedBatchId, setSelectedBatchId] = useState<number | null>(null);
  const [exporting, setExporting] = useState<HistoryExportFormat | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<BatchRecord[]>("/history", { signal: controller.signal })
      .then((result) => {
        setBatches(result);
        setSelectedBatchId((current) =>
          current !== null && result.some((batch) => batch.batch_id === current)
            ? current
            : result[0]?.batch_id ?? null,
        );
      })
      .catch((requestError: unknown) => {
        if (requestError instanceof Error && requestError.name === "AbortError") return;
        setError(requestError instanceof Error ? requestError.message : "โหลดประวัติไม่สำเร็จ");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const filteredBatches = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return query
      ? batches.filter((batch) => batch.material_name.toLocaleLowerCase().includes(query))
      : batches;
  }, [batches, search]);
  const selectedBatch =
    filteredBatches.find((batch) => batch.batch_id === selectedBatchId) ??
    filteredBatches[0] ??
    null;
  const selectedBatchIdForLogs = selectedBatch?.batch_id ?? null;
  const visibleLogs = logsBatchId === selectedBatchIdForLogs ? logs : [];

  useEffect(() => {
    if (selectedBatchIdForLogs === null) return;
    const controller = new AbortController();
    void apiRequest<SensorLog[]>(
      `/history/${selectedBatchIdForLogs}/logs`,
      { signal: controller.signal },
    )
      .then((result) => {
        setLogs(result);
        setLogsBatchId(selectedBatchIdForLogs);
      })
      .catch((requestError: unknown) => {
        if (requestError instanceof Error && requestError.name === "AbortError") return;
        setError(requestError instanceof Error ? requestError.message : "โหลดข้อมูลเซนเซอร์ไม่สำเร็จ");
      });
    return () => controller.abort();
  }, [selectedBatchIdForLogs]);

  async function exportSelected(format: HistoryExportFormat) {
    if (!selectedBatch) return;
    setExporting(format);
    setError("");
    try {
      const fullLogs = await apiRequest<SensorLog[]>(
        `/history/${selectedBatch.batch_id}/logs?full=true`,
      );
      await exportBatchHistory(selectedBatch, fullLogs, format);
      notify("ส่งออกไฟล์เรียบร้อยแล้ว");
    } catch (exportError) {
      const message = exportError instanceof Error ? exportError.message : "ไม่สามารถส่งออกข้อมูลได้";
      setError(message);
      notify(message, "error");
    } finally {
      setExporting(null);
    }
  }

  return (
    <>
      <main className="history-page">
        <header className="history-page-heading">
          <div>
            <span className="history-eyebrow">DRYING RECORDS</span>
            <h1>ประวัติการอบ</h1>
            <p>ค้นหาและตรวจสอบข้อมูลการอบแห้งย้อนหลัง</p>
          </div>
        </header>

        <div className="history-search-wrap">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            aria-label="ค้นหาชื่อวัตถุดิบ"
            placeholder="ค้นหาชื่อวัตถุดิบ"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
        </div>

        {error && <div className="history-feedback is-error" role="alert">{error}</div>}

        <div className="history-master-detail">
          <aside className="history-batch-sidebar" aria-label="รายการรอบการอบที่เสร็จสิ้น">
            <div className="history-sidebar-heading">
              <span>รอบการอบที่เสร็จสิ้น</span>
              <span className="tabular-nums">{filteredBatches.length}</span>
            </div>
            <div className="history-batch-list">
              {loading ? (
                <div className="history-empty-search">กำลังโหลดประวัติ...</div>
              ) : filteredBatches.length === 0 ? (
                <div className="history-empty-search">
                  {batches.length === 0 ? "ยังไม่มีประวัติการอบ" : "ไม่พบรอบการอบแห้งที่ตรงกับคำค้นหา"}
                </div>
              ) : filteredBatches.map((batch) => (
                <button
                  type="button"
                  key={batch.batch_id}
                  className={`history-batch-card ${selectedBatch?.batch_id === batch.batch_id ? "is-selected" : ""}`}
                  aria-pressed={selectedBatch?.batch_id === batch.batch_id}
                  onClick={() => setSelectedBatchId(batch.batch_id)}
                >
                  <span className="history-batch-card-top">
                    <strong>{batch.material_name}</strong>
                    <span>เสร็จสิ้น</span>
                  </span>
                  <span className="history-batch-card-meta tabular-nums">
                    {displayNumber(batch.initial_weight, 2)} g <i aria-hidden="true">→</i>{" "}
                    {displayNumber(batch.target_weight, 2)} g
                    <i aria-hidden="true">•</i> {displayTime(batch.start_time)}
                  </span>
                </button>
              ))}
            </div>
          </aside>

          <section className="history-detail-card" aria-live="polite">
            {selectedBatch ? (
              <>
                <div className="history-detail-header">
                  <div className="history-detail-copy">
                    <span className="history-status">{selectedBatch.batch_status}</span>
                    <h2>{selectedBatch.material_name}</h2>
                    <p className="tabular-nums">
                      {displayNumber(selectedBatch.initial_weight, 2)} g <i>→</i>{" "}
                      {displayNumber(selectedBatch.target_weight, 2)} g
                      <i>•</i> {displayTime(selectedBatch.start_time)} – {displayTime(selectedBatch.end_time)}
                    </p>
                  </div>
                  <div className="history-export-actions">
                    {(["csv", "xlsx"] as const).map((format) => (
                      <button
                        key={format}
                        className="history-export-button"
                        type="button"
                        disabled={exporting !== null}
                        onClick={() => void exportSelected(format)}
                      >
                        {exporting === format
                          ? <LoaderCircle size={14} className="control-spinner" />
                          : <Download size={14} />}
                        {format === "csv" ? "CSV" : "Excel"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="history-log-summary">
                  <span>ข้อมูลเซนเซอร์</span>
                  <span className="tabular-nums">{visibleLogs.length} รายการ</span>
                </div>
                <div className="history-table-scroll">
                  <table className="history-data-table">
                    <thead>
                      <tr>
                        <th>เวลา</th>
                        <th>ชุด</th>
                        <th>°C ใน</th>
                        <th>°C นอก</th>
                        <th>%RH</th>
                        <th>น้ำหนัก g</th>
                        <th>RPM</th>
                        <th>kWh</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleLogs.map((log) => (
                        <tr key={log.log_id}>
                          <td>{displayTime(log.recorded_at)}</td>
                          <td>{log.node_id.replace("NODE-", "OVEN-")}</td>
                          <td>{displayNumber(log.temp_in, 1)}</td>
                          <td>{displayNumber(log.temp_out, 1)}</td>
                          <td>{displayNumber(log.humidity, 1)}</td>
                          <td>{displayNumber(log.weight, 2)}</td>
                          <td>{displayNumber(log.fan_rpm, 0)}</td>
                          <td>{displayNumber(log.energy_kwh, 3)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="history-no-selection">
                <Clock3 size={22} />
                <strong>ไม่มีรอบการอบที่ตรงกับคำค้นหา</strong>
                <span>ลองค้นหาด้วยชื่อวัตถุดิบอื่น</span>
              </div>
            )}
          </section>
        </div>
      </main>
      <footer className="page-footer">
        โครงงานวิทยาการคอมพิวเตอร์ มหาวิทยาลัยราชภัฏเลย • ข้อมูลอัปเดตทุก 1 นาที
      </footer>
    </>
  );
}

export default HistoryPage;
