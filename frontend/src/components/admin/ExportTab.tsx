import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  AlertTriangle,
  CheckSquare,
  Download,
  LoaderCircle,
  Trash2,
  X,
} from "lucide-react";
import type { BatchRecord } from "../../lib/api";
import { apiRequest } from "../../lib/api";
import type { SensorLog } from "../../lib/dashboard";
import {
  exportBatchHistory,
  type HistoryExportFormat,
} from "../../lib/historyExport";
import { useNotification } from "../../lib/NotificationContext";

function formatTime(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value.replace(" ", "T"));
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("th-TH", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function formatWeight(value: number | string): string {
  const number = Number(value);
  return Number.isFinite(number)
    ? new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 }).format(number)
    : "—";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ";
}

function ExportTab() {
  const { notify } = useNotification();
  const [batches, setBatches] = useState<BatchRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [exportingId, setExportingId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<BatchRecord | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadBatches = useCallback(async (signal?: AbortSignal) => {
    try {
      const result = await apiRequest<BatchRecord[]>("/history", { signal });
      setBatches(result);
      setError(null);
    } catch (requestError) {
      if (requestError instanceof Error && requestError.name === "AbortError") {
        return;
      }
      setError(errorMessage(requestError));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(
      () => void loadBatches(controller.signal),
      0,
    );
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [loadBatches]);

  async function exportBatch(
    batch: BatchRecord,
    format: HistoryExportFormat,
  ) {
    setExportingId(batch.batch_id);
    setError(null);
    try {
      const logs = await apiRequest<SensorLog[]>(
        `/history/${batch.batch_id}/logs?full=true`,
      );
      await exportBatchHistory(batch, logs, format);
      notify("ส่งออกไฟล์เรียบร้อยแล้ว");
    } catch (requestError) {
      const message = errorMessage(requestError);
      setError(message);
      notify(message, "error");
    } finally {
      setExportingId(null);
    }
  }

  async function deleteHistory() {
    if (!deleteTarget && (!bulkDeleteOpen || selectedIds.length === 0)) return;
    setDeleting(true);
    setError(null);
    try {
      if (deleteTarget) {
        await apiRequest(`/history/${deleteTarget.batch_id}`, { method: "DELETE" });
        setBatches((current) =>
          current.filter((batch) => batch.batch_id !== deleteTarget.batch_id),
        );
        setSelectedIds((current) =>
          current.filter((id) => id !== deleteTarget.batch_id),
        );
        notify("ลบประวัติรอบการอบแห้งเรียบร้อยแล้ว");
        setDeleteTarget(null);
      } else {
        const idsToDelete = [...selectedIds];
        await apiRequest("/history/bulk-delete", {
          method: "POST",
          body: JSON.stringify({ batch_ids: idsToDelete }),
        });
        setBatches((current) =>
          current.filter((batch) => !idsToDelete.includes(batch.batch_id)),
        );
        notify("ลบประวัติที่เลือกเรียบร้อยแล้ว");
        setSelectedIds([]);
        setBulkDeleteOpen(false);
        setSelectionMode(false);
      }
    } catch (requestError) {
      const message = errorMessage(requestError);
      setDeleteError(message);
      notify(message, "error");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="export-tab-content">
      <header className="export-tab-heading">
        <div>
          <div className="management-eyebrow">DATA MAINTENANCE</div>
          <h1>ส่งออก / ลบข้อมูล</h1>
          <p>สำรองข้อมูลเป็น CSV หรือ Excel ก่อนลบประวัติรอบการอบแห้งออกจากฐานข้อมูล</p>
        </div>
      </header>

      {error && <div className="management-alert is-error" role="alert">{error}</div>}
      <section className="export-data-card">
        <div className="export-data-card-heading">
          <h2>ประวัติรอบการอบที่เสร็จสิ้น</h2>
          <div className="export-data-heading-actions">
            <span className="export-data-count tabular-nums">{batches.length} รอบ</span>
            {!loading && batches.length > 0 && (
              selectionMode ? (
                <>
                  <label className="export-select-all">
                    <input
                      type="checkbox"
                      checked={selectedIds.length === batches.length}
                      onChange={(event) =>
                        setSelectedIds(
                          event.currentTarget.checked
                            ? batches.map((batch) => batch.batch_id)
                            : [],
                        )
                      }
                    />
                    เลือกทั้งหมด
                  </label>
                  <button
                    className="export-bulk-delete-button"
                    type="button"
                    disabled={selectedIds.length === 0 || deleting}
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(null);
                      setBulkDeleteOpen(true);
                    }}
                  >
                    <Trash2 size={14} /> ลบที่เลือก ({selectedIds.length})
                  </button>
                  <button
                    className="export-selection-cancel"
                    type="button"
                    onClick={() => {
                      setSelectionMode(false);
                      setSelectedIds([]);
                    }}
                  >
                    ยกเลิกการเลือก
                  </button>
                </>
              ) : (
                <button
                  className="export-selection-toggle"
                  type="button"
                  onClick={() => {
                    setSelectionMode(true);
                    setSelectedIds([]);
                  }}
                >
                  <CheckSquare size={15} /> เลือกลบหลายรายการ
                </button>
              )
            )}
          </div>
        </div>

        {loading ? (
          <div className="management-empty">
            <LoaderCircle className="spin" /> กำลังโหลดรายการ...
          </div>
        ) : batches.length === 0 ? (
          <div className="export-data-empty">
            <Archive size={34} aria-hidden="true" />
            <strong>ยังไม่มีประวัติรอบการอบที่เสร็จสิ้นในฐานข้อมูล</strong>
            <p>
              เมื่อปิดจบรอบการอบแห้งในแท็บ "รอบการอบแห้ง"
              รายการจะปรากฏที่นี่เพื่อสำรองข้อมูลหรือลบ
            </p>
          </div>
        ) : (
          <div className="export-batch-list">
            {batches.map((batch) => (
              <article className="export-batch-row" key={batch.batch_id}>
                <div className="export-batch-info">
                  <strong>{batch.material_name}</strong>
                  <span className="tabular-nums">
                    {formatWeight(batch.initial_weight)} g
                    <i aria-hidden="true">→</i>
                    {formatWeight(batch.target_weight)} g
                  </span>
                  <small className="tabular-nums">
                    {formatTime(batch.start_time)} – {formatTime(batch.end_time)}
                  </small>
                </div>
                <div className={`export-batch-actions${selectionMode ? " is-selecting" : ""}`}>
                  {selectionMode && (
                    <input
                      className="export-batch-checkbox"
                      type="checkbox"
                      aria-label={`เลือกประวัติ ${batch.material_name}`}
                      checked={selectedIds.includes(batch.batch_id)}
                      onChange={(event) => {
                        const checked = event.currentTarget.checked;
                        setSelectedIds((current) =>
                          checked
                            ? [...current, batch.batch_id]
                            : current.filter((id) => id !== batch.batch_id),
                        );
                      }}
                    />
                  )}
                  <button
                    className="management-secondary export-action-button"
                    disabled={exportingId !== null || deleting}
                    onClick={() => void exportBatch(batch, "csv")}
                    type="button"
                  >
                    {exportingId === batch.batch_id ? (
                      <LoaderCircle size={15} className="spin" />
                    ) : (
                      <Download size={15} />
                    )}
                    CSV
                  </button>
                  <button
                    className="management-secondary export-action-button"
                    disabled={exportingId !== null || deleting}
                    onClick={() => void exportBatch(batch, "xlsx")}
                    type="button"
                  >
                    {exportingId === batch.batch_id ? (
                      <LoaderCircle size={15} className="spin" />
                    ) : (
                      <Download size={15} />
                    )}
                    Excel
                  </button>
                  <button
                    className="admin-icon-button is-destructive export-history-delete"
                    disabled={exportingId !== null || deleting}
                    aria-label={`ลบประวัติ ${batch.material_name}`}
                    title="ลบประวัติ"
                    onClick={() => {
                      setError(null);
                      setDeleteError(null);
                      setBulkDeleteOpen(false);
                      setDeleteTarget(batch);
                    }}
                    type="button"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {deleteTarget && (
        <div
          className="admin-modal-backdrop"
          onMouseDown={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <section
            className="admin-modal delete-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-history-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="admin-modal-heading">
              <div>
                <div className="management-eyebrow">PERMANENT CLEANUP</div>
                <h2 id="delete-history-title">ยืนยันการลบประวัติ</h2>
              </div>
              <button
                className="icon-action"
                type="button"
                aria-label="ปิดหน้าต่าง"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="delete-warning">
              <AlertTriangle size={18} />
              <p>
                การลบ <strong>{deleteTarget.material_name}</strong> จะลบข้อมูลเซนเซอร์ทั้งหมด
                ในรอบนี้ออกจากฐานข้อมูล และไม่สามารถกู้คืนได้
              </p>
            </div>
            {deleteError && (
              <div className="management-alert is-error" role="alert">
                {deleteError}
              </div>
            )}
            <div className="admin-modal-actions">
              <button
                className="modal-cancel-button"
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                ยกเลิก
              </button>
              <button
                className="modal-danger-button"
                type="button"
                onClick={() => void deleteHistory()}
                disabled={deleting}
              >
                {deleting && <LoaderCircle size={16} className="spin" />}
                ยืนยันการลบ
              </button>
            </div>
          </section>
        </div>
      )}

      {bulkDeleteOpen && (
        <div
          className="admin-modal-backdrop"
          onMouseDown={() => {
            if (!deleting) setBulkDeleteOpen(false);
          }}
        >
          <section
            className="admin-modal delete-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-history-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="admin-modal-heading">
              <div>
                <div className="management-eyebrow">PERMANENT CLEANUP</div>
                <h2 id="delete-history-title">ยืนยันการลบประวัติที่เลือก</h2>
              </div>
              <button
                className="icon-action"
                type="button"
                aria-label="ปิดหน้าต่าง"
                disabled={deleting}
                onClick={() => setBulkDeleteOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="delete-warning">
              <AlertTriangle size={18} />
              <p>
                การลบประวัติ {selectedIds.length} รอบและข้อมูลเซนเซอร์ทั้งหมดที่เกี่ยวข้อง
                ออกจากฐานข้อมูลไม่สามารถกู้คืนได้
              </p>
            </div>
            {deleteError && (
              <div className="management-alert is-error" role="alert">
                {deleteError}
              </div>
            )}
            <div className="admin-modal-actions">
              <button
                className="modal-cancel-button"
                type="button"
                onClick={() => setBulkDeleteOpen(false)}
                disabled={deleting}
              >
                ยกเลิก
              </button>
              <button
                className="modal-danger-button"
                type="button"
                onClick={() => void deleteHistory()}
                disabled={deleting}
              >
                {deleting && <LoaderCircle size={16} className="spin" />}
                ยืนยันการลบ
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

export default ExportTab;
