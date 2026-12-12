import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API_BASE, apiRequest } from "./api";

const fetchMock = vi.fn<typeof fetch>();
const getItemMock = vi.fn<(key: string) => string | null>();

describe("apiRequest", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    getItemMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("localStorage", { getItem: getItemMock });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends JSON requests with the saved bearer token and parses the response", async () => {
    getItemMock.mockReturnValue("session-token");
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ status: "ok" }), { status: 200 }),
    );

    await expect(apiRequest<{ status: string }>("/health", {
      method: "POST",
      body: JSON.stringify({ ping: true }),
    })).resolves.toEqual({ status: "ok" });

    const [, options] = fetchMock.mock.calls[0];
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE}/health`,
      expect.objectContaining({ method: "POST", body: '{"ping":true}' }),
    );
    expect(new Headers(options?.headers).get("Authorization")).toBe("Bearer session-token");
    expect(new Headers(options?.headers).get("Content-Type")).toBe("application/json");
  });

  it("surfaces API error messages and falls back to the HTTP status", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ error: "Access denied" }), { status: 403 }),
    );
    await expect(apiRequest("/admin")).rejects.toThrow("Access denied");

    fetchMock.mockResolvedValue(new Response("unavailable", { status: 503 }));
    await expect(apiRequest("/health")).rejects.toThrow("Request failed with HTTP 503");
  });
});
