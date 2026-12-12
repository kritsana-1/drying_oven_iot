import { useCallback, useEffect, useMemo, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { CheckCircle2, Clock3, Flame, LoaderCircle, RefreshCw } from "lucide-react";
import { apiRequest, type BatchRecord } from "../../lib/api";

const ACTIVE_BATCH_STATUS = "กำลังดำเนินการ";
const COMPLETED_BATCH_STATUS = "เสร็จสิ้น";

interface BatchForm {
  material_name: string;
  initial_weight: string;
  target_weight: string;
  target_humidity_min: string;
  target_humidity_max: string;
}

const emptyForm: BatchForm = {
  material_name: "",
  initial_weight: "",
  target_weight: "",
  target_humidity_min: "",
  target_humidity_max: "",
};

function displayWeight(value: number | string): string {
  const weight = Number(value);
  return Number.isFinite(weight)
    ? new Intl.NumberFormat("th-TH", { maximumFractionDigits: 2 }).format(weight)
    : "--";
}

function formatTime(value: string | null): string {
  if (!value) return "ไม่ระบุเวลา";
  const date = new Date(value.replace(" ", "T"));
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("th-TH", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ";
}

function BatchTab() {
  const [batches, setBatches] = useState<BatchRecord[]>([]);
  const [form, setForm] = useState<BatchForm>(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadBatches = useCallback(async (signal?: AbortSignal) => {
    try {
      const result = await apiRequest<BatchRecord[]>("/batches", { signal });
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

  const activeBatch = useMemo(
    () => batches.find((batch) => batch.batch_status === ACTIVE_BATCH_STATUS) ?? null,
    [batches],
  );
  const pastBatches = useMemo(
    () => batches.filter((batch) => batch.batch_status !== ACTIVE_BATCH_STATUS),
    [batches],
  );

  function updateForm(event: ChangeEvent<HTMLInputElement>) {
    const { name, value } = event.currentTarget;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    setSaving(true);
    try {
      await apiRequest("/batches", {
        method: "POST",
        body: JSON.stringify({
          material_name: form.material_name.trim(),
          initial_weight: Number(form.initial_weight),
          target_weight: Number(form.target_weight),
          target_humidity_min: Number(form.target_humidity_min),
          target_humidity_max: Number(form.target_humidity_max),
        }),
      });
      setForm(emptyForm);
      setNotice("เริ่มรอบการอบใหม่แล้ว");
      await loadBatches();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function endBatch(batch: BatchRecord) {
    if (!window.confirm(`ยืนยันปิดรอบการอบ "${batch.material_name}" หรือไม่?`)) {
      return;
    }
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      await apiRequest(`/batches/${batch.batch_id}/end`, { method: "PATCH" });
      setNotice("ปิดจบรอบการอบแล้ว");
      await loadBatches();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="management-page">
      <header className="management-page-heading">
        <div>
          <div className="management-eyebrow">BATCH CONTROL</div>
          <h1>จัดการรอบการอบแห้ง</h1>
          <p>กำหนดเป้าหมายและติดตามประวัติการอบแห้ง</p>
        </div>
        <button
          className="management-secondary"
          type="button"
          onClick={() => void loadBatches()}
          disabled={loading || saving}
        >
          <RefreshCw size={16} className={loading ? "spin" : ""} />
          รีเฟรช
        </button>
      </header>

      {error && <div className="management-alert is-error" role="alert">{error}</div>}
      {notice && <div className="management-alert is-success" role="status">{notice}</div>}

      {activeBatch ? (
        <section className="management-card active-batch-card">
          <div className="active-batch-copy">
            <div className="management-eyebrow"><Flame size={15} /> ACTIVE BATCH</div>
            <h2>{activeBatch.material_name}</h2>
            <p>
              เริ่มเมื่อ {formatTime(activeBatch.start_time)} · น้ำหนักเริ่มต้น{" "}
              {displayWeight(activeBatch.initial_weight)} g · เป้าหมาย{" "}
              {displayWeight(activeBatch.target_weight)} g
            </p>
          </div>
          <button
            className="management-danger end-batch-button"
            type="button"
            onClick={() => void endBatch(activeBatch)}
            disabled={saving}
          >
            {saving ? <LoaderCircle size={17} className="spin" /> : <CheckCircle2 size={17} />}
            ปิดจบรอบการอบ
          </button>
        </section>
      ) : (
        <section className="management-card">
          <div className="management-card-heading">
            <div>
              <div className="management-eyebrow">NEW BATCH</div>
              <h2>เริ่มรอบการอบแห้งใหม่</h2>
            </div>
          </div>
          <form className="batch-form" onSubmit={(event) => void handleSubmit(event)}>
            <label className="management-field">
              <span>ชื่อวัตถุดิบ</span>
              <input
                autoComplete="off"
                name="material_name"
                onChange={updateForm}
                placeholder="เช่น กล้วยน้ำว้า"
                required
                value={form.material_name}
              />
            </label>
            <label className="management-field">
              <span>น้ำหนักเริ่มต้น (g)</span>
              <input
                min="0.01"
                name="initial_weight"
                onChange={updateForm}
                required
                step="0.01"
                type="number"
                value={form.initial_weight}
              />
            </label>
            <label className="management-field">
              <span>น้ำหนักเป้าหมาย (g)</span>
              <input
                min="0"
                name="target_weight"
                onChange={updateForm}
                required
                step="0.01"
                type="number"
                value={form.target_weight}
              />
            </label>
            <label className="management-field">
              <span>ความชื้นต่ำสุด (%RH)</span>
              <input
                max="100"
                min="0"
                name="target_humidity_min"
                onChange={updateForm}
                required
                step="0.1"
                type="number"
                value={form.target_humidity_min}
              />
            </label>
            <label className="management-field">
              <span>ความชื้นสูงสุด (%RH)</span>
              <input
                max="100"
                min="0"
                name="target_humidity_max"
                onChange={updateForm}
                required
                step="0.1"
                type="number"
                value={form.target_humidity_max}
              />
            </label>
            <button
              className="management-primary batch-submit-button"
              type="submit"
              disabled={saving}
            >
              {saving ? <LoaderCircle size={17} className="spin" /> : <Flame size={17} />}
              เริ่มรอบการอบ
            </button>
          </form>
        </section>
      )}

      <section className="management-card batch-history-card">
        <div className="management-card-heading">
          <div>
            <div className="management-eyebrow">BATCH HISTORY</div>
            <h2>ประวัติรอบการอบ</h2>
          </div>
          <span className="management-count">{pastBatches.length} รอบ</span>
        </div>
        {loading ? (
          <div className="management-empty"><LoaderCircle className="spin" /> กำลังโหลดประวัติ...</div>
        ) : pastBatches.length === 0 ? (
          <div className="management-empty">ยังไม่มีประวัติรอบการอบ</div>
        ) : (
          <div className="batch-history-list">
            {pastBatches.map((batch) => (
              <article className="batch-history-row" key={batch.batch_id}>
                <div className="batch-history-main">
                  <strong>{batch.material_name}</strong>
                  <span className="batch-weight-transition">
                    {displayWeight(batch.initial_weight)} g
                    <span aria-hidden="true">→</span>
                    {displayWeight(batch.target_weight)} g
                  </span>
                </div>
                <div className="batch-history-meta">
                  <span
                    className={`management-status ${
                      batch.batch_status === COMPLETED_BATCH_STATUS
                        ? "is-complete"
                        : "is-neutral"
                    }`}
                  >
                    {batch.batch_status}
                  </span>
                  <span className="batch-history-time">
                    <Clock3 size={14} />
                    {formatTime(batch.end_time ?? batch.start_time)}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default BatchTab;
