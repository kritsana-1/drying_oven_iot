import {
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { db } from "../config/db";

export interface AuthenticatedUser {
  user_id: number;
  email: string;
  full_name: string;
  role: string;
}

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
}

export function getAuthenticatedUser(request: Request): AuthenticatedUser | null {
  return (request as Request & { user?: AuthenticatedUser }).user ?? null;
}

interface UserRow extends RowDataPacket, AuthenticatedUser {}

interface TokenPayload {
  sub: number;
  exp: number;
}

const jwtSecret = process.env.JWT_SECRET ?? randomBytes(32).toString("hex");

if (!process.env.JWT_SECRET) {
  console.warn("JWT_SECRET is unset; using an ephemeral development key");
}

export function createAuthToken(user: AuthenticatedUser): string {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "HS256", typ: "JWT" });
  const payload = encode({
    sub: user.user_id,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 8,
  });
  const signature = createHmac("sha256", jwtSecret)
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${signature}`;
}

function parseToken(token: string): TokenPayload | null {
  const [header, payload, signature, extra] = token.split(".");
  if (!header || !payload || !signature || extra !== undefined) return null;

  const expectedSignature = createHmac("sha256", jwtSecret)
    .update(`${header}.${payload}`)
    .digest();
  let actualSignature: Buffer;
  try {
    actualSignature = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (
    actualSignature.length !== expectedSignature.length ||
    !timingSafeEqual(actualSignature, expectedSignature)
  ) {
    return null;
  }

  try {
    const decodedHeader: unknown = JSON.parse(Buffer.from(header, "base64url").toString("utf8"));
    const decodedPayload: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (
      typeof decodedHeader !== "object" ||
      decodedHeader === null ||
      !("alg" in decodedHeader) ||
      decodedHeader.alg !== "HS256" ||
      typeof decodedPayload !== "object" ||
      decodedPayload === null ||
      !("sub" in decodedPayload) ||
      !("exp" in decodedPayload) ||
      !Number.isSafeInteger(decodedPayload.sub) ||
      !Number.isSafeInteger(decodedPayload.exp) ||
      (decodedPayload.exp as number) <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return {
      sub: decodedPayload.sub as number,
      exp: decodedPayload.exp as number,
    };
  } catch {
    return null;
  }
}

async function loadAuthenticatedUser(
  request: Request,
  response: Response,
): Promise<AuthenticatedUser | null> {
  const authorization = request.get("authorization");
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  const payload = match ? parseToken(match[1]) : null;
  if (!payload) {
    response.status(401).json({ error: "Authentication required" });
    return null;
  }

  try {
    const [users] = await db.execute<UserRow[]>(
      `SELECT user_id, email, full_name, role
       FROM users WHERE user_id = ? LIMIT 1`,
      [payload.sub],
    );
    if (!users[0]) {
      response.status(401).json({ error: "User account no longer exists" });
      return null;
    }
    return users[0];
  } catch (error) {
    console.error("Failed to load authenticated user:", error);
    response.status(500).json({ error: "Unable to verify user account" });
    return null;
  }
}

export const requireAuth: RequestHandler = (
  request: Request,
  response: Response,
  next: NextFunction,
) => {
  void loadAuthenticatedUser(request, response)
    .then((user) => {
      if (!user) return;
      (request as AuthenticatedRequest).user = user;
      next();
    })
    .catch((error: unknown) => {
      console.error("Authentication middleware failed:", error);
      response.status(500).json({ error: "Unable to verify user account" });
    });
};

export const requireAdmin: RequestHandler = (
  request: Request,
  response: Response,
  next: NextFunction,
) => {
  void loadAuthenticatedUser(request, response)
    .then((user) => {
      if (!user) return;
      if (user.role !== "admin") {
        response.status(403).json({ error: "Administrator access required" });
        return;
      }
      (request as AuthenticatedRequest).user = user;
      next();
    })
    .catch((error: unknown) => {
      console.error("Administrator authorization middleware failed:", error);
      response.status(500).json({ error: "Unable to verify user account" });
    });
};
