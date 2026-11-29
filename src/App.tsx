import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  HardDrive,
  KeyRound,
  LayoutDashboard,
  Play,
  RefreshCw,
  ScrollText,
  Search,
  Server,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  Wrench,
  X,
} from "lucide-react";
import {
  adminFetch,
  AnalyticsResponse,
  DEFAULT_BACKEND_URL,
  HealthResponse,
  LlmTestResponse,
  LogEntry,
  LogsResponse,
  ModelHealthResponse,
  ModelRecord,
  OverviewResponse,
  UserRow,
  UserSummaryResponse,
} from "./api";
import { SystemToolsTab } from "./SystemToolsTab";

type ViewId = "overview" | "logs" | "models" | "users" | "system";

const MOOD_COLORS: Record<string, string> = {
  calm: "#2D7A6E",
  happy: "#C4842D",
  anxious: "#4A6FA5",
  low: "#6E6A86",
  overwhelmed: "#B85C38",
};

function formatUptime(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m}m ${sec % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function App() {
  const [baseUrl, setBaseUrl] = useState(
    () => sessionStorage.getItem("admin_base") || DEFAULT_BACKEND_URL,
  );
  const [adminKey, setAdminKey] = useState(
    () => sessionStorage.getItem("admin_key") || "",
  );
  const [view, setView] = useState<ViewId>("overview");
  const [autoRefresh, setAutoRefresh] = useState(true);

  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [banner, setBanner] = useState<{ type: "ok" | "error"; text: string } | null>(
    null,
  );

  // Core data
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [models, setModels] = useState<ModelRecord[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [logsData, setLogsData] = useState<LogsResponse | null>(null);
  const [modelHealth, setModelHealth] = useState<ModelHealthResponse | null>(null);
  const [checkingModel, setCheckingModel] = useState(false);

  // Filters & forms
  const [logLevel, setLogLevel] = useState<"all" | "info" | "warn" | "error">("all");
  const [logSearch, setLogSearch] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [selectedUser, setSelectedUser] = useState<UserRow | null>(null);
  const [userSummary, setUserSummary] = useState<UserSummaryResponse | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [editUserName, setEditUserName] = useState("");
  const [editUserEmail, setEditUserEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [createEmail, setCreateEmail] = useState("");
  const [createName, setCreateName] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [creatingUser, setCreatingUser] = useState(false);
  const [probingVersion, setProbingVersion] = useState<string | null>(null);
  const [probeResults, setProbeResults] = useState<Record<string, ModelHealthResponse>>({});

  // Model form
  const [editingVersion, setEditingVersion] = useState<string | null>(null);
  const [mVersion, setMVersion] = useState("");
  const [mSize, setMSize] = useState("1930");
  const [mUrl, setMUrl] = useState("");
  const [mNotes, setMNotes] = useState("");
  const [mActivate, setMActivate] = useState(true);

  // LLM Test
  const [llmPrompt, setLlmPrompt] = useState("Say hello in one short sentence.");
  const [llmTesting, setLlmTesting] = useState(false);
  const [llmResult, setLlmResult] = useState<{
    text: string;
    provider?: string;
    model?: string;
    ms?: number;
    error?: boolean;
  } | null>(null);

  const refreshAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        sessionStorage.setItem("admin_base", baseUrl);
        if (adminKey) sessionStorage.setItem("admin_key", adminKey);

        const [h, ov, an, md, us, lg] = await Promise.all([
          adminFetch<HealthResponse>(baseUrl, adminKey, "/"),
          adminFetch<OverviewResponse>(baseUrl, adminKey, "/admin/overview"),
          adminFetch<AnalyticsResponse>(baseUrl, adminKey, "/admin/analytics"),
          adminFetch<{ models: ModelRecord[] }>(baseUrl, adminKey, "/admin/models"),
          adminFetch<{ users: UserRow[] }>(baseUrl, adminKey, "/admin/users"),
          adminFetch<LogsResponse>(baseUrl, adminKey, "/admin/logs?limit=150"),
        ]);

        setHealth(h.data);
        setPingMs(h.elapsedMs);
        setOverview(ov.data);
        setAnalytics(an.data);
        setModels(md.data.models);
        setUsers(us.data.users);
        setLogsData(lg.data);
        setConnected(true);
        if (!silent) setBanner({ type: "ok", text: `Connected to ${baseUrl}` });
      } catch (err) {
        setConnected(false);
        setBanner({
          type: "error",
          text: err instanceof Error ? err.message : "Failed to connect",
        });
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [baseUrl, adminKey],
  );

  // Initial load
  useEffect(() => {
    refreshAll(false);
  }, []);

  // Auto-refresh live logs & overview every 8s when connected
  useEffect(() => {
    if (!autoRefresh || !connected) return;
    const id = setInterval(() => {
      refreshAll(true);
    }, 8000);
    return () => clearInterval(id);
  }, [autoRefresh, connected, refreshAll]);

  const checkModelCondition = async () => {
    setCheckingModel(true);
    try {
      const { data } = await adminFetch<ModelHealthResponse>(
        baseUrl,
        adminKey,
        "/admin/model-health",
      );
      setModelHealth(data);
      refreshAll(true);
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Model health check failed",
      });
    } finally {
      setCheckingModel(false);
    }
  };

  const runLlmTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setLlmTesting(true);
    try {
      const { data, elapsedMs } = await adminFetch<LlmTestResponse>(
        baseUrl,
        adminKey,
        "/admin/test-llm",
        {
          method: "POST",
          body: JSON.stringify({ prompt: llmPrompt }),
        },
      );
      setLlmResult({
        text: data.reply,
        provider: data.provider,
        model: data.model,
        ms: elapsedMs,
      });
      refreshAll(true);
    } catch (err) {
      setLlmResult({
        text: err instanceof Error ? err.message : "LLM test failed",
        error: true,
      });
    } finally {
      setLlmTesting(false);
    }
  };

  const handlePublishModel = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminFetch(baseUrl, adminKey, "/admin/models", {
        method: "POST",
        body: JSON.stringify({
          version: mVersion.trim(),
          filename: `companion-${mVersion.trim()}.gguf`,
          url: mUrl.trim(),
          size_mb: parseInt(mSize, 10) || 1930,
          release_notes: mNotes.trim(),
          activate: mActivate,
        }),
      });
      setEditingVersion(null);
      setMVersion("");
      setMSize("1930");
      setMUrl("");
      setMNotes("");
      setMActivate(true);
      await refreshAll(true);
      setBanner({ type: "ok", text: `Saved model version ${mVersion.trim()}` });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save model",
      });
    }
  };

  const handleActivateModel = async (version: string) => {
    try {
      await adminFetch(
        baseUrl,
        adminKey,
        `/admin/models/${encodeURIComponent(version)}/activate`,
        { method: "POST" },
      );
      await refreshAll(true);
      setBanner({ type: "ok", text: `Activated ${version} for all mobile users` });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Activation failed",
      });
    }
  };

  const handleDeleteModel = async (version: string) => {
    if (!confirm(`Delete model version ${version}?`)) return;
    try {
      await adminFetch(
        baseUrl,
        adminKey,
        `/admin/models/${encodeURIComponent(version)}`,
        { method: "DELETE" },
      );
      await refreshAll(true);
      setBanner({ type: "ok", text: `Deleted model ${version}` });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Delete failed",
      });
    }
  };

  const handleClearLogs = async () => {
    try {
      await adminFetch(baseUrl, adminKey, "/admin/logs", { method: "DELETE" });
      await refreshAll(true);
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to clear logs",
      });
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    try {
      await adminFetch(
        baseUrl,
        adminKey,
        `/admin/users/${encodeURIComponent(selectedUser.id)}/reset-password`,
        {
          method: "POST",
          body: JSON.stringify({ new_password: newPassword }),
        },
      );
      setNewPassword("");
      setBanner({ type: "ok", text: `Password updated for ${selectedUser.email}` });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Password reset failed",
      });
    }
  };

  const handleWipeUserData = async () => {
    if (!selectedUser) return;
    if (!confirm(`Wipe all encrypted data for ${selectedUser.email}?`)) return;
    try {
      await adminFetch(
        baseUrl,
        adminKey,
        `/admin/users/${encodeURIComponent(selectedUser.id)}/data`,
        { method: "DELETE" },
      );
      setSelectedUser(null);
      await refreshAll(true);
      setBanner({ type: "ok", text: `Wiped data for ${selectedUser.email}` });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Wipe failed",
      });
    }
  };

  const handleDeleteUser = async () => {
    if (!selectedUser) return;
    if (!confirm(`Permanently delete ${selectedUser.email} and all data?`)) return;
    try {
      await adminFetch(
        baseUrl,
        adminKey,
        `/admin/users/${encodeURIComponent(selectedUser.id)}`,
        { method: "DELETE" },
      );
      setSelectedUser(null);
      await refreshAll(true);
      setBanner({ type: "ok", text: `Deleted account ${selectedUser.email}` });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Delete failed",
      });
    }
  };

  const exportCsv = () => {
    if (!users.length) return;
    const rows = [
      ["id", "email", "display_name", "created_at", "messages", "moods", "journal", "memories"],
      ...users.map((u) => [
        u.id,
        u.email,
        u.display_name,
        u.created_at,
        u.messages,
        u.moods,
        u.journal,
        u.memories,
      ]),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `aira-users-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const filteredLogs = useMemo(() => {
    const list = logsData?.logs ?? [];
    const q = logSearch.trim().toLowerCase();
    return list.filter((l) => {
      if (logLevel !== "all" && l.level !== logLevel) return false;
      if (!q) return true;
      return (
        l.message.toLowerCase().includes(q) ||
        l.path.toLowerCase().includes(q) ||
        l.source.toLowerCase().includes(q)
      );
    });
  }, [logsData, logLevel, logSearch]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        u.display_name.toLowerCase().includes(q),
    );
  }, [users, userSearch]);

  const moodEntries = useMemo(() => {
    const dist = analytics?.mood_distribution ?? {};
    const entries = Object.entries(dist).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((sum, [, c]) => sum + c, 0) || 1;
    return entries.map(([mood, count]) => ({
      mood,
      count,
      pct: Math.round((count / total) * 100),
      color: MOOD_COLORS[mood] || "#5BB5AC",
    }));
  }, [analytics]);

  const handleProbeModelVersion = async (version: string) => {
    setProbingVersion(version);
    try {
      const { data } = await adminFetch<ModelHealthResponse>(
        baseUrl,
        adminKey,
        `/admin/models/${encodeURIComponent(version)}/health`,
      );
      setProbeResults((prev) => ({ ...prev, [version]: data }));
      setBanner({
        type: data.reachable ? "ok" : "error",
        text: data.reachable
          ? `Model ${version} reachable (HTTP ${data.http_status}, ${data.latency_ms} ms, ${data.size_mb} MB).`
          : `Model ${version} unreachable: ${data.error || `HTTP ${data.http_status}`}`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Probe failed",
      });
    } finally {
      setProbingVersion(null);
    }
  };

  const openManageUser = async (u: UserRow) => {
    setSelectedUser(u);
    setEditUserName(u.display_name);
    setEditUserEmail(u.email);
    setNewPassword("");
    setUserSummary(null);
    setLoadingSummary(true);
    try {
      const { data } = await adminFetch<UserSummaryResponse>(
        baseUrl,
        adminKey,
        `/admin/users/${encodeURIComponent(u.id)}/summary`,
      );
      setUserSummary(data);
    } catch {
      // Backend v2.3.0 required for summary; keep drawer usable without it
    } finally {
      setLoadingSummary(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createEmail.trim() || createPassword.length < 6) return;
    setCreatingUser(true);
    try {
      await adminFetch(baseUrl, adminKey, "/admin/users", {
        method: "POST",
        body: JSON.stringify({
          email: createEmail.trim(),
          password: createPassword,
          display_name: createName.trim(),
        }),
      });
      setCreateEmail("");
      setCreateName("");
      setCreatePassword("");
      setShowCreateUser(false);
      setBanner({ type: "ok", text: "User account created." });
      await refreshAll(true);
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Could not create user",
      });
    } finally {
      setCreatingUser(false);
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    try {
      await adminFetch(
        baseUrl,
        adminKey,
        `/admin/users/${encodeURIComponent(selectedUser.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            display_name: editUserName.trim(),
            email: editUserEmail.trim(),
          }),
        },
      );
      setSelectedUser({
        ...selectedUser,
        display_name: editUserName.trim(),
        email: editUserEmail.trim().toLowerCase(),
      });
      setBanner({ type: "ok", text: "User profile updated." });
      await refreshAll(true);
    } catch (err) {
      setBanner({
        type: "error",
        text: err instanceof Error ? err.message : "Update failed",
      });
    }
  };

  const navItems: { id: ViewId; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "overview", label: "Command Center", icon: <LayoutDashboard className="w-4 h-4" /> },
    {
      id: "logs",
      label: "Live Logs",
      icon: <ScrollText className="w-4 h-4" />,
      badge: logsData?.logs.filter((l) => l.level === "error").length || undefined,
    },
    { id: "models", label: "Models & AI", icon: <Cpu className="w-4 h-4" /> },
    {
      id: "users",
      label: "Users & Data",
      icon: <Users className="w-4 h-4" />,
      badge: overview?.counts.users || undefined,
    },
    { id: "system", label: "System & Tools", icon: <Wrench className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#0C0D0B] text-[#F2EFE9]">
      {/* Left Sidebar */}
      <aside className="lg:w-64 border-b lg:border-b-0 lg:border-r border-[#242722] bg-[#121311] p-4 flex flex-col gap-6 shrink-0">
        <div className="flex items-center justify-between lg:justify-start gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#1A2E2B] flex items-center justify-center">
              <div className="w-3 h-3 rounded-full bg-[#5BB5AC]" />
            </div>
            <div>
              <h1 className="font-editorial text-lg font-bold tracking-tight leading-tight">
                Aira
              </h1>
              <p className="text-[11px] text-[#918D84] uppercase tracking-wider">
                Ops Console
              </p>
            </div>
          </div>
          <span
            className={`lg:hidden inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border ${
              connected
                ? "border-[#237A57] bg-[#162921] text-[#4CAE82]"
                : "border-[#5A2D29] bg-[#241717] text-[#E06C60]"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                connected ? "bg-[#4CAE82]" : "bg-[#E06C60]"
              }`}
            />
            {connected ? "Online" : "Offline"}
          </span>
        </div>

        <nav className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0">
          {navItems.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition whitespace-nowrap cursor-pointer ${
                  active
                    ? "bg-[#1A2E2B] text-[#5BB5AC] border border-[#2A4B46]"
                    : "text-[#918D84] hover:text-[#F2EFE9] hover:bg-[#1B1D19] border border-transparent"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span className="tabular text-[11px] px-1.5 py-0.5 rounded-md bg-[#232520] text-[#F2EFE9]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden lg:flex flex-col gap-2 mt-auto pt-4 border-t border-[#242722] text-xs text-[#918D84]">
          <div className="flex items-center justify-between">
            <span>Status</span>
            <span className={connected ? "text-[#4CAE82] font-semibold" : "text-[#E06C60]"}>
              {connected ? "Connected" : "Disconnected"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Latency</span>
            <span className="tabular text-[#F2EFE9]">
              {pingMs !== null ? `${pingMs} ms` : "—"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Uptime</span>
            <span className="tabular text-[#F2EFE9]">
              {logsData ? formatUptime(logsData.uptime_seconds) : "—"}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Connection Bar */}
        <header className="border-b border-[#242722] bg-[#121311]/70 backdrop-blur px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              refreshAll(false);
            }}
            className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]"
          >
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="Backend URL"
              className="flex-1 min-w-[220px] max-w-md bg-[#0C0D0B] border border-[#2A2B26] rounded-lg px-3 py-1.5 text-sm text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
            />
            <input
              type="password"
              value={adminKey}
              onChange={(e) => setAdminKey(e.target.value)}
              placeholder="X-Admin-Key"
              className="w-44 bg-[#0C0D0B] border border-[#2A2B26] rounded-lg px-3 py-1.5 text-sm text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 bg-[#5BB5AC] hover:bg-[#4CA39A] text-[#0C0D0B] font-semibold text-sm px-3.5 py-1.5 rounded-lg transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              {loading ? "Connecting..." : "Connect"}
            </button>
          </form>

          <label className="inline-flex items-center gap-2 text-xs text-[#918D84] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="accent-[#5BB5AC]"
            />
            Live tail (8s)
          </label>
        </header>

        <main className="p-5 md:p-6 max-w-6xl w-full mx-auto flex flex-col gap-5">
          {banner && (
            <div
              className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-sm ${
                banner.type === "error"
                  ? "bg-[#241717] border-[#6E3532] text-[#E06C60]"
                  : "bg-[#162921] border-[#237A57] text-[#4CAE82]"
              }`}
            >
              <span>{banner.text}</span>
              <button onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* OVERVIEW VIEW */}
          {view === "overview" && (
            <div className="flex flex-col gap-5">
              {/* System Condition Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                <StatusCard
                  icon={<Server className="w-4 h-4 text-[#5BB5AC]" />}
                  label="Backend API"
                  value={connected ? `v${health?.version ?? "2.2.0"} Online` : "Offline"}
                  sub={pingMs !== null ? `${pingMs} ms · uptime ${formatUptime(logsData?.uptime_seconds ?? 0)}` : "Not connected"}
                  ok={connected}
                />
                <StatusCard
                  icon={<Database className="w-4 h-4 text-[#5BB5AC]" />}
                  label="Database"
                  value={(overview?.database ?? health?.database ?? "—").toUpperCase()}
                  sub="Fernet AES encrypted at rest"
                  ok={Boolean(overview?.database)}
                />
                <StatusCard
                  icon={<Cpu className="w-4 h-4 text-[#5BB5AC]" />}
                  label="Cloud LLM"
                  value={health?.llm_provider ?? "—"}
                  sub={health?.model ?? "Not configured"}
                  ok={Boolean(health?.model_proxy_ready)}
                />
                <StatusCard
                  icon={<HardDrive className="w-4 h-4 text-[#5BB5AC]" />}
                  label="OTA GGUF Model"
                  value={overview?.active_model?.version ?? "—"}
                  sub={
                    overview?.hf_token_configured
                      ? `HF proxy ready · ${overview?.active_model?.size_mb ?? 1930} MB`
                      : "HF_TOKEN missing on server"
                  }
                  ok={Boolean(overview?.hf_token_configured)}
                />
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
                <KpiCard
                  label="Users"
                  value={overview?.counts.users ?? "—"}
                  delta={analytics ? `+${analytics.new_users_last_7d} (7d)` : undefined}
                />
                <KpiCard
                  label="Onboarded"
                  value={overview?.counts.profiles ?? "—"}
                  delta={
                    overview?.counts.users
                      ? `${Math.round(((overview.counts.profiles ?? 0) / overview.counts.users) * 100)}% setup`
                      : undefined
                  }
                />
                <KpiCard
                  label="Messages"
                  value={overview?.counts.messages ?? "—"}
                  delta={analytics ? `+${analytics.messages_last_7d} (7d)` : undefined}
                />
                <KpiCard label="Mood Check-ins" value={overview?.counts.moods ?? "—"} />
                <KpiCard label="Journal Entries" value={overview?.counts.journal ?? "—"} />
                <KpiCard label="Memories" value={overview?.counts.memories ?? "—"} />
              </div>

              {/* Mood Distribution + Recent Live Events */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="bg-[#151714] border border-[#242722] rounded-2xl p-5 flex flex-col gap-4">
                  <div>
                    <h2 className="font-editorial text-lg font-bold">Aggregate Mood Distribution</h2>
                    <p className="text-xs text-[#918D84] mt-0.5">
                      Privacy-preserving counts across all users. Notes stay encrypted.
                    </p>
                  </div>
                  {moodEntries.length === 0 ? (
                    <p className="text-sm text-[#918D84]">No mood check-ins recorded yet.</p>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {moodEntries.map((m) => (
                        <div key={m.mood} className="flex flex-col gap-1">
                          <div className="flex justify-between text-xs">
                            <span className="capitalize font-semibold">{m.mood}</span>
                            <span className="tabular text-[#918D84]">
                              {m.count} ({m.pct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#0C0D0B] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${m.pct}%`, backgroundColor: m.color }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="bg-[#151714] border border-[#242722] rounded-2xl p-5 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-editorial text-lg font-bold">Recent Activity</h2>
                    <button
                      onClick={() => setView("logs")}
                      className="text-xs font-semibold text-[#5BB5AC] hover:underline cursor-pointer"
                    >
                      Open Live Logs →
                    </button>
                  </div>
                  <div className="flex flex-col divide-y divide-[#242722]">
                    {(logsData?.logs ?? []).slice(0, 7).map((log) => (
                      <div key={log.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <LevelDot level={log.level} />
                          <span className="font-mono truncate text-[#F2EFE9]">{log.message}</span>
                        </div>
                        <span className="tabular text-[#918D84] shrink-0">
                          {log.duration_ms > 0 ? `${log.duration_ms}ms` : ""}
                        </span>
                      </div>
                    ))}
                    {(!logsData || logsData.logs.length === 0) && (
                      <p className="text-sm text-[#918D84] py-2">No events logged yet.</p>
                    )}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* LIVE LOGS VIEW */}
          {view === "logs" && (
            <section className="bg-[#151714] border border-[#242722] rounded-2xl p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-editorial text-xl font-bold flex items-center gap-2">
                    <Activity className="w-5 h-5 text-[#5BB5AC]" />
                    Live Backend Logs
                  </h2>
                  <p className="text-xs text-[#918D84] mt-0.5">
                    Real-time HTTP &amp; system events ({logsData?.total_buffered ?? 0} buffered · zero user PII).
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#918D84] absolute left-3 top-2.5" />
                    <input
                      value={logSearch}
                      onChange={(e) => setLogSearch(e.target.value)}
                      placeholder="Filter path or message..."
                      className="pl-8 pr-3 py-1.5 text-xs bg-[#0C0D0B] border border-[#2A2B26] rounded-lg focus:outline-none focus:border-[#5BB5AC]"
                    />
                  </div>
                  {(["all", "info", "warn", "error"] as const).map((lvl) => (
                    <button
                      key={lvl}
                      onClick={() => setLogLevel(lvl)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold capitalize border cursor-pointer ${
                        logLevel === lvl
                          ? "bg-[#1A2E2B] text-[#5BB5AC] border-[#2A4B46]"
                          : "bg-[#0C0D0B] text-[#918D84] border-[#2A2B26]"
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                  <button
                    onClick={handleClearLogs}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#E06C60] border border-[#5A2D29] hover:bg-[#241717] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                </div>
              </div>

              <div className="bg-[#0C0D0B] border border-[#242722] rounded-xl overflow-hidden">
                <div className="max-h-[540px] overflow-y-auto divide-y divide-[#1D1F1B] font-mono text-xs">
                  {filteredLogs.length === 0 ? (
                    <div className="p-6 text-center text-[#918D84]">No matching logs.</div>
                  ) : (
                    filteredLogs.map((log: LogEntry) => (
                      <div
                        key={log.id}
                        className="px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 hover:bg-[#151714]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="tabular text-[#726D65] shrink-0">
                            {new Date(log.timestamp).toLocaleTimeString()}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                              log.level === "error"
                                ? "bg-[#3A1C1A] text-[#E06C60]"
                                : log.level === "warn"
                                  ? "bg-[#332615] text-[#D99B54]"
                                  : "bg-[#162921] text-[#4CAE82]"
                            }`}
                          >
                            {log.source}
                          </span>
                          <span className="text-[#F2EFE9] break-all">{log.message}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular">
                          {log.status > 0 && (
                            <span
                              className={`px-1.5 py-0.5 rounded font-semibold ${
                                log.status >= 500
                                  ? "text-[#E06C60]"
                                  : log.status >= 400
                                    ? "text-[#D99B54]"
                                    : "text-[#4CAE82]"
                              }`}
                            >
                              {log.status}
                            </span>
                          )}
                          {log.duration_ms > 0 && (
                            <span className="text-[#918D84] w-14 text-right">
                              {log.duration_ms} ms
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          )}

          {/* MODELS & AI CONDITION VIEW */}
          {view === "models" && (
            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Active Model Condition */}
                <section className="bg-[#151714] border border-[#242722] rounded-2xl p-5 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-editorial text-lg font-bold">GGUF Model Health</h2>
                      <p className="text-xs text-[#918D84]">
                        Verify Hugging Face download URL &amp; server HF_TOKEN access.
                      </p>
                    </div>
                    <button
                      onClick={checkModelCondition}
                      disabled={checkingModel}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1A2E2B] text-[#5BB5AC] border border-[#2A4B46] text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${checkingModel ? "animate-spin" : ""}`} />
                      {checkingModel ? "Probing..." : "Check Health"}
                    </button>
                  </div>

                  {modelHealth ? (
                    <div className="bg-[#0C0D0B] border border-[#242722] rounded-xl p-4 flex flex-col gap-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[#918D84]">Reachability</span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            modelHealth.reachable ? "text-[#4CAE82]" : "text-[#E06C60]"
                          }`}
                        >
                          {modelHealth.reachable ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <ShieldAlert className="w-3.5 h-3.5" />
                          )}
                          {modelHealth.reachable
                            ? `Reachable (HTTP ${modelHealth.http_status})`
                            : modelHealth.error || `HTTP ${modelHealth.http_status}`}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#918D84]">Version / Size</span>
                        <span className="tabular font-semibold">
                          {modelHealth.version} · {modelHealth.size_mb} MB
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#918D84]">HF HEAD Latency</span>
                        <span className="tabular">{modelHealth.latency_ms} ms</span>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-[#918D84]">
                      Click <strong>Check Health</strong> to send a HEAD probe to Hugging Face using your server's token.
                    </p>
                  )}
                </section>

                {/* Cloud LLM Tester */}
                <section className="bg-[#151714] border border-[#242722] rounded-2xl p-5 flex flex-col gap-3">
                  <div>
                    <h2 className="font-editorial text-lg font-bold">Test Cloud LLM Fallback</h2>
                    <p className="text-xs text-[#918D84]">
                      Tests <code className="text-[#F2EFE9]">POST /admin/test-llm</code> ({health?.llm_provider ?? "auto"} · {health?.model ?? "—"}).
                    </p>
                  </div>
                  <form onSubmit={runLlmTest} className="flex gap-2">
                    <input
                      value={llmPrompt}
                      onChange={(e) => setLlmPrompt(e.target.value)}
                      className="flex-1 bg-[#0C0D0B] border border-[#2A2B26] rounded-lg px-3 py-2 text-xs text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
                      required
                    />
                    <button
                      type="submit"
                      disabled={llmTesting}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#5BB5AC] text-[#0C0D0B] text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {llmTesting ? "Running..." : "Test"}
                    </button>
                  </form>
                  {llmResult && (
                    <div
                      className={`rounded-xl p-3.5 text-xs border ${
                        llmResult.error
                          ? "bg-[#241717] border-[#6E3532] text-[#E06C60]"
                          : "bg-[#0C0D0B] border-[#242722] text-[#F2EFE9]"
                      }`}
                    >
                      {!llmResult.error && (
                        <div className="text-[11px] text-[#918D84] mb-1.5 tabular">
                          {llmResult.provider} · {llmResult.model} · {llmResult.ms} ms
                        </div>
                      )}
                      <div className="whitespace-pre-wrap leading-relaxed">{llmResult.text}</div>
                    </div>
                  )}
                </section>
              </div>

              {/* OTA Model Publisher & Registry */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section className="lg:col-span-5 bg-[#151714] border border-[#242722] rounded-2xl p-5 flex flex-col gap-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-editorial text-lg font-bold">
                      {editingVersion ? `Edit Model ${editingVersion}` : "Publish OTA Model"}
                    </h2>
                    {editingVersion && (
                      <button
                        onClick={() => {
                          setEditingVersion(null);
                          setMVersion("");
                          setMSize("1930");
                          setMUrl("");
                          setMNotes("");
                          setMActivate(true);
                        }}
                        className="text-xs text-[#918D84] hover:text-[#F2EFE9] cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                  <form onSubmit={handlePublishModel} className="flex flex-col gap-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={mVersion}
                        onChange={(e) => setMVersion(e.target.value)}
                        readOnly={Boolean(editingVersion)}
                        placeholder="Version (e.g. v2)"
                        className="bg-[#0C0D0B] border border-[#2A2B26] rounded-lg px-3 py-2 text-xs text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
                        required
                      />
                      <input
                        type="number"
                        value={mSize}
                        onChange={(e) => setMSize(e.target.value)}
                        placeholder="Size (MB)"
                        className="bg-[#0C0D0B] border border-[#2A2B26] rounded-lg px-3 py-2 text-xs text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
                        required
                      />
                    </div>
                    <input
                      type="url"
                      value={mUrl}
                      onChange={(e) => setMUrl(e.target.value)}
                      placeholder="Hugging Face GGUF URL"
                      className="bg-[#0C0D0B] border border-[#2A2B26] rounded-lg px-3 py-2 text-xs text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
                      required
                    />
                    <input
                      value={mNotes}
                      onChange={(e) => setMNotes(e.target.value)}
                      placeholder="Release notes shown in mobile banner"
                      className="bg-[#0C0D0B] border border-[#2A2B26] rounded-lg px-3 py-2 text-xs text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
                    />
                    <label className="flex items-center gap-2 text-xs text-[#918D84] cursor-pointer py-1">
                      <input
                        type="checkbox"
                        checked={mActivate}
                        onChange={(e) => setMActivate(e.target.checked)}
                        className="accent-[#5BB5AC]"
                      />
                      Activate immediately (push update banner to mobile users)
                    </label>
                    <button
                      type="submit"
                      className="bg-[#5BB5AC] hover:bg-[#4CA39A] text-[#0C0D0B] font-semibold text-xs py-2.5 rounded-lg cursor-pointer"
                    >
                      Save &amp; Publish Version
                    </button>
                  </form>
                </section>

                <section className="lg:col-span-7 bg-[#151714] border border-[#242722] rounded-2xl p-5 flex flex-col gap-3">
                  <h2 className="font-editorial text-lg font-bold">Registered Versions</h2>
                  <div className="flex flex-col gap-2.5">
                    {models.map((m) => (
                      <div
                        key={m.version}
                        className={`p-3.5 rounded-xl bg-[#0C0D0B] border flex flex-col gap-1.5 ${
                          m.is_active ? "border-[#5BB5AC]" : "border-[#242722]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm">{m.version}</span>
                            <span className="tabular text-xs text-[#918D84]">{m.size_mb} MB</span>
                            {m.is_active && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#1A2E2B] text-[#5BB5AC]">
                                ACTIVE
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-xs">
                            <button
                              onClick={() => handleProbeModelVersion(m.version)}
                              disabled={probingVersion === m.version}
                              className="px-2.5 py-1 rounded-md border border-[#2A2B26] text-[#918D84] hover:border-[#5BB5AC] hover:text-[#5BB5AC] cursor-pointer disabled:opacity-50"
                            >
                              {probingVersion === m.version ? "Probing..." : "Probe"}
                            </button>
                            {!m.is_active && (
                              <button
                                onClick={() => handleActivateModel(m.version)}
                                className="px-2.5 py-1 rounded-md border border-[#2A4B46] text-[#5BB5AC] hover:bg-[#1A2E2B] cursor-pointer"
                              >
                                Set Active
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setEditingVersion(m.version);
                                setMVersion(m.version);
                                setMSize(String(m.size_mb));
                                setMUrl(m.url);
                                setMNotes(m.release_notes || "");
                                setMActivate(m.is_active);
                              }}
                              className="px-2.5 py-1 rounded-md border border-[#2A2B26] text-[#918D84] hover:text-[#F2EFE9] cursor-pointer"
                            >
                              Edit
                            </button>
                            {!m.is_active && (
                              <button
                                onClick={() => handleDeleteModel(m.version)}
                                className="px-2.5 py-1 rounded-md border border-[#5A2D29] text-[#E06C60] hover:bg-[#241717] cursor-pointer"
                              >
                                Delete
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-[#918D84]">
                          {m.release_notes || "No release notes"}
                        </p>
                        <p className="font-mono text-[11px] text-[#726D65] break-all">{m.url}</p>
                        {probeResults[m.version] && (
                          <div
                            className={`text-[11px] font-mono px-2.5 py-1 rounded-lg border mt-1 ${
                              probeResults[m.version].reachable
                                ? "border-[#237A57]/40 bg-[#14231C] text-[#7AD1A5]"
                                : "border-[#5A2D29] bg-[#241717] text-[#E06C60]"
                            }`}
                          >
                            {probeResults[m.version].reachable
                              ? `OK · HTTP ${probeResults[m.version].http_status} · ${probeResults[m.version].latency_ms} ms · ${probeResults[m.version].size_mb} MB`
                              : `FAILED · ${probeResults[m.version].error || `HTTP ${probeResults[m.version].http_status}`}`}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* USERS VIEW */}
          {view === "users" && (
            <section className="bg-[#151714] border border-[#242722] rounded-2xl p-5 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-editorial text-xl font-bold">Users &amp; Encrypted Data</h2>
                  <p className="text-xs text-[#918D84]">
                    {filteredUsers.length} account{filteredUsers.length === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#918D84] absolute left-3 top-2.5" />
                    <input
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search email or name..."
                      className="pl-8 pr-3 py-1.5 text-xs bg-[#0C0D0B] border border-[#2A2B26] rounded-lg focus:outline-none focus:border-[#5BB5AC]"
                    />
                  </div>
                  <button
                    onClick={() => setShowCreateUser((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#5BB5AC] text-[#0C0D0B] text-xs font-semibold hover:bg-[#70C7BE] cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {showCreateUser ? "Close" : "Create User"}
                  </button>
                  <button
                    onClick={exportCsv}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2A2B26] text-xs font-semibold hover:bg-[#232520] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                </div>
              </div>

              {showCreateUser && (
                <form
                  onSubmit={handleCreateUser}
                  className="bg-[#0C0D0B] border border-[#2A2B26] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end"
                >
                  <input
                    type="email"
                    required
                    value={createEmail}
                    onChange={(e) => setCreateEmail(e.target.value)}
                    placeholder="Email address"
                    className="bg-[#151714] border border-[#2A2B26] rounded-lg px-3 py-2 text-xs text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
                  />
                  <input
                    value={createName}
                    onChange={(e) => setCreateName(e.target.value)}
                    placeholder="Display name (optional)"
                    className="bg-[#151714] border border-[#2A2B26] rounded-lg px-3 py-2 text-xs text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={createPassword}
                    onChange={(e) => setCreatePassword(e.target.value)}
                    placeholder="Password (min 6 chars)"
                    className="bg-[#151714] border border-[#2A2B26] rounded-lg px-3 py-2 text-xs text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
                  />
                  <button
                    type="submit"
                    disabled={creatingUser}
                    className="bg-[#5BB5AC] hover:bg-[#4CA39A] text-[#0C0D0B] font-semibold text-xs py-2 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    {creatingUser ? "Creating..." : "Create Account"}
                  </button>
                </form>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#242722] text-[11px] uppercase tracking-wider text-[#918D84]">
                      <th className="py-2.5 px-2">User</th>
                      <th className="py-2.5 px-2">Setup / Tone</th>
                      <th className="py-2.5 px-2">Joined</th>
                      <th className="py-2.5 px-2">Msgs</th>
                      <th className="py-2.5 px-2">Moods</th>
                      <th className="py-2.5 px-2">Journal</th>
                      <th className="py-2.5 px-2">Memories</th>
                      <th className="py-2.5 px-2">Storage</th>
                      <th className="py-2.5 px-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E201C] tabular">
                    {filteredUsers.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-6 text-center text-[#918D84] text-xs">
                          No users found.
                        </td>
                      </tr>
                    ) : (
                      filteredUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-[#1A1C18]">
                          <td className="py-3 px-2">
                            <div className="font-semibold text-[#F2EFE9]">
                              {u.display_name}
                              {u.preferred_name && u.preferred_name !== u.display_name && (
                                <span className="text-xs font-normal text-[#5BB5AC] ml-1.5">
                                  ({u.preferred_name})
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#918D84]">{u.email}</div>
                          </td>
                          <td className="py-3 px-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                                  u.onboarding_completed && u.profile_filled !== false
                                    ? "border-[#237A57]/50 bg-[#14231C] text-[#7AD1A5]"
                                    : u.onboarding_completed && u.profile_filled === false
                                      ? "border-[#D97A54]/50 bg-[#261B14] text-[#D97A54]"
                                      : "border-[#383329] bg-[#1A1814] text-[#918D84]"
                                }`}
                              >
                                {u.onboarding_completed && u.profile_filled !== false
                                  ? "Onboarded"
                                  : u.onboarding_completed && u.profile_filled === false
                                    ? "Skipped"
                                    : "Pending"}
                              </span>
                              {u.support_style && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#10110F] border border-[#252822] text-[#C8C4BB] capitalize">
                                  {u.support_style}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-2 text-xs text-[#918D84]">
                            {new Date(u.created_at).toLocaleDateString()}
                          </td>
                          <td className="py-3 px-2">{u.messages}</td>
                          <td className="py-3 px-2">{u.moods}</td>
                          <td className="py-3 px-2">{u.journal}</td>
                          <td className="py-3 px-2">{u.memories}</td>
                          <td className="py-3 px-2">
                            {typeof u.storage_bytes === "number" ? (
                              <div className="flex flex-col gap-1 min-w-[92px]">
                                <span
                                  className={`text-[11px] font-mono ${
                                    (u.storage_percent ?? 0) >= 95
                                      ? "text-[#E06C60]"
                                      : (u.storage_percent ?? 0) >= 80
                                        ? "text-[#D97A54]"
                                        : "text-[#C8C4BB]"
                                  }`}
                                >
                                  {formatBytes(u.storage_bytes)} /{" "}
                                  {formatBytes(u.storage_limit_bytes ?? 10 * 1024 * 1024)}
                                </span>
                                <div className="h-1 w-full rounded-full bg-[#242722] overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      (u.storage_percent ?? 0) >= 95
                                        ? "bg-[#E06C60]"
                                        : (u.storage_percent ?? 0) >= 80
                                          ? "bg-[#D97A54]"
                                          : "bg-[#5BB5AC]"
                                    }`}
                                    style={{
                                      width: `${Math.max(2, Math.min(100, u.storage_percent ?? 0))}%`,
                                    }}
                                  />
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-[#757066]">—</span>
                            )}
                          </td>
                          <td className="py-3 px-2 text-right">
                            <button
                              onClick={() => openManageUser(u)}
                              className="px-3 py-1 rounded-lg border border-[#2A2B26] text-xs font-semibold hover:border-[#5BB5AC] hover:text-[#5BB5AC] cursor-pointer"
                            >
                              Manage
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* SYSTEM & TOOLS VIEW */}
          {view === "system" && (
            <SystemToolsTab
              baseUrl={baseUrl}
              adminKey={adminKey}
              connected={connected}
              onNotify={(type, text) => setBanner({ type, text })}
            />
          )}
        </main>
      </div>

      {/* User Management Drawer */}
      {selectedUser && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#151714] border border-[#2A2B26] rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-editorial text-xl font-bold">{selectedUser.display_name}</h3>
                <p className="text-xs text-[#918D84]">{selectedUser.email}</p>
                <p className="font-mono text-[11px] text-[#726D65] mt-0.5">{selectedUser.id}</p>
              </div>
              <button
                onClick={() => setSelectedUser(null)}
                className="p-1 text-[#918D84] hover:text-[#F2EFE9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Privacy-Safe Activity Summary */}
            <div className="bg-[#0C0D0B] border border-[#242722] rounded-xl p-3.5 flex flex-col gap-2 text-xs">
              <div className="text-[11px] uppercase tracking-wider text-[#918D84]">
                Activity Summary (Privacy-Safe)
              </div>
              {loadingSummary ? (
                <div className="text-[#918D84]">Loading summary...</div>
              ) : userSummary ? (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <div className="text-[#726D65] text-[11px]">Last Chat</div>
                      <div className="text-[#F2EFE9] font-mono text-[11px] mt-0.5">
                        {userSummary.last_message_at
                          ? new Date(userSummary.last_message_at).toLocaleDateString()
                          : "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#726D65] text-[11px]">Last Mood</div>
                      <div className="text-[#5BB5AC] font-semibold capitalize mt-0.5">
                        {userSummary.last_mood?.mood || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#726D65] text-[11px]">Last Journal</div>
                      <div className="text-[#F2EFE9] font-mono text-[11px] mt-0.5">
                        {userSummary.last_journal_at
                          ? new Date(userSummary.last_journal_at).toLocaleDateString()
                          : "—"}
                      </div>
                    </div>
                  </div>
                  {Object.keys(userSummary.mood_breakdown).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {Object.entries(userSummary.mood_breakdown).map(([m, c]) => (
                        <span
                          key={m}
                          className="px-2 py-0.5 rounded-full bg-[#151714] border border-[#2A2B26] text-[11px] capitalize"
                        >
                          {m}: <span className="font-mono font-bold">{c}</span>
                        </span>
                      ))}
                    </div>
                  )}
                  {userSummary.storage && (
                    <div className="pt-2 mt-1 border-t border-[#1E201C] flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#C8C4BB] mb-1">
                        <span
                          className={`px-2 py-0.5 rounded-full border ${
                            userSummary.has_safety_plan
                              ? "border-[#237A57]/50 bg-[#14231C] text-[#7AD1A5]"
                              : "border-[#252822] bg-[#10110F] text-[#918D84]"
                          }`}
                        >
                          Safety Plan: {userSummary.has_safety_plan ? "Saved" : "None"}
                        </span>
                        <span className="px-2 py-0.5 rounded-full border border-[#252822] bg-[#10110F] text-[#C8C4BB] font-mono">
                          Pinned Memories: {userSummary.pinned_memories ?? 0}
                        </span>
                      </div>
                      {userSummary.top_mood_tags &&
                        Object.keys(userSummary.top_mood_tags).length > 0 && (
                          <div className="flex flex-wrap gap-1.5 text-[11px] mb-1">
                            {Object.entries(userSummary.top_mood_tags).map(([tag, cnt]) => (
                              <span
                                key={tag}
                                className="px-2 py-0.5 rounded-md bg-[#1A2E2B] border border-[#5BB5AC]/30 text-[#5BB5AC]"
                              >
                                #{tag} · {cnt}
                              </span>
                            ))}
                          </div>
                        )}
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] uppercase tracking-wider text-[#918D84]">
                          DB Storage Quota
                        </span>
                        <span
                          className={`text-[11px] font-mono font-semibold ${
                            userSummary.storage.limit_reached
                              ? "text-[#E06C60]"
                              : userSummary.storage.warning
                                ? "text-[#D97A54]"
                                : "text-[#5BB5AC]"
                          }`}
                        >
                          {formatBytes(userSummary.storage.used_bytes)} /{" "}
                          {formatBytes(userSummary.storage.limit_bytes)} (
                          {userSummary.storage.percent_used}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#242722] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            userSummary.storage.limit_reached
                              ? "bg-[#E06C60]"
                              : userSummary.storage.warning
                                ? "bg-[#D97A54]"
                                : "bg-[#5BB5AC]"
                          }`}
                          style={{
                            width: `${Math.max(2, Math.min(100, userSummary.storage.percent_used))}%`,
                          }}
                        />
                      </div>
                      <div className="flex flex-wrap gap-2 text-[11px] font-mono text-[#918D84]">
                        <span>Msgs {formatBytes(userSummary.storage.breakdown.messages)}</span>
                        <span>· Journal {formatBytes(userSummary.storage.breakdown.journal)}</span>
                        <span>· Memory {formatBytes(userSummary.storage.breakdown.memories)}</span>
                        <span>· Moods {formatBytes(userSummary.storage.breakdown.moods)}</span>
                        <span>· Profile {formatBytes(userSummary.storage.breakdown.profile)}</span>
                      </div>
                    </div>
                  )}
                  <div className="pt-2 mt-1 border-t border-[#1E201C] flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] uppercase tracking-wider text-[#918D84]">
                        AI Personalization Profile
                      </span>
                      {userSummary.profile?.onboarding_completed && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await adminFetch(
                                baseUrl,
                                adminKey,
                                `/admin/users/${encodeURIComponent(selectedUser.id)}/reset-onboarding`,
                                { method: "POST" },
                              );
                              setBanner({ type: "ok", text: "User onboarding reset." });
                              await openManageUser(selectedUser);
                              await refreshAll(true);
                            } catch (err) {
                              setBanner({
                                type: "error",
                                text: err instanceof Error ? err.message : "Reset failed",
                              });
                            }
                          }}
                          className="text-[11px] text-[#D97A54] hover:underline cursor-pointer"
                        >
                          Reset Setup
                        </button>
                      )}
                    </div>
                    {userSummary.profile ? (
                      <div className="flex flex-col gap-1.5">
                        <div className="flex flex-wrap gap-2 text-[11px] text-[#C8C4BB]">
                          <span>
                            Calls user:{" "}
                            <strong className="text-[#F2EFE9]">
                              {userSummary.profile.preferred_name || "Default"}
                            </strong>
                            {userSummary.profile.pronouns ? ` (${userSummary.profile.pronouns})` : ""}
                          </span>
                          <span>·</span>
                          <span className="capitalize">
                            Tone: <strong className="text-[#5BB5AC]">{userSummary.profile.support_style}</strong>
                          </span>
                          <span>·</span>
                          <span>
                            Boundaries: {userSummary.profile.has_triggers ? "Set" : "None"}
                          </span>
                        </div>
                        {userSummary.profile.focus_areas.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {userSummary.profile.focus_areas.map((f) => (
                              <span
                                key={f}
                                className="px-2 py-0.5 rounded-full bg-[#1A2E2B] text-[#5BB5AC] text-[10px] font-medium"
                              >
                                {f}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-[#726D65]">Setup not completed yet.</div>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-[#726D65]">
                  Deploy backend v2.3.0 to view detailed user activity summaries.
                </div>
              )}
            </div>

            {/* Edit Profile */}
            <form onSubmit={handleUpdateUser} className="flex flex-col gap-2">
              <label className="text-xs text-[#918D84]">Update Profile</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  value={editUserName}
                  onChange={(e) => setEditUserName(e.target.value)}
                  placeholder="Display name"
                  className="bg-[#0C0D0B] border border-[#2A2B26] rounded-lg px-3 py-2 text-xs text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
                />
                <input
                  type="email"
                  required
                  value={editUserEmail}
                  onChange={(e) => setEditUserEmail(e.target.value)}
                  placeholder="Email"
                  className="bg-[#0C0D0B] border border-[#2A2B26] rounded-lg px-3 py-2 text-xs text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
                />
              </div>
              <button
                type="submit"
                className="self-start px-3.5 py-1.5 rounded-lg border border-[#2A4B46] text-[#5BB5AC] hover:bg-[#1A2E2B] text-xs font-semibold cursor-pointer"
              >
                Save Profile
              </button>
            </form>

            <form onSubmit={handleResetPassword} className="flex flex-col gap-2 pt-2 border-t border-[#242722]">
              <label className="text-xs text-[#918D84] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                Set temporary password (min 6 chars)
              </label>
              <div className="flex gap-2">
                <input
                  type="password"
                  minLength={6}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password"
                  className="flex-1 bg-[#0C0D0B] border border-[#2A2B26] rounded-lg px-3 py-2 text-xs text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-lg bg-[#5BB5AC] text-[#0C0D0B] text-xs font-semibold cursor-pointer"
                >
                  Reset
                </button>
              </div>
            </form>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#242722]">
              <button
                onClick={handleWipeUserData}
                className="px-3 py-2 rounded-lg border border-[#2A2B26] text-xs font-semibold text-[#F2EFE9] hover:bg-[#232520] cursor-pointer"
              >
                Wipe Data Only
              </button>
              <button
                onClick={handleDeleteUser}
                className="px-3 py-2 rounded-lg border border-[#5A2D29] text-xs font-semibold text-[#E06C60] hover:bg-[#241717] cursor-pointer"
              >
                Delete Account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusCard({
  icon,
  label,
  value,
  sub,
  ok,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  ok: boolean;
}) {
  return (
    <div className="bg-[#151714] border border-[#242722] rounded-2xl p-4 flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] uppercase tracking-wider text-[#918D84] flex items-center gap-1.5">
          {icon}
          {label}
        </span>
        <span className={`w-2 h-2 rounded-full ${ok ? "bg-[#4CAE82]" : "bg-[#E06C60]"}`} />
      </div>
      <div className="text-base font-bold truncate">{value}</div>
      <div className="text-xs text-[#918D84] truncate">{sub}</div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  delta,
}: {
  label: string;
  value: number | string;
  delta?: string;
}) {
  return (
    <div className="bg-[#151714] border border-[#242722] rounded-2xl p-4 flex flex-col gap-1">
      <span className="text-[11px] uppercase tracking-wider text-[#918D84]">{label}</span>
      <span className="tabular text-2xl font-bold">{value}</span>
      {delta && <span className="tabular text-[11px] text-[#5BB5AC]">{delta}</span>}
    </div>
  );
}

function LevelDot({ level }: { level: "info" | "warn" | "error" }) {
  const cls =
    level === "error"
      ? "bg-[#E06C60]"
      : level === "warn"
        ? "bg-[#D99B54]"
        : "bg-[#4CAE82]";
  return <span className={`w-2 h-2 rounded-full shrink-0 ${cls}`} />;
}
