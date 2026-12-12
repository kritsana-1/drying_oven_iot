import { useState } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import type { FormEvent, MouseEvent } from "react";
import type { AdminNode } from "../../lib/adminMock";
import { useNotification } from "../../lib/NotificationContext";

interface NodeDraft {
  id: string;
  code: string;
  name: string;
  position: string;
}

function AdminNodesTab({
  nodes,
  onSave,
  onDelete,
}: {
  nodes: AdminNode[];
  onSave: (node: AdminNode) => Promise<void>;
  onDelete: (nodeId: string) => Promise<void>;
}) {
  const { notify } = useNotification();
  const [draft, setDraft] = useState<NodeDraft | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminNode | null>(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  function openAddDialog() {
    setFormError("");
    setDraft({ id: "new", code: "", name: "", position: "" });
  }

  function openEditDialog(node: AdminNode) {
    setFormError("");
    setDraft({
      id: node.id,
      code: node.code,
      name: node.name,
      position: node.position,
    });
  }

  async function saveNode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const nodeCode = draft.code.trim().toUpperCase();
    if (!nodeCode || !draft.name.trim()) {
      const message = "กรุณากรอกรหัสอุปกรณ์และชื่อชุดอุปกรณ์";
      setFormError(message);
      notify(message, "error");
      return;
    }
    const duplicateCode = nodes.some(
      (node) => node.id !== draft.id && node.code.toUpperCase() === nodeCode,
    );
    if (duplicateCode) {
      const message = "รหัสอุปกรณ์นี้ถูกใช้งานแล้ว";
      setFormError(message);
      notify(message, "error");
      return;
    }

    const existing = nodes.find((node) => node.id === draft.id);
    setSaving(true);
    try {
      await onSave({
        id: existing?.id ?? nodeCode.replace(/^OVEN-/, "NODE-"),
        code: nodeCode,
        name: draft.name.trim(),
        position: draft.position.trim(),
        status: existing?.status ?? "Offline",
        lastSeen: existing?.lastSeen ?? "ยังไม่เคยเชื่อมต่อ",
      });
      setDraft(null);
    } catch (requestError) {
      setFormError(requestError instanceof Error ? requestError.message : "บันทึกชุดอุปกรณ์ไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  function stopBackdropClose(event: MouseEvent<HTMLElement>) {
    event.stopPropagation();
  }

  return (
    <div className="admin-content-stack">
      <div className="admin-nodes-heading">
        <p>จัดการชุดอุปกรณ์ตรวจวัดและควบคุมภายในตู้อบแห้ง</p>
        <button className="admin-primary-button" type="button" onClick={openAddDialog}>
          <Plus size={16} /> เพิ่มชุดอุปกรณ์
        </button>
      </div>

      <section className="admin-panel-card admin-node-list" aria-label="รายการชุดอุปกรณ์">
        {nodes.length === 0 ? (
          <div className="admin-empty-card">ยังไม่มีชุดอุปกรณ์ในระบบ</div>
        ) : nodes.map((node) => (
          <article className="admin-node-row" key={node.id}>
            <div>
              <strong>{node.name}</strong>
              <span>{node.code} <i>•</i> {node.position}</span>
            </div>
            <div className="admin-node-actions">
              <button
                className="admin-icon-button"
                type="button"
                aria-label={`แก้ไข ${node.code}`}
                onClick={() => openEditDialog(node)}
              >
                <Pencil size={16} />
              </button>
              <button
                className="admin-icon-button is-destructive"
                type="button"
                aria-label={`ลบ ${node.code}`}
                onClick={() => setDeleteTarget(node)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </article>
        ))}
      </section>

      {draft && (
        <div className="admin-dialog-backdrop" onMouseDown={() => setDraft(null)}>
          <section
            className="admin-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="node-dialog-title"
            onMouseDown={stopBackdropClose}
          >
            <div className="admin-dialog-header">
              <div>
                <span className="admin-section-kicker">NODE MANAGEMENT</span>
                <h2 id="node-dialog-title">{nodes.some((node) => node.id === draft.id) ? "แก้ไขชุดอุปกรณ์" : "เพิ่มชุดอุปกรณ์"}</h2>
              </div>
              <button
                type="button"
                className="admin-icon-button"
                aria-label="ปิดหน้าต่าง"
                onClick={() => setDraft(null)}
                disabled={saving}
              >
                <X size={17} />
              </button>
            </div>
            <form className="admin-dialog-form" onSubmit={saveNode}>
              <label className="admin-input-field">
                <span>รหัสอุปกรณ์ (Node ID) <span className="required-asterisk">*</span></span>
                <input
                  type="text"
                  placeholder="เช่น OVEN-03"
                  value={draft.code}
                  onChange={(event) => setDraft({ ...draft, code: event.currentTarget.value })}
                  disabled={nodes.some((node) => node.id === draft.id)}
                  required
                />
              </label>
              <label className="admin-input-field">
                <span>ชื่อชุดอุปกรณ์ <span className="required-asterisk">*</span></span>
                <input
                  type="text"
                  placeholder="เช่น ชุดอุปกรณ์ที่ 3"
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.currentTarget.value })}
                  required
                />
              </label>
              <label className="admin-input-field">
                <span>ตำแหน่งติดตั้ง</span>
                <input
                  type="text"
                  placeholder="เช่น ชั้นกลางด้านซ้าย"
                  value={draft.position}
                  onChange={(event) => setDraft({ ...draft, position: event.currentTarget.value })}
                />
              </label>
              {formError && <p className="admin-form-error" role="alert">{formError}</p>}
              <div className="admin-dialog-actions">
                <button className="modal-cancel-button" type="button" onClick={() => setDraft(null)} disabled={saving}>
                  ยกเลิก
                </button>
                <button className="modal-primary-button" type="submit" disabled={saving}>
                  {saving ? "กำลังบันทึก..." : "บันทึก"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {deleteTarget && (
        <div className="admin-dialog-backdrop" onMouseDown={() => setDeleteTarget(null)}>
          <section
            className="admin-dialog admin-confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="node-delete-title"
            onMouseDown={stopBackdropClose}
          >
            <div className="admin-dialog-header">
              <div>
                <span className="admin-section-kicker">CONFIRM DELETE</span>
                <h2 id="node-delete-title">ลบชุดอุปกรณ์?</h2>
              </div>
              <button
                type="button"
                className="admin-icon-button"
                aria-label="ปิดหน้าต่าง"
                onClick={() => setDeleteTarget(null)}
              >
                <X size={17} />
              </button>
            </div>
            <p className="admin-confirm-copy">
              ต้องการลบ <strong>{deleteTarget.name}</strong> ({deleteTarget.code}) ออกจากรายการหรือไม่
            </p>
            {formError && <p className="admin-form-error" role="alert">{formError}</p>}
            <div className="admin-dialog-actions">
              <button className="modal-cancel-button" type="button" onClick={() => setDeleteTarget(null)}>
                ยกเลิก
              </button>
              <button
                className="modal-danger-button"
                type="button"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  setFormError("");
                  try {
                    await onDelete(deleteTarget.id);
                    setDeleteTarget(null);
                  } catch (requestError) {
                    setFormError(requestError instanceof Error ? requestError.message : "ลบชุดอุปกรณ์ไม่สำเร็จ");
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                <Trash2 size={15} /> ลบชุดอุปกรณ์
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default AdminNodesTab;
