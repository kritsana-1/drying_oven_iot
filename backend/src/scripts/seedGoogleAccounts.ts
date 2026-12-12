import "dotenv/config";
import type { ResultSetHeader } from "mysql2/promise";
import { db } from "../config/db";

const googleProfiles = [
  {
    email: "sb6740248101@lru.ac.th",
    fullName: "",
    role: "admin",
  },
  {
    email: "sb6740248111@lru.ac.th",
    fullName: "nake",
    role: "user",
  },
] as const;

async function seedGoogleAccounts(): Promise<void> {
  try {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Google profile seeding may only run outside production");
    }

    await db.execute(
      `DELETE FROM users
       WHERE email IN ('admin@smartdryer.local', 'user@smartdryer.local')`,
    );

    for (const account of googleProfiles) {
      const [result] = await db.execute<ResultSetHeader>(
        `INSERT INTO users (email, password_hash, full_name, role)
         VALUES (?, NULL, ?, ?)
         ON DUPLICATE KEY UPDATE
           password_hash = NULL,
           full_name = ?,
           role = ?`,
        [
          account.email,
          account.fullName,
          account.role,
          account.fullName,
          account.role,
        ],
      );
      console.log(
        `${result.affectedRows > 0 ? "Seeded" : "Unchanged"} ${account.role} Google profile: ${account.email}`,
      );
    }
  } finally {
    await db.end();
  }
}

void seedGoogleAccounts().catch((error: unknown) => {
  console.error("Failed to seed Google profiles:", error);
  process.exitCode = 1;
});
