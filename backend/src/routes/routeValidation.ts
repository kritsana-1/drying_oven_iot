export interface NewBatch {
  material_name: string;
  initial_weight: number;
  target_weight: number;
  target_humidity_min: number;
  target_humidity_max: number;
  user_id: number;
}

export interface NewNode {
  node_id: string;
  node_name: string;
  position: string;
}

export interface NodeUpdate {
  node_name: string;
  position: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function numberField(value: unknown): number {
  if (typeof value !== "number" && typeof value !== "string") return NaN;
  if (typeof value === "string" && value.trim() === "") return NaN;
  return Number(value);
}

export function parseNewBatch(body: unknown): NewBatch | string {
  if (!isRecord(body)) return "ข้อมูลรอบการอบไม่ถูกต้อง";

  const materialName =
    typeof body.material_name === "string" ? body.material_name.trim() : "";
  const initialWeight = numberField(body.initial_weight);
  const targetWeight = numberField(body.target_weight);
  const targetHumidityMin = numberField(body.target_humidity_min);
  const targetHumidityMax = numberField(body.target_humidity_max);
  const userId = numberField(body.user_id);

  if (!materialName) return "กรุณาระบุชื่อวัตถุดิบ";
  if (!Number.isFinite(initialWeight) || initialWeight <= 0) {
    return "น้ำหนักเริ่มต้นต้องมากกว่าศูนย์";
  }
  if (
    !Number.isFinite(targetWeight) ||
    targetWeight < 0 ||
    targetWeight >= initialWeight
  ) {
    return "น้ำหนักเป้าหมายต้องไม่น้อยกว่าศูนย์และน้อยกว่าน้ำหนักเริ่มต้น";
  }
  if (
    !Number.isFinite(targetHumidityMin) ||
    !Number.isFinite(targetHumidityMax) ||
    targetHumidityMin < 0 ||
    targetHumidityMax > 100 ||
    targetHumidityMin > targetHumidityMax
  ) {
    return "ช่วงความชื้นต้องอยู่ระหว่าง 0 ถึง 100 และค่าต่ำสุดต้องไม่เกินค่าสูงสุด";
  }
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return "รหัสผู้ใช้ไม่ถูกต้อง";
  }

  return {
    material_name: materialName,
    initial_weight: initialWeight,
    target_weight: targetWeight,
    target_humidity_min: targetHumidityMin,
    target_humidity_max: targetHumidityMax,
    user_id: userId,
  };
}

export function parseNewNode(body: unknown): NewNode | string {
  const parsed = parseNodeFields(body, true);
  return parsed;
}

export function parseNodeUpdate(body: unknown): NodeUpdate | string {
  const parsed = parseNodeFields(body, false);
  return parsed;
}

function parseNodeFields(
  body: unknown,
  includeNodeId: true,
): NewNode | string;
function parseNodeFields(
  body: unknown,
  includeNodeId: false,
): NodeUpdate | string;
function parseNodeFields(
  body: unknown,
  includeNodeId: boolean,
): NewNode | NodeUpdate | string {
  if (!isRecord(body)) return "ข้อมูลชุดอุปกรณ์ไม่ถูกต้อง";

  const nodeId =
    typeof body.node_id === "string" ? body.node_id.trim() : "";
  const nodeName =
    typeof body.node_name === "string" ? body.node_name.trim() : "";
  const position = typeof body.position === "string" ? body.position.trim() : "";

  if (includeNodeId && !nodeId) return "กรุณาระบุรหัสชุดอุปกรณ์";
  if (!nodeName) return "กรุณาระบุชื่อชุดอุปกรณ์";

  const fields = {
    node_name: nodeName,
    position,
  };
  return includeNodeId ? { node_id: nodeId, ...fields } : fields;
}
