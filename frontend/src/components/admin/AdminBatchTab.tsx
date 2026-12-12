import { useState } from "react";
import { CheckCircle2, LoaderCircle, Play, Square } from "lucide-react";
import type { FormEvent } from "react";
import {
  formatAdminTimestamp,
  type ActiveBatchRecord,
  type BatchHistoryRecord,
} from "../../lib/adminMock";
import { useNotification } from "../../lib/NotificationContext";

function AdminBatchTab({
  activeBatch,
  batches,
  onStart,
  onEnd,
}: {
  activeBatch: ActiveBatchRecord | null;
  batches: BatchHistoryRecord[];
  onStart: (batch: ActiveBatchRecord) => Promise<void>;
  onEnd: () => Promise<void>;
}) {
  const { notify } = useNotification();
  const [materialName, setMaterialName] = useState("");
  const [initialWeight, setInitialWeight] = useState("150");
  const [targetWeight, setTargetWeight] = useState("60");
  const [humidityMin, setHumidityMin] = useState("30");
  const [humidityMax, setHumidityMax] = useState("45");
  const [error, setError] = useState("");
  const [ending, setEnding] = useState(false);
  const [starting, setStarting] = useState(false);

  async function startBatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const initial = Number(initialWeight);
    const target = Number(targetWeight);
    const minHumidity = Number(humidityMin);
    const maxHumidity = Number(humidityMax);
    if (!materialName.trim() || ![initial, target, minHumidity, maxHumidity].every(Number.isFinite)) {
      const message = "กรุณากรอกข้อมูลให้ครบถ้วนและถูกต้อง";
      setError(message);
      notify(message, "error");
      return;
    }
    if (initial <= 0 || target < 0 || target >= initial) {
      const message = "น้ำหนักเป้าหมายต้องมากกว่าหรือเท่ากับ 0 และน้อยกว่าน้ำหนักเริ่มต้น";
      setError(message);
      notify(message, "error");
      return;
    }
    if (minHumidity < 0 || maxHumidity > 100 || minHumidity > maxHumidity) {
      const message = "ช่วงความชื้นไม่ถูกต้อง";
      setError(message);
      notify(message, "error");
      return;
    }

    setStarting(true);
    try {
      await onStart({
        id: Date.now(),
        materialName: materialName.trim(),
        initialWeight: initial,
        targetWeight: target,
        humidityMin: minHumidity,
        humidityMax: maxHumidity,
        status: "กำลังดำเนินการ",
        startTime: formatAdminTimestamp(new Date()),
      });
      setError("");
      setMaterialName("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "เริ่มรอบการอบไม่สำเร็จ");
    } finally {
      setStarting(false);
    }
  }

  async function endBatch() {
    setEnding(true);
    try {
      await onEnd();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "ปิดรอบการอบไม่สำเร็จ");
    } finally {
      setEnding(false);
    }
  }

  return (
    <div className="admin-content-stack">
      <section className="admin-panel-card">
        <h2 className="admin-panel-title">เริ่มรอบการอบแห้งใหม่</h2>
        {activeBatch ? (
          <div className="batch-active-panel">
            <div>
              <span className="batch-active-kicker">กำลังดำเนินการ</span>
              <h3>{activeBatch.materialName}</h3>
              <p className="tabular-nums">
                {activeBatch.initialWeight.toFixed(1)} g → {activeBatch.targetWeight.toFixed(1)} g
                <span> • </span>
                ความชื้น {activeBatch.humidityMin}–{activeBatch.humidityMax} %RH
              </p>
              <small>เริ่มเมื่อ {activeBatch.startTime}</small>
            </div>
            <button
              className="batch-end-button"
              type="button"
              onClick={endBatch}
              disabled={ending}
            >
              {ending ? <LoaderCircle size={16} className="control-spinner" /> : <Square size={14} />}
              {ending ? "กำลังปิดรอบ..." : "ปิดจบรอบการอบ"}
            </button>
          </div>
        ) : (
          <form onSubmit={startBatch}>
            <div className="admin-batch-form">
              <label className="admin-input-field">
                <span>ชื่อวัตถุดิบ</span>
                <input
                  type="text"
                  placeholder="เช่น กล้วยหอม"
                  value={materialName}
                  onChange={(event) => setMaterialName(event.currentTarget.value)}
                  required
                />
              </label>
              <label className="admin-input-field">
                <span>น้ำหนักเริ่มต้น (g)</span>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={initialWeight}
                  onChange={(event) => setInitialWeight(event.currentTarget.value)}
                  required
                />
              </label>
              <label className="admin-input-field">
                <span>น้ำหนักเป้าหมาย (g)</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={targetWeight}
                  onChange={(event) => setTargetWeight(event.currentTarget.value)}
                  required
                />
              </label>
              <label className="admin-input-field">
                <span>ความชื้นต่ำสุด (%RH)</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={humidityMin}
                  onChange={(event) => setHumidityMin(event.currentTarget.value)}
                  required
                />
              </label>
              <label className="admin-input-field">
                <span>ความชื้นสูงสุด (%RH)</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={humidityMax}
                  onChange={(event) => setHumidityMax(event.currentTarget.value)}
                  required
                />
              </label>
            </div>
            {error && <p className="admin-form-error" role="alert">{error}</p>}
            <button className="admin-primary-button batch-start-button" type="submit" disabled={starting}>
              {starting ? <LoaderCircle size={15} className="control-spinner" /> : <Play size={15} />}
              {starting ? "กำลังเริ่ม..." : "เริ่มรอบการอบ"}
            </button>
          </form>
        )}
      </section>

      <section className="admin-panel-card batch-history-card">
        <div className="admin-panel-heading">
          <div>
            <span className="admin-section-kicker">BATCH HISTORY</span>
            <h2 className="admin-panel-title">ประวัติรอบการอบที่เสร็จสิ้น</h2>
          </div>
          <span className="admin-count">{batches.length} รอบ</span>
        </div>
        {batches.length === 0 ? (
          <div className="admin-empty-card">ยังไม่มีรอบการอบที่เสร็จสิ้น</div>
        ) : (
          <div className="batch-history-list">
            {batches.map((batch) => (
              <article className="batch-history-item" key={batch.id}>
                <div>
                  <strong>{batch.materialName}</strong>
                  <p className="tabular-nums">
                    {batch.initialWeight.toFixed(1)} g <span>→</span> {batch.targetWeight.toFixed(1)} g
                  </p>
                </div>
                <div className="batch-history-meta">
                  <span className="batch-complete-badge"><CheckCircle2 size={13} /> เสร็จสิ้น</span>
                  <time className="tabular-nums">{batch.endTime}</time>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default AdminBatchTab;
