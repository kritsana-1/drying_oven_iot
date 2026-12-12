export interface AdminNode {
  id: string;
  code: string;
  name: string;
  position: string;
  status: "Online" | "Offline";
  lastSeen: string;
}

export interface BatchHistoryRecord {
  id: number;
  materialName: string;
  initialWeight: number;
  targetWeight: number;
  humidityMin: number;
  humidityMax: number;
  status: "เสร็จสิ้น";
  startTime: string;
  endTime: string;
}

export interface ActiveBatchRecord {
  id: number;
  materialName: string;
  initialWeight: number;
  targetWeight: number;
  humidityMin: number;
  humidityMax: number;
  status: "กำลังดำเนินการ";
  startTime: string;
}

export interface OvenControlState {
  mode: "auto" | "manual";
  ovenEnabled: boolean;
  dehumidifierEnabled: boolean;
}

export const initialAdminNodes: AdminNode[] = [
  {
    id: "node-01",
    code: "OVEN-01",
    name: "ชุดอุปกรณ์ที่ 1",
    position: "ชั้นบนด้านซ้าย",
    status: "Offline",
    lastSeen: "7/12/69 13:39",
  },
  {
    id: "node-02",
    code: "OVEN-02",
    name: "ชุดอุปกรณ์ที่ 2",
    position: "ชั้นล่างด้านขวา",
    status: "Offline",
    lastSeen: "7/12/69 13:39",
  },
];

export const initialCompletedBatches: BatchHistoryRecord[] = [
  {
    id: 1,
    materialName: "กล้วย",
    initialWeight: 100,
    targetWeight: 65,
    humidityMin: 30,
    humidityMax: 45,
    status: "เสร็จสิ้น",
    startTime: "7/12/69 13:52",
    endTime: "7/12/69 14:05",
  },
  {
    id: 2,
    materialName: "มะม่วงอบแห้ง (ข้อมูลตัวอย่าง)",
    initialWeight: 150,
    targetWeight: 62,
    humidityMin: 30,
    humidityMax: 45,
    status: "เสร็จสิ้น",
    startTime: "7/12/69 10:39",
    endTime: "7/12/69 13:51",
  },
];

export const initialOvenControls: Record<string, OvenControlState> = {
  "node-01": {
    mode: "auto",
    ovenEnabled: true,
    dehumidifierEnabled: false,
  },
  "node-02": {
    mode: "manual",
    ovenEnabled: true,
    dehumidifierEnabled: false,
  },
};

export function formatAdminTimestamp(date: Date): string {
  const day = date.getDate();
  const month = date.getMonth() + 1;
  const year = String(date.getFullYear()).slice(-2);
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}
