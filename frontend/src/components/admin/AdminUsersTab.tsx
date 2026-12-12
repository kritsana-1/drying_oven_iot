import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, ShieldCheck, UserRound, X } from "lucide-react";
import { apiRequest } from "../../lib/api";
import { useNotification } from "../../lib/NotificationContext";

interface ManagedUser {
  user_id: number;
  email: string;
  full_name: string;
  role: "admin" | "user";
  last_login: string | null;
}

function formatLastLogin(value: string | null): string {
  if (!value) return "ยังไม่เคยเข้าสู่ระบบ";
  const date = new Date(value.replace(" ", "T"));
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("th-TH", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

function AdminUsersTab({
  currentUserId,
  onSelfDemoted,
}: {
  currentUserId?: number;
  onSelfDemoted: () => void;
}) {
  const { notify } = useNotification();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [target, setTarget] = useState<ManagedUser | null>(null);

  const loadUsers = useCallback(async (signal?: AbortSignal) => {
    try {
      const rows = await apiRequest<ManagedUser[]>("/users", { signal });
      setUsers(rows);
      setError("");
    } catch (requestError) {
      if (requestError instanceof Error && requestError.name === "AbortError") return;
      setError(requestError instanceof Error ? requestError.message : "โหลดรายชื่อผู้ใช้ไม่สำเร็จ");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(
      () => void loadUsers(controller.signal),
      0,
    );
    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [loadUsers]);

  async function updateRole(): Promise<void> {
    if (!target) return;
    const nextRole = target.role === "admin" ? "user" : "admin";
    setSaving(true);
    setError("");
    try {
      await apiRequest(`/users/${target.user_id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role: nextRole }),
      });
      setTarget(null);
      if (nextRole === "user" && target.user_id === currentUserId) {
        onSelfDemoted();
        return;
      }
      notify(
        nextRole === "admin"
          ? "เพิ่มผู้ดูแลระบบเรียบร้อยแล้ว"
          : "ลดสิทธิ์ผู้ดูแลระบบเรียบร้อยแล้ว",
      );
      await loadUsers();
    } catch (requestError) {
      const message = requestError instanceof Error
        ? requestError.message
        : "เปลี่ยนสิทธิ์ผู้ใช้ไม่สำเร็จ";
      setError(message);
      notify(message, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="admin-users-panel">
      <header className="admin-users-heading">
        <div>
          <div className="management-eyebrow">USER ACCESS</div>
          <h2>จัดการผู้ใช้งาน</h2>
          <p>ตรวจสอบบัญชีและกำหนดสิทธิ์การเข้าถึงระบบ</p>
        </div>
        <span className="management-count tabular-nums">{users.length} บัญชี</span>
      </header>

      {error && <div className="management-alert is-error" role="alert">{error}</div>}

      <div className="admin-users-card">
        {loading ? (
          <div className="management-empty">
            <LoaderCircle className="spin" /> กำลังโหลดรายชื่อผู้ใช้...
          </div>
        ) : users.length === 0 ? (
          <div className="management-empty">ยังไม่มีบัญชีผู้ใช้งาน</div>
        ) : users.map((managedUser) => {
          const isAdmin = managedUser.role === "admin";
          const isCurrentUser = managedUser.user_id === currentUserId;
          const initials = (managedUser.full_name || managedUser.email)
            .trim()
            .slice(0, 2)
            .toLocaleUpperCase("th-TH");
          return (
            <article className="admin-user-row" key={managedUser.user_id}>
              <span className={`admin-user-avatar ${isAdmin ? "is-admin" : ""}`}>
                {initials || <UserRound size={18} />}
              </span>
              <div className="admin-user-info">
                <strong>{managedUser.full_name || "ไม่ระบุชื่อ"}</strong>
                <span>{managedUser.email}</span>
                <small className="tabular-nums">
                  เข้าสู่ระบบล่าสุด: {formatLastLogin(managedUser.last_login)}
                </small>
              </div>
              <span className={`admin-user-role ${isAdmin ? "is-admin" : ""}`}>
                {isAdmin && <ShieldCheck size={14} />}
                {isAdmin ? "ผู้ดูแลระบบ" : "ผู้ใช้ทั่วไป"}
              </span>
              <button
                type="button"
                className={`admin-user-action ${isAdmin ? "is-demote" : ""}`}
                disabled={saving || (isCurrentUser && isAdmin)}
                title={
                  isCurrentUser && isAdmin
                    ? "ไม่สามารถลดสิทธิ์บัญชีของตนเองได้"
                    : undefined
                }
                onClick={() => setTarget(managedUser)}
              >
                {isAdmin ? "ลดสิทธิ์ผู้ดูแลระบบ" : "เพิ่มผู้ดูแลระบบ"}
              </button>
            </article>
          );
        })}
      </div>

      {target && (
        <div className="admin-modal-backdrop" onMouseDown={() => !saving && setTarget(null)}>
          <section
            className="admin-modal admin-role-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="admin-role-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="admin-modal-heading">
              <div>
                <div className="management-eyebrow">CONFIRM ROLE CHANGE</div>
                <h2 id="admin-role-title">
                  {target.role === "admin"
                    ? "ยืนยันการลดสิทธิ์ผู้ดูแลระบบ"
                    : "ยืนยันการเพิ่มผู้ดูแลระบบ"}
                </h2>
              </div>
              <button
                className="icon-action"
                type="button"
                aria-label="ปิดหน้าต่าง"
                disabled={saving}
                onClick={() => setTarget(null)}
              >
                <X size={18} />
              </button>
            </div>
            <p className="admin-role-confirm-copy">
              {target.role === "admin"
                ? <>ต้องการลดสิทธิ์ผู้ดูแลระบบของ <strong>{target.full_name || target.email}</strong> หรือไม่</>
                : <>ต้องการกำหนดสิทธิ์ผู้ดูแลระบบให้ <strong>{target.full_name || target.email}</strong> หรือไม่</>}
            </p>
            {error && <div className="management-alert is-error" role="alert">{error}</div>}
            <div className="admin-modal-actions">
              <button
                className="modal-cancel-button"
                type="button"
                disabled={saving}
                onClick={() => setTarget(null)}
              >
                ยกเลิก
              </button>
              <button
                className="modal-primary-button"
                type="button"
                disabled={saving}
                onClick={() => void updateRole()}
              >
                {saving && <LoaderCircle size={16} className="spin" />}
                ยืนยัน
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

export default AdminUsersTab;
