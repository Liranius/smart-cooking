import { demoMode } from "@/demo-mode";

const API_BASE = "/smart-cooking/api";

interface ApiError {
  code: string;
  message: string;
  details?: unknown;
}

export class ApiRequestError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (demoMode) throw new Error("演示模式不连接服务器");
  const url = `${API_BASE}${path}`;
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const res = await fetch(url, {
    ...options,
    credentials: "include",
    cache: "no-store",
    headers,
  });

  if (res.status === 204) return undefined as T;

  if (!res.ok) {
    // A gateway can send plain text or an empty response. Keep the HTTP status.
    const err: Partial<ApiError> = (await res.json().catch(() => null)) ?? {};
    throw new ApiRequestError(
      err.code ?? "UNKNOWN",
      err.message ?? res.statusText,
      res.status,
      err.details,
    );
  }

  return res.json() as Promise<T>;
}

export const api = {
  get<T>(path: string): Promise<T> {
    return request<T>(path);
  },
  post<T>(path: string, data?: unknown): Promise<T> {
    return request<T>(path, {
      method: "POST",
      body: data ? JSON.stringify(data) : undefined,
    });
  },
};

// Auth endpoints
export interface UserInfo {
  username: string;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LlmConfig {
  provider: "deepseek" | "openai" | "claude";
  model?: string;
  apiKey?: string;
  baseUrl?: string;
}

export const authApi = {
  login: (data: LoginRequest) => api.post<UserInfo>("/auth/login", data),
  logout: () => api.post<void>("/auth/logout"),
  me: () => api.get<UserInfo>("/auth/me"),
};

export const recipeApi = {
  parse: (llmConfig: LlmConfig, input: unknown) =>
    api.post<unknown>("/recipes/parse", { llmConfig, input }),
  refine: (llmConfig: LlmConfig, input: unknown) =>
    api.post<unknown>("/recipes/refine", { llmConfig, input }),
};
