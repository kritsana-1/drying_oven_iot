import { useEffect, useRef, useState } from "react";
import {
  Check,
  LoaderCircle,
} from "lucide-react";
import type {
  ActiveBatchRecord,
  AdminNode,
  OvenControlState,
} from "../../lib/adminMock";

type CommandState = "pending" | "sending" | "acknowledged" | "ready";

function CommandBadge({ state }: { state: CommandState }) {
  const label: Record<CommandState, string> = {
    pending: "รอส่งถึงอุปกรณ์",
    sending: "กำลังส่งคำสั่ง...",
    acknowledged: "อุปกรณ์รับคำสั่งแล้ว",
    ready: "พร้อมรับคำสั่ง",
  };

  return (
    <span className={`command-badge is-${state}`} role="status" aria-live="polite">
      {state === "sending" && <LoaderCircle size={13} className="control-spinner" />}
      {state === "acknowledged" && <Check size={13} />}
      {label[state]}
    </span>
  );
}

function OvenControlCard({
  node,
  control,
  onChange,
  onTare,
}: {
  node: AdminNode;
  control: OvenControlState;
  onChange: (control: OvenControlState) => Promise<void>;
  onTare: () => Promise<void>;
}) {
  const [commandState, setCommandState] = useState<CommandState>("pending");
  const [tareLoading, setTareLoading] = useState(false);
  const [tareSent, setTareSent] = useState(false);
  const [commandError, setCommandError] = useState("");
  const sendingTimer = useRef<number | undefined>(undefined);
  const readyTimer = useRef<number | undefined>(undefined);
  const tareTimer = useRef<number | undefined>(undefined);
  const tareNoticeTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => {
    window.clearTimeout(sendingTimer.current);
    window.clearTimeout(readyTimer.current);
    window.clearTimeout(tareTimer.current);
    window.clearTimeout(tareNoticeTimer.current);
  }, []);

  function sendCommand() {
    window.clearTimeout(sendingTimer.current);
    window.clearTimeout(readyTimer.current);
    setCommandState("sending");
    sendingTimer.current = window.setTimeout(() => {
      setCommandState("acknowledged");
      readyTimer.current = window.setTimeout(() => setCommandState("ready"), 2000);
    }, 800);
  }

  async function updateControl(patch: Partial<OvenControlState>) {
    setCommandError("");
    try {
      await onChange({ ...control, ...patch });
      sendCommand();
    } catch (error) {
      setCommandError(error instanceof Error ? error.message : "ส่งคำสั่งไม่สำเร็จ");
    }
  }

  async function tare() {
    window.clearTimeout(tareTimer.current);
    window.clearTimeout(tareNoticeTimer.current);
    setTareLoading(true);
    setTareSent(false);
    setCommandError("");
    try {
      await onTare();
      sendCommand();
      setTareSent(true);
      tareNoticeTimer.current = window.setTimeout(() => setTareSent(false), 3500);
    } catch (error) {
      setCommandError(error instanceof Error ? error.message : "ส่งคำสั่ง Tare ไม่สำเร็จ");
    } finally {
      setTareLoading(false);
    }
  }

  return (
    <article className="control-card">
      <div className="control-card-header">
        <div>
          <h2>{node.name}</h2>
          <p>{node.code}</p>
        </div>
        <CommandBadge state={commandState} />
      </div>

      <div className="control-mode">
        <h3>โหมดการทำงาน</h3>
        <div className="mode-segment" role="group" aria-label={`โหมดการทำงาน ${node.code}`}>
          <button
            type="button"
            className={`mode-option ${control.mode === "auto" ? "is-selected" : ""}`}
            aria-pressed={control.mode === "auto"}
            onClick={() => {
              if (control.mode !== "auto") updateControl({ mode: "auto" });
            }}
          >
            อัตโนมัติ
          </button>
          <button
            type="button"
            className={`mode-option ${control.mode === "manual" ? "is-selected" : ""}`}
            aria-pressed={control.mode === "manual"}
            onClick={() => {
              if (control.mode !== "manual") updateControl({ mode: "manual" });
            }}
          >
            สั่งเอง
          </button>
        </div>
      </div>

      {control.mode === "auto" ? (
        <div className="control-auto-info">
          ระบบจัดการให้ทั้งหมด: เปิดตู้อบเมื่อมีรอบการอบ ควบคุมเครื่องลดความชื้นตามช่วงความชื้นเป้าหมาย
          และตัดระบบอัตโนมัติเมื่อน้ำหนักถึงเป้าหมาย
        </div>
      ) : (
        <div className="manual-controls">
          <div className="control-row">
            <span>เปิดระบบตู้อบ</span>
            <button
              className={`control-switch ${control.ovenEnabled ? "is-checked" : ""}`}
              type="button"
              role="switch"
              aria-checked={control.ovenEnabled}
              aria-label={`เปิดระบบตู้อบ ${node.code}`}
              onClick={() => updateControl({ ovenEnabled: !control.ovenEnabled })}
            >
              <span />
            </button>
          </div>
          <div className="control-row">
            <span>เปิดเครื่องลดความชื้น</span>
            <button
              className={`control-switch ${control.dehumidifierEnabled ? "is-checked" : ""}`}
              type="button"
              role="switch"
              aria-checked={control.dehumidifierEnabled}
              aria-label={`เปิดเครื่องลดความชื้น ${node.code}`}
              onClick={() => updateControl({
                dehumidifierEnabled: !control.dehumidifierEnabled,
              })}
            >
              <span />
            </button>
          </div>
        </div>
      )}
      {commandError && <p className="admin-form-error" role="alert">{commandError}</p>}

      <div className="tare-action">
        <span>หักน้ำหนักภาชนะ (Tare)</span>
        <button className="tare-button" type="button" disabled={tareLoading} onClick={tare}>
          {tareLoading ? (
            <><LoaderCircle size={15} className="control-spinner" /> กำลังหักน้ำหนัก...</>
          ) : (
            "สั่งหักน้ำหนัก"
          )}
        </button>
      </div>
      {tareSent && (
        <p className="tare-confirmation" role="status">
          <Check size={14} /> ส่งคำสั่ง Set Zero ไปยัง {node.code} แล้ว
        </p>
      )}
    </article>
  );
}

