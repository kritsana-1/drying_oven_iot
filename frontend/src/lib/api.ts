export const API_BASE = (
  import.meta.env.VITE_API_URL ?? "http://localhost:5000/api"
).replace(/\/+$/, "");

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: string; signal?: AbortSignal } = {},
): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });
  if (options.body) headers.set("Content-Type", "application/json");
  const token = localStorage.getItem("drying-oven-token");
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body,
    signal: options.signal,
  });
  const responseText = await response.text();
  let payload: unknown;

  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch (error) {
      if (response.ok) throw error;
    }
  }

  if (!response.ok) {
    if (typeof payload === "object" && payload !== null) {
      const body = payload as { error?: unknown; message?: unknown };
      if (typeof body.error === "string") throw new Error(body.error);
      if (typeof body.message === "string") throw new Error(body.message);
    }
    throw new Error(`Request failed with HTTP ${response.status}`);
  }

  return payload as T;
}

export interface BatchRecord {
  batch_id: number;
  user_id: number;
  material_name: string;
  initial_weight: number | string;
  target_weight: number | string;
  target_humidity_min: number | string;
  target_humidity_max: number | string;
  start_time: string;
  end_time: string | null;
  batch_status: string;
}

export interface NodeRecord {
  node_id: string;
  node_name: string;
  position: string;
  status: string;
  last_seen: string | null;
}
