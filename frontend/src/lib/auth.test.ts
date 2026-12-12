import { describe, expect, it } from "vitest";
import { isAdministrator } from "./auth";

describe("role-based navigation access", () => {
  it("grants administrator navigation only to accounts with the admin role", () => {
    expect(isAdministrator({
      full_name: "Admin",
      email: "admin@example.com",
      role: "admin",
    })).toBe(true);
    expect(isAdministrator({
      full_name: "User",
      email: "user@example.com",
      role: "user",
    })).toBe(false);
    expect(isAdministrator(null)).toBe(false);
  });

});
