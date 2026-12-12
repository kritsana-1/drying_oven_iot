import { useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  LoaderCircle,
  Trash2,
  X,
} from "lucide-react";
import type { BatchHistoryRecord } from "../../lib/adminMock";

type ExportFormat = "csv" | "xlsx";

function safeSpreadsheetText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function AdminExportTab({
  batches,
  onDelete,
}: {
  batches: BatchHistoryRecord[];
  onDelete: (batchId: number) => void;
}) {
  const [exporting, setExporting] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BatchHistoryRecord | null>(null);
  const [notice, setNotice] = useState("");

  async function exportBatch(batch: BatchHistoryRecord, format: ExportFormat) {
    const key = `${batch.id}-${format}`;
    setExporting(key);
    setNotice("");
    try {
      const XLSX = await import("xlsx");
      const worksheet = XLSX.utils.aoa_to_sheet([
        ["วัตถุดิบ", "น้ำหนักเริ่มต้น (g)", "น้ำหนักเป้าหมาย (g)", "ความชื้นต่ำสุด (%RH)", "ความชื้นสูงสุด (%RH)", "เวลาเริ่ม", "เวลาสิ้นสุด", "สถานะ"],
        [
          safeSpreadsheetText(batch.materialName),
          batch.initialWeight,
          batch.targetWeight,
          batch.humidityMin,
          batch.humidityMax,
          batch.startTime,
          batch.endTime,
          batch.status,
        ],
      ]);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Drying batch");
      XLSX.writeFile(
        workbook,
        `drying-batch-${batch.id}.${format}`,
        { bookType: format === "csv" ? "csv" : "xlsx" },
      );
      setNotice(`ดาวน์โหลดไฟล์ ${format.toUpperCase()} ของ ${batch.materialName} แล้ว`);
    } catch (error) {
      console.error("Failed to export drying batch:", error);
      setNotice("ไม่สามารถสร้างไฟล์ส่งออกได้ กรุณาลองอีกครั้ง");
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="admin-content-stack">
      <p className="admin-export-instruction">
        สำรองข้อมูลเป็น CSV หรือ Excel ก่อนลบประวัติรอบการอบแห้งออกจากฐานข้อมูล
      </p>
      {notice && (
        <div className="admin-export-notice" role="status">
          <CheckCircle2 size={15} /> {notice}
        </div>
      )}
      <section className="admin-panel-card admin-export-list" aria-label="ส่งออกและลบประวัติรอบการอบ">
        {batches.length === 0 ? (
          <div className="admin-empty-card">ไม่มีประวัติรอบการอบให้ส่งออกหรือลบ</div>
        ) : batches.map((batch) => (
          <article className="admin-export-row" key={batch.id}>
            <div className="admin-export-copy">
              <strong>{batch.materialName}</strong>
              <span className="tabular-nums">
                {batch.startTime} – {batch.endTime}
              </span>
            </div>
            <div className="admin-export-actions">
              <button
                className="admin-secondary-button"
                type="button"
                disabled={exporting !== null}
                onClick={() => void exportBatch(batch, "csv")}
              >
                {exporting === `${batch.id}-csv` ? (
                  <LoaderCircle size={14} className="control-spinner" />
                ) : <FileText size={14} />}
                CSV
              </button>
              <button
                className="admin-secondary-button"
                type="button"
                disabled={exporting !== null}
                onClick={() => void exportBatch(batch, "xlsx")}
              >
                {exporting === `${batch.id}-xlsx` ? (
                  <LoaderCircle size={14} className="control-spinner" />
                ) : <FileSpreadsheet size={14} />}
                Excel
              </button>
              <button
                className="admin-danger-button"
                type="button"
                onClick={() => {
                  setNotice("");
                  setDeleteTarget(batch);
                }}
              >
                <Trash2 size={14} /> ลบ
              </button>
            </div>
          </article>
        ))}
      </section>

      {deleteTarget && (
        <div className="admin-dialog-backdrop" onMouseDown={() => setDeleteTarget(null)}>
          <section
            className="admin-dialog admin-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="batch-delete-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="admin-dialog-header">
              <div>
                <span className="admin-section-kicker">PERMANENT CLEANUP</span>
                <h2 id="batch-delete-title">ยืนยันการลบประวัติ</h2>
              </div>
              <button
                className="admin-icon-button"
                type="button"
                aria-label="ปิดหน้าต่าง"
                onClick={() => setDeleteTarget(null)}
              >
                <X size={17} />
              </button>
            </div>
            <p className="admin-confirm-copy">
              ต้องการลบประวัติรอบการอบ <strong>{deleteTarget.materialName}</strong> หรือไม่
              การลบนี้จะนำรายการออกจากประวัติในโหมดสาธิต
            </p>
            <div className="admin-dialog-actions">
              <button className="admin-secondary-button" type="button" onClick={() => setDeleteTarget(null)}>
                ยกเลิก
              </button>
              <button
                className="admin-danger-button"
                type="button"
                onClick={() => {
                  onDelete(deleteTarget.id);
                  setNotice(`ลบประวัติรอบการอบ "${deleteTarget.materialName}" แล้ว`);
                  setDeleteTarget(null);
                }}
              >
                <Trash2 size={14} /> ลบประวัติ
              </button>
            </div>
          </section>
        </div>
      )}
      <div className="admin-export-footnote"><Download size={13} /> ไฟล์จะถูกสร้างและดาวน์โหลดจากเบราว์เซอร์</div>
    </div>
  );
}

export default AdminExportTab;
