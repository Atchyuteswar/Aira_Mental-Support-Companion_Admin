export const DEFAULT_BACKEND_URL =
  import.meta.env.VITE_BACKEND_URL?.trim() ||
  "https://aira-mental-support-companion-app.onrender.com";

export type HealthResponse = {
  status: string;
  model: string;
  llm_provider?: string;
  version: string;
  database: string;
  model_proxy_ready: boolean;
  features: string[];
};

export type ModelRecord = {
  version: string;
  filename: string;
  url: string;
  size_mb: number;
  release_notes: string;
  is_active: boolean;
  updated_at: string;
};

export type OverviewResponse = {
  database: string;
  hf_token_configured: boolean;
  ollama_model: string;
  counts: {
    users: number;
    messages: number;
    moods: number;
    journal: number;
    memories: number;
    profiles?: number;
    safety_plans?: number;
    pinned_memories?: number;
  };
  active_model: ModelRecord | null;
};

export type AnalyticsResponse = {
  mood_distribution: Record<string, number>;
  messages_last_7d: number;
  new_users_last_7d: number;
};

export type UserRow = {
  id: string;
  email: string;
  display_name: string;
  created_at: string;
  messages: number;
  moods: number;
  journal: number;
  memories: number;
  storage_bytes?: number;
  storage_limit_bytes?: number;
  storage_percent?: number;
  onboarding_completed?: boolean;
  profile_filled?: boolean;
  support_style?: string;
  preferred_name?: string;
  focus_areas?: string[];
};

export type LogEntry = {
  id: string;
  timestamp: string;
  level: "info" | "warn" | "error";
  source: string;
  message: string;
  method: string;
  path: string;
  status: number;
  duration_ms: number;
};

export type LogsResponse = {
  uptime_seconds: number;
  total_buffered: number;
  logs: LogEntry[];
};

export type ModelHealthResponse = {
  version?: string;
  filename?: string;
  url?: string;
  reachable: boolean;
  http_status?: number;
  latency_ms?: number;
  size_mb?: number;
  hf_token_configured?: boolean;
  error?: string;
};

export type LlmTestResponse = {
  provider: string;
  model: string;
  persona?: string;
  reply: string;
};

export type SafetyTestResponse = {
  triggered: boolean;
  reply: string | null;
  resources: { name: string; contact: string }[];
};

export type ConfigResponse = {
  version: string;
  uptime_seconds: number;
  database: string;
  is_remote_db: boolean;
  llm_provider: string;
  model_name: string;
  llm_endpoint_host: string;
  allowed_origins: string[];
  personas: string[];
  user_storage_limit_mb?: number;
  max_user_memories?: number;
  flags: {
    hf_token: boolean;
    encryption_key_env: boolean;
    auth_secret_env: boolean;
    app_shared_secret: boolean;
    admin_api_key: boolean;
    llm_api_url: boolean;
  };
};

export type DbStatsResponse = {
  database: string;
  is_remote_db: boolean;
  latency_ms: number;
  tables: Record<string, number>;
  total_rows: number;
};

export type UserSummaryResponse = {
  user: {
    id: string;
    email: string;
    display_name: string;
    created_at: string;
  };
  last_message_at: string | null;
  last_mood: { mood: string; timestamp: string } | null;
  last_journal_at: string | null;
  mood_breakdown: Record<string, number>;
  top_mood_tags?: Record<string, number>;
  memory_categories: Record<string, number>;
  pinned_memories?: number;
  has_safety_plan?: boolean;
  storage?: {
    used_bytes: number;
    limit_bytes: number;
    percent_used: number;
    warning: boolean;
    limit_reached: boolean;
    breakdown: {
      messages: number;
      memories: number;
      journal: number;
      moods: number;
      profile: number;
    };
  };
  profile?: {
    preferred_name: string;
    pronouns: string;
    focus_areas: string[];
    support_style: string;
    onboarding_completed: boolean;
    profile_filled?: boolean;
    has_triggers: boolean;
    has_coping: boolean;
    has_about_me: boolean;
    updated_at: string;
  } | null;
};

export type ManifestResponse = {
  active_version: string;
  active_model: {
    version: string;
    filename: string;
    size_mb: number;
    release_notes: string;
    updated_at: string;
  } | null;
};

export type AdminNotificationRecord = {
  id: string;
  target_user_id: string;
  title: string;
  body: string;
  created_at: string;
};

export type AdminNotificationsListResponse = {
  registered_devices: number;
  notifications: AdminNotificationRecord[];
};

export type AdminSendNotificationResponse = AdminNotificationRecord & {
  tokens_targeted: number;
  expo_sent: number;
  expo_errors: string[];
};

export async function adminFetch<T>(
  baseUrl: string,
  adminKey: string,
  path: string,
  options: RequestInit = {},
): Promise<{ data: T; elapsedMs: number }> {
  const cleanBase = baseUrl.trim().replace(/\/+$/, "");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (adminKey.trim()) {
    headers["X-Admin-Key"] = adminKey.trim();
  }

  const t0 = performance.now();
  const resp = await fetch(`${cleanBase}${path}`, { ...options, headers });
  const elapsedMs = Math.round(performance.now() - t0);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data?.detail || `HTTP ${resp.status}`);
  }
  return { data: data as T, elapsedMs };
}
