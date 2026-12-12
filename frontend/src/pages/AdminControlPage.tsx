import { useCallback, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import AdminBatchTab from "../components/admin/AdminBatchTab";
import AdminControlTab from "../components/admin/AdminControlTab";
import AdminNodesTab from "../components/admin/AdminNodesTab";
import AdminStatusTab from "../components/admin/AdminStatusTab";
import ExportTab from "../components/admin/ExportTab";
import AdminUsersTab from "../components/admin/AdminUsersTab";
import type {
  ActiveBatchRecord,
  AdminNode,
  BatchHistoryRecord,
  OvenControlState,
} from "../lib/adminMock";
import { apiRequest, type BatchRecord, type NodeRecord } from "../lib/api";
import { useNotification } from "../lib/NotificationContext";

type AdminTab = "control" | "batches" | "nodes" | "status" | "export" | "users";

const adminTabs: { id: AdminTab; label: string }[] = [
  { id: "control", label: "ควบคุมระบบ" },
  { id: "batches", label: "รอบการอบแห้ง" },
  { id: "nodes", label: "ชุดอุปกรณ์" },
  { id: "status", label: "สถานะและแจ้งเตือน" },
  { id: "export", label: "ส่งออก / ลบข้อมูล" },
  { id: "users", label: "จัดการผู้ใช้งาน" },
];

const ACTIVE_BATCH_STATUS = "กำลังดำเนินการ";
const COMPLETED_BATCH_STATUS = "เสร็จสิ้น";

interface CommandRecord {
  node_id: string;
  system_power: number | boolean;
  dehumidifier_power: number | boolean;
  operating_mode: "auto" | "manual";
}

function displayTime(value: string | null): string {
  if (!value) return "ยังไม่เคยเชื่อมต่อ";
  const date = new Date(value.replace(" ", "T"));
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("th-TH", {
        dateStyle: "short",
        timeStyle: "short",
      }).format(date);
}

function asNumber(value: number | string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toHistoryBatch(batch: BatchRecord): BatchHistoryRecord {
  return {
    id: batch.batch_id,
    materialName: batch.material_name,
    initialWeight: asNumber(batch.initial_weight),
    targetWeight: asNumber(batch.target_weight),
    humidityMin: asNumber(batch.target_humidity_min),
    humidityMax: asNumber(batch.target_humidity_max),
    status: "เสร็จสิ้น",
    startTime: displayTime(batch.start_time),
    endTime: displayTime(batch.end_time),
  };
}

function toActiveBatch(batch: BatchRecord): ActiveBatchRecord {
  return {
    id: batch.batch_id,
    materialName: batch.material_name,
    initialWeight: asNumber(batch.initial_weight),
    targetWeight: asNumber(batch.target_weight),
    humidityMin: asNumber(batch.target_humidity_min),
    humidityMax: asNumber(batch.target_humidity_max),
    status: "กำลังดำเนินการ",
    startTime: displayTime(batch.start_time),
  };
}

function toAdminNode(node: NodeRecord): AdminNode {
  const number = node.node_id.replace(/^NODE-/, "");
  return {
    id: node.node_id,
    code: node.node_id.startsWith("NODE-") ? `OVEN-${number}` : node.node_id,
    name: node.node_name,
    position: node.position ?? "",
    status: node.status.toLowerCase() === "online" ? "Online" : "Offline",
    lastSeen: displayTime(node.last_seen),
  };
}

function AdminControlPage({
  userId,
  onSelfDemoted,
}: {
  userId?: number;
  onSelfDemoted: () => void;
}) {
  const { notify } = useNotification();
  const [activeTab, setActiveTab] = useState<AdminTab>("control");
  const [activeBatch, setActiveBatch] = useState<ActiveBatchRecord | null>(null);
  const [batches, setBatches] = useState<BatchHistoryRecord[]>([]);
  const [nodes, setNodes] = useState<AdminNode[]>([]);
  const [controls, setControls] = useState<Record<string, OvenControlState>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadData = useCallback(async (signal?: AbortSignal) => {
    try {
      const [batchRows, nodeRows, commandRows] = await Promise.all([
        apiRequest<BatchRecord[]>("/batches", { signal }),
        apiRequest<NodeRecord[]>("/nodes", { signal }),
        apiRequest<CommandRecord[]>("/control/status", { signal }),
      ]);
      const currentBatch = batchRows.find(
        (batch) => batch.batch_status === ACTIVE_BATCH_STATUS,
      );
      setActiveBatch(currentBatch ? toActiveBatch(currentBatch) : null);
      setBatches(
        batchRows
          .filter((batch) => batch.batch_status === COMPLETED_BATCH_STATUS)
          .map(toHistoryBatch),
      );
      setNodes(nodeRows.map(toAdminNode));
      setControls(
        Object.fromEntries(
          commandRows.map((command) => [
            command.node_id,
            {
              mode: command.operating_mode === "manual" ? "manual" as const : "auto" as const,
              ovenEnabled: Boolean(command.system_power),
              dehumidifierEnabled: Boolean(command.dehumidifier_power),
            },
          ]),
        ),
      );
      setError("");
    } catch (requestError) {
      if (requestError instanceof Error && requestError.name === "AbortError") return;
      setError(requestError instanceof Error ? requestError.message : "โหลดข้อมูลผู้ดูแลระบบไม่สำเร็จ");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const initialLoadTimer = window.setTimeout(
      () => void loadData(controller.signal),
      0,
    );
    const refreshTimer = window.setInterval(() => {
      void loadData(controller.signal);
    }, 60_000);
    return () => {
      controller.abort();
      window.clearTimeout(initialLoadTimer);
      window.clearInterval(refreshTimer);
    };
  }, [loadData]);

  async function startBatch(batch: ActiveBatchRecord): Promise<void> {
    try {
      await apiRequest("/batches", {
        method: "POST",
        body: JSON.stringify({
          material_name: batch.materialName,
          initial_weight: batch.initialWeight,
          target_weight: batch.targetWeight,
          target_humidity_min: batch.humidityMin,
          target_humidity_max: batch.humidityMax,
        }),
      });
      await loadData();
      notify("เริ่มรอบการอบเรียบร้อยแล้ว");
    } catch (requestError) {
      notify(
        requestError instanceof Error ? requestError.message : "เริ่มรอบการอบไม่สำเร็จ",
        "error",
      );
      throw requestError;
    }
  }

  async function endBatch(): Promise<void> {
    if (!activeBatch) return;
    try {
      await apiRequest(`/batches/${activeBatch.id}/end`, { method: "PATCH" });
      await loadData();
      notify("ปิดจบรอบการอบเรียบร้อยแล้ว");
    } catch (requestError) {
      notify(
        requestError instanceof Error ? requestError.message : "ปิดรอบการอบไม่สำเร็จ",
        "error",
      );
      throw requestError;
    }
  }

  async function saveNode(node: AdminNode): Promise<void> {
    const payload = {
      node_id: node.id,
      node_name: node.name,
      position: node.position,
      status: node.status.toLowerCase(),
    };
    const exists = nodes.some((current) => current.id === node.id);
    try {
      if (exists) {
        await apiRequest(`/nodes/${encodeURIComponent(node.id)}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest("/nodes", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      await loadData();
      notify(
        exists
          ? "บันทึกการแก้ไขชุดอุปกรณ์เรียบร้อยแล้ว"
          : "เพิ่มชุดอุปกรณ์เรียบร้อยแล้ว",
      );
    } catch (requestError) {
      notify(
        requestError instanceof Error ? requestError.message : "บันทึกชุดอุปกรณ์ไม่สำเร็จ",
        "error",
      );
      throw requestError;
    }
  }

  async function deleteNode(nodeId: string): Promise<void> {
    try {
      await apiRequest(`/nodes/${encodeURIComponent(nodeId)}`, { method: "DELETE" });
      await loadData();
      notify("ลบชุดอุปกรณ์ออกจากระบบเรียบร้อยแล้ว");
    } catch (requestError) {
      notify(
        requestError instanceof Error ? requestError.message : "ลบชุดอุปกรณ์ไม่สำเร็จ",
        "error",
      );
      throw requestError;
    }
  }

  async function saveControl(nodeId: string, control: OvenControlState): Promise<void> {
    const previous = controls[nodeId] ?? {
      mode: "auto" as const,
      ovenEnabled: false,
      dehumidifierEnabled: false,
    };
    try {
      await apiRequest("/control/command", {
        method: "POST",
        body: JSON.stringify({
          node_id: nodeId,
          system_power: control.ovenEnabled,
          dehumidifier_power: control.dehumidifierEnabled,
          operating_mode: control.mode,
          tare_trigger: false,
        }),
      });
      setControls((current) => ({ ...current, [nodeId]: control }));
      const message =
        previous.mode !== control.mode
          ? `เปลี่ยนโหมดการทำงานเป็น${control.mode === "auto" ? "อัตโนมัติ" : "สั่งเอง"}แล้ว`
          : previous.ovenEnabled !== control.ovenEnabled
            ? `${control.ovenEnabled ? "เปิด" : "ปิด"}ระบบตู้อบเรียบร้อยแล้ว`
            : previous.dehumidifierEnabled !== control.dehumidifierEnabled
              ? `${control.dehumidifierEnabled ? "เปิด" : "ปิด"}เครื่องลดความชื้นเรียบร้อยแล้ว`
              : "บันทึกคำสั่งควบคุมระบบเรียบร้อยแล้ว";
      notify(message);
    } catch (requestError) {
      notify(
        requestError instanceof Error ? requestError.message : "ส่งคำสั่งควบคุมไม่สำเร็จ",
        "error",
      );
      throw requestError;
    }
  }

  async function tareNode(nodeId: string): Promise<void> {
    const control = controls[nodeId] ?? {
      mode: "auto" as const,
      ovenEnabled: false,
      dehumidifierEnabled: false,
    };
    try {
      await apiRequest("/control/command", {
        method: "POST",
        body: JSON.stringify({
          node_id: nodeId,
          system_power: control.ovenEnabled,
          dehumidifier_power: control.dehumidifierEnabled,
          operating_mode: control.mode,
          tare_trigger: true,
        }),
      });
      notify("ส่งคำสั่งหักน้ำหนักเรียบร้อยแล้ว");
    } catch (requestError) {
      notify(
        requestError instanceof Error ? requestError.message : "ส่งคำสั่ง Tare ไม่สำเร็จ",
        "error",
      );
      throw requestError;
    }
  }

  return (
    <>
      <main className="admin-control-page">
        <div className="admin-control-heading">
          <div>
            <div className="admin-control-eyebrow"><ShieldCheck size={15} /> ADMINISTRATION</div>
            <h1>ผู้ดูแลระบบ</h1>
            <p>จัดการและติดตามระบบตู้อบแห้งอัจฉริยะ</p>
          </div>
          {loading && <span role="status">กำลังโหลดข้อมูล...</span>}
        </div>

        {error && <div className="management-alert is-error" role="alert">{error}</div>}
        <nav className="admin-subnav" aria-label="เมนูผู้ดูแลระบบ" role="tablist">
          {adminTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              aria-controls="admin-active-tab-panel"
              className={activeTab === tab.id ? "is-current" : ""}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div
          id="admin-active-tab-panel"
          role="tabpanel"
          className="admin-tab-panel"
          aria-label={adminTabs.find((tab) => tab.id === activeTab)?.label}
        >
          {activeTab === "control" && (
            <AdminControlTab
              activeBatch={activeBatch}
              nodes={nodes}
              controls={controls}
              onControlChange={saveControl}
              onTare={tareNode}
              onGoToBatches={() => setActiveTab("batches")}
            />
          )}
          {activeTab === "batches" && (
            <AdminBatchTab
              activeBatch={activeBatch}
              batches={batches}
              onStart={startBatch}
              onEnd={endBatch}
            />
          )}
          {activeTab === "nodes" && (
            <AdminNodesTab
              nodes={nodes}
              onSave={saveNode}
              onDelete={deleteNode}
            />
          )}
          {activeTab === "status" && <AdminStatusTab nodes={nodes} />}
          {activeTab === "export" && <ExportTab />}
          {activeTab === "users" && (
            <AdminUsersTab currentUserId={userId} onSelfDemoted={onSelfDemoted} />
          )}
        </div>
      </main>
      <footer className="page-footer">
        โครงงานวิทยาการคอมพิวเตอร์ มหาวิทยาลัยราชภัฏเลย • ข้อมูลอัปเดตทุก 1 นาที
      </footer>
    </>
  );
}

export default AdminControlPage;
