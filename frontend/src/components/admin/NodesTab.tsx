import { useCallback, useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import {
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { apiRequest, type NodeRecord } from "../../lib/api";

type FormMode = "create" | "edit";

interface NodeForm {
  node_id: string;
  node_name: string;
  position: string;
  status: "online" | "offline";
}

const emptyForm: NodeForm = {
  node_id: "",
  node_name: "",
  position: "",
  status: "offline",
};

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ";
}

function nextNodeId(nodes: NodeRecord[]): string {
  const existing = new Set(nodes.map((node) => node.node_id));
  for (let number = 1; number <= nodes.length + 1; number += 1) {
    const candidate = `NODE-${String(number).padStart(2, "0")}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `NODE-${String(nodes.length + 1).padStart(2, "0")}`;
}

function normalizeStatus(status: string): "online" | "offline" {
  return ["online", "connected"].includes(status.toLowerCase())
    ? "online"
    : "offline";
}

function NodesTab() {
  const [nodes, setNodes] = useState<NodeRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formMode, setFormMode] = useState<FormMode | null>(null);
  const [form, setForm] = useState<NodeForm>(emptyForm);
  const [deleteTarget, setDeleteTarget] = useState<NodeRecord | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadNodes = useCallback(async (signal?: AbortSignal) => {
    try {
      const result = await apiRequest<NodeRecord[]>("/nodes", { signal });
      setNodes(result);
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
      () => void loadNodes(controller.signal),
      0,
    );
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [loadNodes]);

  function openCreateForm() {
    setForm({
      ...emptyForm,
      node_id: nextNodeId(nodes),
    });
    setModalError(null);
    setFormMode("create");
  }

  function openEditForm(node: NodeRecord) {
    setForm({
      node_id: node.node_id,
      node_name: node.node_name,
      position: node.position,
      status: normalizeStatus(node.status),
    });
    setModalError(null);
    setFormMode("edit");
  }

  function closeForm() {
    if (saving) return;
    setFormMode(null);
    setModalError(null);
  }

  async function saveNode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setModalError(null);
    const payload = {
      node_id: form.node_id.trim(),
      node_name: form.node_name.trim(),
      position: form.position.trim(),
      status: form.status,
    };

    try {
      if (formMode === "create") {
        await apiRequest("/nodes", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest(`/nodes/${encodeURIComponent(form.node_id)}`, {
          method: "PUT",
          body: JSON.stringify({
            node_name: payload.node_name,
            position: payload.position,
            status: payload.status,
          }),
        });
      }
      setFormMode(null);
      await loadNodes();
    } catch (requestError) {
      setModalError(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  async function deleteNode() {
    if (!deleteTarget) return;
    setSaving(true);
    setModalError(null);
    try {
      await apiRequest(`/nodes/${encodeURIComponent(deleteTarget.node_id)}`, {
        method: "DELETE",
      });
      setDeleteTarget(null);
      await loadNodes();
    } catch (requestError) {
      setModalError(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="management-page">
      <header className="management-page-heading nodes-page-heading">
        <div>
          <div className="management-eyebrow">IOT NODE MANAGEMENT</div>
          <h1>จัดการชุดอุปกรณ์ตรวจวัดและควบคุมภายในตู้อบแห้ง</h1>
          <p>จัดการข้อมูลและตำแหน่งติดตั้งชุดอุปกรณ์ตรวจวัด</p>
        </div>
        <div className="management-heading-actions">
          <button
            className="management-secondary"
            type="button"
            onClick={() => void loadNodes()}
            disabled={loading || saving}
          >
            <RefreshCw size={16} className={loading ? "spin" : ""} />
            รีเฟรช
          </button>
          <button
            className="management-primary"
            type="button"
            onClick={openCreateForm}
          >
            <Plus size={17} /> เพิ่มชุดอุปกรณ์
          </button>
        </div>
      </header>

      {error && <div className="management-alert is-error" role="alert">{error}</div>}

      <section className="management-card nodes-list-card">
        <div className="management-card-heading">
          <div>
            <div className="management-eyebrow">REGISTERED DEVICES</div>
            <h2>ชุดอุปกรณ์ทั้งหมด</h2>
          </div>
          <span className="management-count">{nodes.length} ชุด</span>
        </div>

        {loading ? (
          <div className="management-empty"><LoaderCircle className="spin" /> กำลังโหลดข้อมูลอุปกรณ์...</div>
        ) : nodes.length === 0 ? (
          <div className="management-empty">ยังไม่มีชุดอุปกรณ์ กด “เพิ่มชุดอุปกรณ์” เพื่อเริ่มต้น</div>
        ) : (
          <div className="node-management-list">
            {nodes.map((node) => {
              const online = normalizeStatus(node.status) === "online";
              return (
                <article className="node-management-card" key={node.node_id}>
                  <div className="node-management-icon">
                    {online ? <Wifi size={21} /> : <WifiOff size={21} />}
                  </div>
                  <div className="node-management-copy">
                    <strong>{node.node_name}</strong>
                    <span>{node.node_id} <i>•</i> {node.position}</span>
                  </div>
                  <span className={`management-status ${online ? "is-complete" : "is-neutral"}`}>
                    {online ? "ออนไลน์" : "ออฟไลน์"}
                  </span>
                  <div className="node-management-actions">
                    <button
                      className="icon-action"
                      type="button"
                      aria-label={`แก้ไข ${node.node_name}`}
                      onClick={() => openEditForm(node)}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      className="icon-action is-danger"
                      type="button"
                      aria-label={`ลบ ${node.node_name}`}
                      onClick={() => {
                        setDeleteTarget(node);
                        setModalError(null);
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {formMode && (
        <div className="admin-modal-backdrop" onMouseDown={closeForm}>
          <section
            className="admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="node-form-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="admin-modal-heading">
              <div>
                <div className="management-eyebrow">
                  {formMode === "create" ? "NEW DEVICE" : "EDIT DEVICE"}
                </div>
                <h2 id="node-form-title">
                  {formMode === "create" ? "เพิ่มชุดอุปกรณ์" : "แก้ไขชุดอุปกรณ์"}
                </h2>
              </div>
              <button
                className="icon-action"
                type="button"
                aria-label="ปิดหน้าต่าง"
                onClick={closeForm}
              >
                <X size={18} />
              </button>
            </div>

            <form className="node-form" onSubmit={(event) => void saveNode(event)}>
              <label className="management-field">
                <span>รหัสชุดอุปกรณ์</span>
                <input
                  autoComplete="off"
                  disabled={formMode === "edit"}
                  onChange={(event: ChangeEvent<HTMLInputElement>) =>
                    setForm((current) => ({ ...current, node_id: event.currentTarget.value }))
                  }
                  required
                  value={form.node_id}
                />
              </label>
              <label className="management-field">
                <span>ชื่อชุดอุปกรณ์</span>
                <input
                  autoComplete="off"
                  onChange={(event: ChangeEvent<HTMLInputElement>) =>
                    setForm((current) => ({ ...current, node_name: event.currentTarget.value }))
                  }
                  placeholder="เช่น ชุดอุปกรณ์ที่ 1"
                  required
                  value={form.node_name}
                />
              </label>
              <label className="management-field">
                <span>ตำแหน่ง</span>
                <input
                  autoComplete="off"
                  onChange={(event: ChangeEvent<HTMLInputElement>) =>
                    setForm((current) => ({ ...current, position: event.currentTarget.value }))
                  }
                  placeholder="เช่น ชั้นบนด้านซ้าย"
                  required
                  value={form.position}
                />
              </label>
              <label className="management-field">
                <span>สถานะ</span>
                <select
                  onChange={(event: ChangeEvent<HTMLSelectElement>) =>
                    setForm((current) => ({
                      ...current,
                    status:
                      event.currentTarget.value === "online"
                        ? "online"
                        : "offline",
                    }))
                  }
                  value={form.status}
                >
                  <option value="offline">ออฟไลน์</option>
                  <option value="online">ออนไลน์</option>
                </select>
              </label>
              {modalError && (
                <div className="management-alert is-error" role="alert">
                  {modalError}
                </div>
              )}
              <div className="admin-modal-actions">
                <button
                  className="management-secondary"
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                >
                  ยกเลิก
                </button>
                <button className="management-primary" type="submit" disabled={saving}>
                  {saving && <LoaderCircle size={16} className="spin" />}
                  {formMode === "create" ? "เพิ่มชุดอุปกรณ์" : "บันทึกการแก้ไข"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {deleteTarget && (
        <div
          className="admin-modal-backdrop"
          onMouseDown={() => {
            if (!saving) {
              setDeleteTarget(null);
              setModalError(null);
            }
          }}
        >
          <section
            className="admin-modal delete-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-node-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="admin-modal-heading">
              <div>
                <div className="management-eyebrow">DELETE DEVICE</div>
                <h2 id="delete-node-title">ยืนยันการลบชุดอุปกรณ์</h2>
              </div>
              <button
                className="icon-action"
                type="button"
                aria-label="ปิดหน้าต่าง"
                onClick={() => {
                  if (!saving) {
                    setDeleteTarget(null);
                    setModalError(null);
                  }
                }}
              >
                <X size={18} />
              </button>
            </div>
            <p className="delete-confirm-copy">
              ต้องการลบ <strong>{deleteTarget.node_name}</strong> ({deleteTarget.node_id}) หรือไม่
              <br />
              อุปกรณ์ที่มีประวัติข้อมูลเซนเซอร์จะไม่สามารถลบได้
            </p>
            {modalError && <div className="management-alert is-error" role="alert">{modalError}</div>}
            <div className="admin-modal-actions">
              <button
                className="management-secondary"
                type="button"
                onClick={() => {
                  setDeleteTarget(null);
                  setModalError(null);
                }}
                disabled={saving}
              >
                ยกเลิก
              </button>
              <button
                className="management-danger"
                type="button"
                onClick={() => void deleteNode()}
                disabled={saving}
              >
                {saving && <LoaderCircle size={16} className="spin" />}
                ลบชุดอุปกรณ์
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

export default NodesTab;