function AdminControlTab({
  activeBatch,
  nodes,
  controls,
  onControlChange,
  onTare,
  onGoToBatches,
}: {
  activeBatch: ActiveBatchRecord | null;
  nodes: AdminNode[];
  controls: Record<string, OvenControlState>;
  onControlChange: (nodeId: string, control: OvenControlState) => Promise<void>;
  onTare: (nodeId: string) => Promise<void>;
  onGoToBatches: () => void;
}) {
  return (
    <div className="admin-control-tab">
      {activeBatch ? (
        <div className="control-active-batch">
          <span>
            <i /> กำลังดำเนินการ: <strong>{activeBatch.materialName}</strong>
          </span>
          <span className="tabular-nums">
            น้ำหนักเป้าหมาย {activeBatch.targetWeight.toFixed(1)} g • เกณฑ์ความชื้น{" "}
            {activeBatch.humidityMin}–{activeBatch.humidityMax} %RH
          </span>
        </div>
      ) : (
        <div className="batch-notice">
          <span>
            ยังไม่มีรอบการอบแห้งที่กำลังทำงาน —{" "}
            <button type="button" onClick={onGoToBatches}>เริ่มรอบใหม่</button>{" "}
            เพื่อกำหนดค่าเป้าหมาย
          </span>
        </div>
      )}

      {nodes.length > 0 ? (
        <section className="control-card-grid" aria-label="ควบคุมชุดอุปกรณ์">
          {nodes.map((node) => (
            <OvenControlCard
              key={node.id}
              node={node}
              control={controls[node.id] ?? {
                mode: "auto",
                ovenEnabled: false,
                dehumidifierEnabled: false,
              }}
              onChange={(control) => onControlChange(node.id, control)}
              onTare={() => onTare(node.id)}
            />
          ))}
        </section>
      ) : (
        <div className="admin-empty-card">ยังไม่มีชุดอุปกรณ์ที่ลงทะเบียน</div>
      )}
    </div>
  );
}

export default AdminControlTab;
