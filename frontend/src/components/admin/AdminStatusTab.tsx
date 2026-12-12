import { useEffect, useState } from "react";
import { AlertTriangle, Clock3, CloudDownload, WifiOff } from "lucide-react";
import type { AdminNode } from "../../lib/adminMock";
import { apiRequest } from "../../lib/api";

interface SystemAlert {
  alert_id: number;
  node_id: string;
  alert_type: string;
  description: string;
  created_at: string;
}

function formatTime(value: string | null): string {
  if (!value) return "ไม่เคยเชื่อมต่อ";
  const date = new Date(value.replace(" ", "T"));
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("th-TH", {
        dateStyle: "short",
        timeStyle: "short",
      }).format(date);
}

function AdminStatusTab({ nodes }: { nodes: AdminNode[] }) {
  const [alerts, setAlerts] = useState<SystemAlert[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void apiRequest<SystemAlert[]>("/alerts", { signal: controller.signal })
      .then(setAlerts)
      .catch((requestError: unknown) => {
        if (requestError instanceof Error && requestError.name === "AbortError") return;
        setError(requestError instanceof Error ? requestError.message : "โหลดการแจ้งเตือนไม่สำเร็จ");
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="admin-content-stack">
      {nodes.length > 0 ? (
        <section className="admin-status-grid" aria-label="สถานะการเชื่อมต่อชุดอุปกรณ์">
          {nodes.map((node) => {
            const online = node.status.toLowerCase() === "online";
            return (
              <article className="admin-status-card" key={node.id}>
                <div>
                  <strong>{node.name}</strong>
                  <span>{node.code} • ติดต่อล่าสุด <time className="tabular-nums">{node.lastSeen}</time></span>
                </div>
                <span className={online ? "status-pill is-online" : "offline-badge"}>
                  <i /> {online ? "ออนไลน์" : "ขาดการเชื่อมต่อ"}
                </span>
              </article>
            );
          })}
        </section>
      ) : (
        <div className="admin-empty-card">ยังไม่มีชุดอุปกรณ์ให้ตรวจสอบสถานะ</div>
      )}

      <section className="admin-panel-card">
        <div className="admin-panel-heading">
          <div>
            <span className="admin-section-kicker">SYSTEM EVENTS</span>
            <h2 className="admin-panel-title">ประวัติแจ้งเตือนและการซิงก์ข้อมูลย้อนหลัง</h2>
          </div>
          <AlertTriangle className="admin-heading-icon" size={18} />
        </div>
        {error && <p className="admin-form-error" role="alert">{error}</p>}
        {alerts.length === 0 ? (
          <div className="admin-empty-card">ไม่มีรายการแจ้งเตือนในฐานข้อมูล</div>
        ) : alerts.map((alert) => (
          <div className="admin-event-row" key={alert.alert_id}>
            <span className="admin-event-icon">
              {alert.alert_type.toLowerCase().includes("sync")
                ? <CloudDownload size={17} />
                : <AlertTriangle size={17} />}
            </span>
            <div className="admin-event-copy">
              <strong>{alert.alert_type} <span>• {alert.node_id}</span></strong>
              <p>{alert.description}</p>
            </div>
            <time className="tabular-nums">{formatTime(alert.created_at)}</time>
          </div>
        ))}
        {nodes.length === 0 && (
          <p className="admin-event-note"><WifiOff size={14} /> ไม่มีอุปกรณ์ที่ลงทะเบียนอยู่</p>
        )}
        <div className="admin-status-footnote"><Clock3 size={13} /> สถานะและการแจ้งเตือนจากฐานข้อมูล</div>
      </section>
    </div>
  );
}

export default AdminStatusTab;
