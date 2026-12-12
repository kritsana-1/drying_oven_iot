import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Router } from "express";
import { OAuth2Client } from "google-auth-library";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "../config/db";
import { createAuthToken } from "../middleware/authMiddleware";

const scrypt = promisify(scryptCallback);
const router = Router();
const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClient = new OAuth2Client(googleClientId);
interface UserRow extends RowDataPacket {
  user_id: number;
  email: string;
  password_hash: string | null;
  full_name: string;
  role: string;
}

interface AuthenticatedUserRecord {
  user_id: number;
  email: string;
  full_name: string;
  role: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validEmail(value: unknown): value is string {
  return typeof value === "string" &&
    value.length <= 100 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validPassword(value: unknown): value is string {
  return typeof value === "string" && value.length >= 8 && value.length <= 128;
}

function validRegistrationPassword(value: unknown): value is string {
  return validPassword(value) &&
    /[A-Z]/.test(value) &&
    /[a-z]/.test(value) &&
    /[0-9]/.test(value) &&
    /[!@#$%^&*(),.?":{}|<>_\-+=]/.test(value);
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const hash = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${hash.toString("hex")}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [algorithm, salt, hashHex] = storedHash.split("$");
  if (algorithm !== "scrypt" || !salt || !hashHex || !/^[a-f0-9]{128}$/i.test(hashHex)) {
    return false;
  }
  const expected = Buffer.from(hashHex, "hex");
  const actual = (await scrypt(password, salt, expected.length)) as Buffer;
  return timingSafeEqual(actual, expected);
}

router.post("/register", async (request, response) => {
  const body: unknown = request.body;
  if (
    !isRecord(body) ||
    !validEmail(body.email) ||
    typeof body.full_name !== "string" ||
    !body.full_name.trim() ||
    body.full_name.trim().length > 100
  ) {
    response.status(400).json({ error: "กรุณากรอกชื่อ อีเมล และรหัสผ่านอย่างถูกต้อง" });
    return;
  }
  if (body.password !== body.confirm_password) {
    response.status(400).json({ error: "รหัสผ่านยืนยันไม่ตรงกัน" });
    return;
  }
  if (!validRegistrationPassword(body.password)) {
    response.status(400).json({
      error: "รหัสผ่านต้องมี 8–128 ตัวอักษร พร้อมตัวพิมพ์ใหญ่ ตัวพิมพ์เล็ก ตัวเลข และอักขระพิเศษ",
    });
    return;
  }

  try {
    const passwordHash = await hashPassword(body.password);
    const [result] = await db.execute<ResultSetHeader>(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES (?, ?, ?, 'user')`,
      [body.email.toLowerCase(), passwordHash, body.full_name.trim()],
    );
    response.status(201).json({
      user_id: result.insertId,
      email: body.email.toLowerCase(),
      full_name: body.full_name.trim(),
      role: "user",
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ER_DUP_ENTRY"
    ) {
      response.status(409).json({ error: "อีเมลนี้มีบัญชีผู้ใช้แล้ว" });
      return;
    }
    console.error("Failed to register user:", error);
    response.status(500).json({ error: "ไม่สามารถสร้างบัญชีได้" });
  }
});

router.post("/google", async (request, response) => {
  const body: unknown = request.body;
  const idToken = isRecord(body) ? body.id_token : undefined;
  if (typeof idToken !== "string" || idToken.length > 8192) {
    response.status(400).json({ error: "Google ID token is required" });
    return;
  }
  if (!googleClientId) {
    response.status(503).json({ error: "Google sign-in is not configured" });
    return;
  }

  let googleProfile;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: googleClientId,
    });
    googleProfile = ticket.getPayload();
  } catch (error) {
    console.warn(
      "Google ID token verification failed:",
      error instanceof Error ? error.message : error,
    );
    response.status(401).json({ error: "Google sign-in failed; please try again" });
    return;
  }

  if (
    !googleProfile?.email ||
    googleProfile.email_verified !== true
  ) {
    response.status(401).json({ error: "A verified Google email is required" });
    return;
  }

  const email = googleProfile.email.toLowerCase();
  const googleName = googleProfile.name?.trim();
  const nameFromGoogle = googleName || email.split("@")[0];

  try {
    const [users] = await db.execute<UserRow[]>(
      `SELECT user_id, email, password_hash, full_name, role
       FROM users WHERE email = ? LIMIT 1`,
      [email],
    );
    let user: AuthenticatedUserRecord;
    if (users[0]) {
      user = {
        user_id: users[0].user_id,
        email: users[0].email,
        full_name: users[0].full_name,
        role: users[0].role,
      };
    } else {
      const [result] = await db.execute<ResultSetHeader>(
        `INSERT INTO users (email, password_hash, full_name, role)
         VALUES (?, NULL, ?, 'user')`,
        [email, nameFromGoogle],
      );
      user = {
        user_id: result.insertId,
        email,
        full_name: nameFromGoogle,
        role: "user",
      };
    }

    await db.execute(
      `UPDATE users
       SET full_name = CASE WHEN TRIM(full_name) = '' THEN ? ELSE full_name END,
           last_login = NOW()
       WHERE user_id = ?`,
      [nameFromGoogle, user.user_id],
    );
    if (!user.full_name.trim()) user.full_name = nameFromGoogle;
    response.json({
      token: createAuthToken(user),
      user: {
        user_id: user.user_id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Failed to authenticate Google user:", error);
    response.status(500).json({ error: "Unable to complete Google sign-in" });
  }
});

router.post("/login", async (request, response) => {
  const body: unknown = request.body;
  if (!isRecord(body) || !validEmail(body.email) || typeof body.password !== "string") {
    response.status(400).json({ error: "กรุณากรอกอีเมลและรหัสผ่าน" });
    return;
  }

  try {
    const [users] = await db.execute<UserRow[]>(
      `SELECT user_id, email, password_hash, full_name, role
       FROM users WHERE email = ? LIMIT 1`,
      [body.email.toLowerCase()],
    );
    const user = users[0];
    if (!user?.password_hash || !(await verifyPassword(body.password, user.password_hash))) {
      response.status(401).json({ error: "อีเมลหรือรหัสผ่านไม่ถูกต้อง" });
      return;
    }
    await db.execute("UPDATE users SET last_login = NOW() WHERE user_id = ?", [
      user.user_id,
    ]);
    response.json({
      token: createAuthToken(user),
      user: {
        user_id: user.user_id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Failed to authenticate user:", error);
    response.status(500).json({ error: "ไม่สามารถเข้าสู่ระบบได้" });
  }
});

router.post("/reset-password", async (request, response) => {
  const body: unknown = request.body;
  const newPassword = isRecord(body) ? body.new_password : undefined;
  const currentPassword = isRecord(body) ? body.current_password : undefined;
  const email = isRecord(body) ? body.email : undefined;
  if (!validEmail(email) || !validPassword(newPassword)) {
    response.status(400).json({ error: "กรุณาระบุอีเมลและรหัสผ่านใหม่อย่างถูกต้อง" });
    return;
  }

  try {
    const [users] = await db.execute<UserRow[]>(
      `SELECT user_id, email, password_hash, full_name, role
       FROM users WHERE email = ? LIMIT 1`,
      [email.toLowerCase()],
    );
    const user = users[0];
    if (!user) {
      response.status(404).json({ error: "ไม่พบบัญชีผู้ใช้นี้" });
      return;
    }
    if (
      user.password_hash &&
      (
        typeof currentPassword !== "string" ||
        !(await verifyPassword(currentPassword, user.password_hash))
      )
    ) {
      response.status(401).json({ error: "รหัสผ่านปัจจุบันไม่ถูกต้อง" });
      return;
    }

    const passwordHash = await hashPassword(newPassword);
    const [result] = await db.execute<ResultSetHeader>(
      `UPDATE users SET password_hash = ?
       WHERE user_id = ? AND password_hash <=> ?`,
      [passwordHash, user.user_id, user.password_hash],
    );
    if (result.affectedRows !== 1) {
      response.status(400).json({
        error: "ไม่สามารถเปลี่ยนรหัสผ่านได้ กรุณาลองอีกครั้ง",
      });
      return;
    }
    response.json({ message: "เปลี่ยนรหัสผ่านแล้ว" });
  } catch (error) {
    console.error("Failed to change user password:", error);
    response.status(500).json({ error: "ไม่สามารถเปลี่ยนรหัสผ่านได้" });
  }
});

export default router;
