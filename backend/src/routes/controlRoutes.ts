import { Router } from "express";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "../config/db";
import {
  getAuthenticatedUser,
  requireAdmin,
} from "../middleware/authMiddleware";

const router = Router();

router.use(requireAdmin);

interface CommandRow extends RowDataPacket {
  command_id: number;
  node_id: string;
  user_id: number;
  system_power: number | boolean;
  dehumidifier_power: number | boolean;
  operating_mode: "auto" | "manual";
  tare_trigger: number | boolean;
  is_executed: number | boolean;
  updated_at: string;
}

function booleanValue(value: unknown): boolean | null {
  if (value === true || value === 1 || value === "1") return true;
  if (value === false || value === 0 || value === "0") return false;
  return null;
}

router.get("/status", async (_request, response) => {
  try {
    const [commands] = await db.query<CommandRow[]>(
      `SELECT c.command_id, c.node_id, c.user_id, c.system_power,
              c.dehumidifier_power, c.operating_mode, c.tare_trigger,
              c.is_executed, c.updated_at
       FROM device_commands c
       INNER JOIN (
         SELECT node_id, MAX(command_id) AS command_id
         FROM device_commands GROUP BY node_id
       ) latest ON latest.command_id = c.command_id
       ORDER BY c.node_id`,
    );
    response.json(commands);
  } catch (error) {
    console.error("Failed to fetch device command status:", error);
    response.status(500).json({ error: "Failed to fetch device command status" });
  }
});

router.post("/command", async (request, response) => {
  const { node_id, system_power, dehumidifier_power, operating_mode, tare_trigger } =
    request.body ?? {};
  const systemPower = booleanValue(system_power);
  const dehumidifierPower = booleanValue(dehumidifier_power);
  const tareTrigger = booleanValue(tare_trigger);
  const operatingMode = operating_mode ?? "auto";
  if (
    typeof node_id !== "string" ||
    !node_id.trim() ||
    systemPower === null ||
    dehumidifierPower === null ||
    tareTrigger === null ||
    (operatingMode !== "auto" && operatingMode !== "manual")
  ) {
    response.status(400).json({ error: "Invalid device command" });
    return;
  }

  try {
    const user = getAuthenticatedUser(request);
    if (!user) {
      response.status(401).json({ error: "Authentication required" });
      return;
    }
    const userId = user.user_id;
    const [nodes] = await db.execute<RowDataPacket[]>(
      "SELECT node_id FROM nodes WHERE node_id = ? LIMIT 1",
      [node_id.trim()],
    );
    if (nodes.length === 0) {
      response.status(404).json({ error: "Node not found" });
      return;
    }

    const [result] = await db.execute<ResultSetHeader>(
      `INSERT INTO device_commands
         (node_id, user_id, system_power, dehumidifier_power, operating_mode,
          tare_trigger, is_executed, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, NOW())`,
      [node_id.trim(), userId, systemPower, dehumidifierPower, operatingMode, tareTrigger],
    );
    const [commands] = await db.execute<CommandRow[]>(
      `SELECT command_id, node_id, user_id, system_power, dehumidifier_power,
              operating_mode, tare_trigger, is_executed, updated_at
       FROM device_commands WHERE command_id = ?`,
      [result.insertId],
    );
    response.status(200).json(commands[0]);
  } catch (error) {
    console.error("Failed to save device command:", error);
    response.status(500).json({ error: "Failed to save device command" });
  }
});

export default router;
