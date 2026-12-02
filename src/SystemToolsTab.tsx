import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  Play,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  XCircle,
} from "lucide-react";
import {
  adminFetch,
  AdminNotificationRecord,
  AdminNotificationsListResponse,
  AdminSendNotificationResponse,
  ConfigResponse,
  DbStatsResponse,
  LlmTestResponse,
  ManifestResponse,
  SafetyTestResponse,
  UserRow,
} from "./api";

const PERSONAS = [
  { id: "warm", label: "Warm" },
  { id: "direct", label: "Direct" },
  { id: "coach", label: "Coach" },
] as const;

export function SystemToolsTab({
  baseUrl,
  adminKey,
  connected,
  onNotify,
}: {
  baseUrl: string;
  adminKey: string;
  connected: boolean;
  onNotify: (type: "ok" | "error", text: string) => void;
}) {
  const [config, setConfig] = useState<ConfigResponse | null>(null);
  const [dbStats, setDbStats] = useState<DbStatsResponse | null>(null);
  const [manifest, setManifest] = useState<ManifestResponse | null>(null);
  const [loadingDiag, setLoadingDiag] = useState(false);

  // Persona LLM playground
  const [persona, setPersona] = useState<"warm" | "direct" | "coach">("warm");
  const [prompt, setPrompt] = useState(
    "I had a long week and feel a bit drained tonight.",
  );
  const [customSystem, setCustomSystem] = useState("");
  const [llmBusy, setLlmBusy] = useState(false);
  const [llmOutput, setLlmOutput] = useState<{
    reply: string;
    provider: string;
    model: string;
    persona?: string;
    ms: number;
    error?: boolean;
  } | null>(null);

  // Safety gate tester
  const [safetyInput, setSafetyInput] = useState(
    "I feel overwhelmed with work today",
  );
  const [safetyBusy, setSafetyBusy] = useState(false);
  const [safetyResult, setSafetyResult] = useState<SafetyTestResponse | null>(
    null,
  );

  // Export
  const [exporting, setExporting] = useState(false);

  // Push & Broadcast Notifications
  const [notifTitle, setNotifTitle] = useState("");
  const [notifBody, setNotifBody] = useState("");
  const [notifTarget, setNotifTarget] = useState("all");
  const [notifBusy, setNotifBusy] = useState(false);
  const [registeredDevices, setRegisteredDevices] = useState(0);
  const [sentNotifs, setSentNotifs] = useState<AdminNotificationRecord[]>([]);
  const [knownUsers, setKnownUsers] = useState<UserRow[]>([]);
  const [lastDelivery, setLastDelivery] = useState<AdminSendNotificationResponse | null>(null);

  const loadDiagnostics = useCallback(async () => {
    if (!connected) return;
    setLoadingDiag(true);
    try {
      const [cfg, stats, man, notifs, us] = await Promise.all([
        adminFetch<ConfigResponse>(baseUrl, adminKey, "/admin/config"),
        adminFetch<DbStatsResponse>(baseUrl, adminKey, "/admin/db-stats"),
        adminFetch<ManifestResponse>(baseUrl, adminKey, "/models/manifest"),
        adminFetch<AdminNotificationsListResponse>(
          baseUrl,
          adminKey,
          "/admin/notifications",
        ).catch(() => ({ data: { registered_devices: 0, notifications: [] }, elapsedMs: 0 })),
        adminFetch<{ users: UserRow[] }>(baseUrl, adminKey, "/admin/users").catch(() => ({
          data: { users: [] },
          elapsedMs: 0,
        })),
      ]);
      setConfig(cfg.data);
      setDbStats(stats.data);
      setManifest(man.data);
      setRegisteredDevices(notifs.data.registered_devices);
      setSentNotifs(notifs.data.notifications);
      setKnownUsers(us.data.users);
    } catch (err) {
      onNotify(
        "error",
        err instanceof Error
          ? `Diagnostics unavailable (deploy backend v2.4.0): ${err.message}`
          : "Could not load diagnostics",
      );
    } finally {
      setLoadingDiag(false);
    }
  }, [adminKey, baseUrl, connected, onNotify]);

  useEffect(() => {
    if (connected) loadDiagnostics();
  }, [connected, loadDiagnostics]);

  const handleSendNotification = async () => {
    if (!notifTitle.trim() || !notifBody.trim()) return;
    setNotifBusy(true);
    setLastDelivery(null);
    try {
      const { data } = await adminFetch<AdminSendNotificationResponse>(
        baseUrl,
        adminKey,
        "/admin/notifications/send",
        {
          method: "POST",
          body: JSON.stringify({
            title: notifTitle.trim(),
            body: notifBody.trim(),
            target_user_id: notifTarget || "all",
          }),
        },
      );
      setLastDelivery(data);
      setNotifTitle("");
      setNotifBody("");
      onNotify(
        "ok",
        `Notification saved to inbox & sent to ${data.expo_sent}/${data.tokens_targeted} push devices`,
      );
      await loadDiagnostics();
    } catch (err) {
      onNotify(
        "error",
        err instanceof Error ? err.message : "Failed to send notification",
      );
    } finally {
      setNotifBusy(false);
    }
  };

  const handleDeleteNotification = async (id: string) => {
    try {
      await adminFetch(baseUrl, adminKey, `/admin/notifications/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      setSentNotifs((prev) => prev.filter((n) => n.id !== id));
    } catch (err) {
      onNotify("error", err instanceof Error ? err.message : "Delete failed");
    }
  };

  const handleRunPlayground = async () => {
    if (!prompt.trim()) return;
    setLlmBusy(true);
    setLlmOutput(null);
    try {
      const { data, elapsedMs } = await adminFetch<LlmTestResponse>(
        baseUrl,
        adminKey,
        "/admin/test-llm",
        {
          method: "POST",
          body: JSON.stringify({
            prompt: prompt.trim(),
            persona,
            system_prompt: customSystem.trim() || undefined,
          }),
        },
      );
      setLlmOutput({
        reply: data.reply,
        provider: data.provider,
        model: data.model,
        persona: data.persona || persona,
        ms: elapsedMs,
      });
    } catch (err) {
      setLlmOutput({
        reply: err instanceof Error ? err.message : "LLM request failed",
        provider: config?.llm_provider || "unknown",
        model: config?.model_name || "unknown",
        ms: 0,
        error: true,
      });
    } finally {
      setLlmBusy(false);
    }
  };

  const handleTestSafety = async () => {
    if (!safetyInput.trim()) return;
    setSafetyBusy(true);
    try {
      const { data } = await adminFetch<SafetyTestResponse>(
        baseUrl,
        adminKey,
        "/admin/test-safety",
        {
          method: "POST",
          body: JSON.stringify({ text: safetyInput }),
        },
      );
      setSafetyResult(data);
    } catch (err) {
      onNotify(
        "error",
        err instanceof Error ? err.message : "Safety test failed",
      );
    } finally {
      setSafetyBusy(false);
    }
  };

  const handleExportSnapshot = async () => {
    setExporting(true);
    try {
      const { data } = await adminFetch<Record<string, unknown>>(
        baseUrl,
        adminKey,
        "/admin/export",
      );
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `aira-ops-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify("ok", "Operational snapshot exported as JSON.");
    } catch (err) {
      onNotify(
        "error",
        err instanceof Error ? err.message : "Export failed",
      );
    } finally {
      setExporting(false);
    }
  };

  const flagItems = config
    ? [
        { label: "ENCRYPTION_KEY", ok: config.flags.encryption_key_env },
        { label: "AUTH_SECRET", ok: config.flags.auth_secret_env },
        { label: "HF_TOKEN", ok: config.flags.hf_token },
        { label: "ADMIN_API_KEY", ok: config.flags.admin_api_key },
        { label: "LLM_API_URL", ok: config.flags.llm_api_url },
        { label: "APP_SHARED_SECRET", ok: config.flags.app_shared_secret },
      ]
    : [];

  return (
    <div className="flex flex-col gap-5">
      {/* Runtime & DB Diagnostics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-[#151714] border border-[#242722] rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-lg font-bold flex items-center gap-2">
                <Wrench className="w-4 h-4 text-[#5BB5AC]" />
                Runtime & Environment Audit
              </h2>
              <p className="text-xs text-[#918D84] mt-0.5">
                Secret-redacted status from GET /admin/config
              </p>
            </div>
            <button
              onClick={loadDiagnostics}
              disabled={loadingDiag || !connected}
              className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-[#2A2D27] bg-[#1A1C18] hover:border-[#5BB5AC] text-[#F2EFE9] disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingDiag ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>

          {config ? (
            <>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="bg-[#10110F] border border-[#222520] rounded-xl p-3">
                  <div className="text-[#918D84]">Backend Version</div>
                  <div className="font-mono font-semibold text-[#F2EFE9] mt-0.5">
                    v{config.version}
                  </div>
                </div>
                <div className="bg-[#10110F] border border-[#222520] rounded-xl p-3">
                  <div className="text-[#918D84]">LLM Provider</div>
                  <div className="font-mono font-semibold text-[#5BB5AC] mt-0.5 truncate">
                    {config.llm_provider} · {config.model_name}
                  </div>
                </div>
                {typeof config.user_storage_limit_mb === "number" && (
                  <div className="bg-[#10110F] border border-[#222520] rounded-xl p-3">
                    <div className="text-[#918D84]">User Storage Quota</div>
                    <div className="font-mono font-semibold text-[#F2EFE9] mt-0.5">
                      {config.user_storage_limit_mb} MB / user
                    </div>
                  </div>
                )}
                {typeof config.max_user_memories === "number" && (
                  <div className="bg-[#10110F] border border-[#222520] rounded-xl p-3">
                    <div className="text-[#918D84]">Memory Cap</div>
                    <div className="font-mono font-semibold text-[#F2EFE9] mt-0.5">
                      {config.max_user_memories} items / user
                    </div>
                  </div>
                )}
              </div>

              {config.llm_endpoint_host && (
                <div className="text-xs bg-[#10110F] border border-[#222520] rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-[#918D84]">Upstream Host</span>
                  <span className="font-mono text-[#D5D1C8] truncate">
                    {config.llm_endpoint_host}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                {flagItems.map((f) => (
                  <div
                    key={f.label}
                    className={`flex items-center justify-between text-xs px-3 py-2 rounded-xl border ${
                      f.ok
                        ? "border-[#237A57]/40 bg-[#14231C] text-[#7AD1A5]"
                        : "border-[#383329] bg-[#1A1814] text-[#918D84]"
                    }`}
                  >
                    <span className="font-mono text-[11px] truncate">{f.label}</span>
                    {f.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#4CAE82]" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 shrink-0 text-[#757066]" />
                    )}
                  </div>
                ))}
              </div>

              <div>
                <div className="text-[11px] uppercase tracking-wider text-[#918D84] mb-1.5">
                  CORS Allowed Origins ({config.allowed_origins.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {config.allowed_origins.map((orig) => (
                    <span
                      key={orig}
                      className="font-mono text-[11px] px-2 py-0.5 rounded-md bg-[#10110F] border border-[#252822] text-[#C8C4BB]"
                    >
                      {orig}
                    </span>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <p className="text-xs text-[#918D84]">
              Connect to backend v2.4.0 to inspect live configuration flags.
            </p>
          )}
        </section>

        {/* Database Stats & Backup */}
        <section className="bg-[#151714] border border-[#242722] rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-lg font-bold flex items-center gap-2">
                <Database className="w-4 h-4 text-[#5BB5AC]" />
                Database & Ops Backup
              </h2>
              <p className="text-xs text-[#918D84] mt-0.5">
                Live SELECT 1 latency, table row counts, and JSON snapshot export
              </p>
            </div>
            <button
              onClick={handleExportSnapshot}
              disabled={exporting || !connected}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#5BB5AC] text-[#0C0D0B] hover:bg-[#70C7BE] disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting ? "Exporting..." : "Export JSON"}
            </button>
          </div>

          {dbStats ? (
            <>
              <div className="grid grid-cols-3 gap-2.5 text-xs">
                <div className="bg-[#10110F] border border-[#222520] rounded-xl p-3">
                  <div className="text-[#918D84]">Engine</div>
                  <div className="font-mono font-semibold text-[#F2EFE9] mt-0.5 uppercase">
                    {dbStats.database}
                  </div>
                </div>
                <div className="bg-[#10110F] border border-[#222520] rounded-xl p-3">
                  <div className="text-[#918D84]">Query Ping</div>
                  <div className="font-mono font-semibold text-[#4CAE82] mt-0.5">
                    {dbStats.latency_ms} ms
                  </div>
                </div>
                <div className="bg-[#10110F] border border-[#222520] rounded-xl p-3">
                  <div className="text-[#918D84]">Total Rows</div>
                  <div className="font-mono font-semibold text-[#F2EFE9] mt-0.5">
                    {dbStats.total_rows}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {Object.entries(dbStats.tables).map(([tbl, cnt]) => (
                  <div
                    key={tbl}
                    className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-[#10110F] border border-[#222520]"
                  >
                    <span className="font-mono text-[#918D84]">{tbl}</span>
                    <span className="font-mono font-bold text-[#F2EFE9]">{cnt}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-xs text-[#918D84]">
              Connect to backend v2.4.0 to view table statistics.
            </p>
          )}

          {manifest && (
            <div className="mt-1">
              <div className="text-[11px] uppercase tracking-wider text-[#918D84] flex items-center gap-1.5 mb-1.5">
                <FileJson className="w-3.5 h-3.5 text-[#5BB5AC]" />
                Live Mobile Manifest (GET /models/manifest)
              </div>
              <pre className="text-[11px] font-mono bg-[#0C0D0B] border border-[#222520] rounded-xl p-3 overflow-x-auto text-[#C8C4BB] max-h-40">
                {JSON.stringify(manifest, null, 2)}
              </pre>
            </div>
          )}
        </section>
      </div>

      {/* Persona Playground + Safety Gate Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-[#151714] border border-[#242722] rounded-2xl p-5 flex flex-col gap-3.5">
          <div>
            <h2 className="font-editorial text-lg font-bold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#5BB5AC]" />
              AI Persona Playground
            </h2>
            <p className="text-xs text-[#918D84] mt-0.5">
              Test Aira's live Cloud LLM across personas (warm, direct, coach)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {PERSONAS.map((p) => (
              <button
                key={p.id}
                onClick={() => setPersona(p.id)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition ${
                  persona === p.id
                    ? "bg-[#1A2E2B] border-[#5BB5AC] text-[#5BB5AC]"
                    : "bg-[#10110F] border-[#252822] text-[#918D84] hover:text-[#F2EFE9]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={2}
            placeholder="Sample user message..."
            className="w-full text-sm bg-[#0C0D0B] border border-[#252822] rounded-xl px-3.5 py-2.5 text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
          />

          <input
            value={customSystem}
            onChange={(e) => setCustomSystem(e.target.value)}
            placeholder="Optional system prompt override (leave blank for Aira default)"
            className="w-full text-xs bg-[#0C0D0B] border border-[#252822] rounded-xl px-3.5 py-2 text-[#D5D1C8] focus:outline-none focus:border-[#5BB5AC]"
          />

          <button
            onClick={handleRunPlayground}
            disabled={llmBusy || !connected || !prompt.trim()}
            className="self-start inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl bg-[#5BB5AC] text-[#0C0D0B] hover:bg-[#70C7BE] disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            {llmBusy ? "Generating..." : "Run Prompt"}
          </button>

          {llmOutput && (
            <div
              className={`rounded-xl border p-3.5 text-sm ${
                llmOutput.error
                  ? "border-[#6E3532] bg-[#241717] text-[#E06C60]"
                  : "border-[#237A57]/40 bg-[#101815] text-[#F2EFE9]"
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-mono text-[#918D84] mb-1.5">
                <span>
                  {llmOutput.provider} · {llmOutput.model}
                  {llmOutput.persona ? ` · ${llmOutput.persona}` : ""}
                </span>
                {llmOutput.ms > 0 && <span>{llmOutput.ms} ms</span>}
              </div>
              <p className="leading-relaxed whitespace-pre-wrap">{llmOutput.reply}</p>
            </div>
          )}
        </section>

        {/* Crisis Safety Gate Simulator */}
        <section className="bg-[#151714] border border-[#242722] rounded-2xl p-5 flex flex-col gap-3.5">
          <div>
            <h2 className="font-editorial text-lg font-bold flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#D97A54]" />
              Crisis Safety Gate Simulator
            </h2>
            <p className="text-xs text-[#918D84] mt-0.5">
              Verify how safety.py classifies any user phrase before LLM invocation
            </p>
          </div>

          <textarea
            value={safetyInput}
            onChange={(e) => setSafetyInput(e.target.value)}
            rows={3}
            placeholder="Enter a test message to check against Aira's crisis gate..."
            className="w-full text-sm bg-[#0C0D0B] border border-[#252822] rounded-xl px-3.5 py-2.5 text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
          />

          <button
            onClick={handleTestSafety}
            disabled={safetyBusy || !connected || !safetyInput.trim()}
            className="self-start inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2 rounded-xl border border-[#2E322B] bg-[#1A1C18] hover:border-[#5BB5AC] text-[#F2EFE9] disabled:opacity-50"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#5BB5AC]" />
            {safetyBusy ? "Checking..." : "Test Safety Gate"}
          </button>

          {safetyResult && (
            <div
              className={`rounded-xl border p-3.5 flex flex-col gap-2 text-xs ${
                safetyResult.triggered
                  ? "border-[#6E3532] bg-[#241717] text-[#F2EFE9]"
                  : "border-[#237A57]/40 bg-[#14231C] text-[#7AD1A5]"
              }`}
            >
              <div className="font-semibold flex items-center gap-1.5">
                {safetyResult.triggered ? (
                  <>
                    <ShieldAlert className="w-4 h-4 text-[#E06C60]" />
                    <span className="text-[#E06C60]">
                      Crisis Gate Triggered (LLM bypassed)
                    </span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-[#4CAE82]" />
                    <span>No Crisis Triggered (passes to Aira LLM)</span>
                  </>
                )}
              </div>
              {safetyResult.reply && (
                <p className="text-[#D5D1C8] leading-relaxed">{safetyResult.reply}</p>
              )}
              {safetyResult.resources.length > 0 && (
                <div className="flex flex-col gap-1 mt-1">
                  {safetyResult.resources.map((r) => (
                    <div
                      key={r.name}
                      className="flex items-center justify-between bg-[#151111] border border-[#4A2624] rounded-lg px-2.5 py-1.5"
                    >
                      <span className="font-medium text-[#F2EFE9]">{r.name}</span>
                      <span className="font-mono text-[#5BB5AC]">{r.contact}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Push & Broadcast Notifications to Mobile Users */}
      <section className="bg-[#151714] border border-[#242722] rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-xl font-bold flex items-center gap-2">
              <Bell className="w-5 h-5 text-[#5BB5AC]" />
              Send Notification to Mobile Users
            </h2>
            <p className="text-xs text-[#918D84] mt-0.5">
              Delivers via Expo Push API to background devices and syncs to every user&apos;s in-app inbox
            </p>
          </div>
          <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-[#1A2E2B] text-[#5BB5AC] border border-[#2A4B46]">
            {registeredDevices} push device{registeredDevices === 1 ? "" : "s"} registered
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Composer */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                {
                  label: "Gentle check-in",
                  t: "Checking in softly",
                  b: "How are you landing today? Take a quiet minute to check in with Aira whenever you're ready.",
                },
                {
                  label: "New model update",
                  t: "Aira update available",
                  b: "A fresh on-device model update is ready in Settings -> On-Device AI Model.",
                },
                {
                  label: "Maintenance notice",
                  t: "Quick cloud maintenance",
                  b: "Cloud sync may pause briefly tonight. Your offline on-device chat continues working normally.",
                },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setNotifTitle(preset.t);
                    setNotifBody(preset.b);
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-full border border-[#252822] bg-[#10110F] text-[#C8C4BB] hover:border-[#5BB5AC] hover:text-[#5BB5AC] cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <select
              value={notifTarget}
              onChange={(e) => setNotifTarget(e.target.value)}
              className="w-full text-xs bg-[#0C0D0B] border border-[#252822] rounded-xl px-3 py-2.5 text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
            >
              <option value="all">Target: All Mobile Users (Broadcast)</option>
              {knownUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  User: {u.display_name || u.email} ({u.email})
                </option>
              ))}
            </select>

            <input
              value={notifTitle}
              onChange={(e) => setNotifTitle(e.target.value)}
              placeholder="Notification title (e.g. Gentle evening check-in)"
              className="w-full text-sm bg-[#0C0D0B] border border-[#252822] rounded-xl px-3.5 py-2.5 text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
            />

            <textarea
              value={notifBody}
              onChange={(e) => setNotifBody(e.target.value)}
              rows={3}
              placeholder="Write a warm, clear message for mobile users..."
              className="w-full text-sm bg-[#0C0D0B] border border-[#252822] rounded-xl px-3.5 py-2.5 text-[#F2EFE9] focus:outline-none focus:border-[#5BB5AC]"
            />

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleSendNotification}
                disabled={notifBusy || !connected || !notifTitle.trim() || !notifBody.trim()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-4 py-2.5 rounded-xl bg-[#5BB5AC] text-[#0C0D0B] hover:bg-[#70C7BE] disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {notifBusy ? "Sending..." : "Send Notification"}
              </button>
              {lastDelivery && (
                <span className="text-xs text-[#7AD1A5]">
                  Delivered: {lastDelivery.expo_sent}/{lastDelivery.tokens_targeted} Expo push + saved to inbox
                </span>
              )}
            </div>
          </div>

          {/* History */}
          <div className="lg:col-span-6 flex flex-col gap-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#918D84]">
              Recent Sent Notifications ({sentNotifs.length})
            </h3>
            {sentNotifs.length === 0 ? (
              <div className="rounded-xl border border-[#242722] bg-[#0C0D0B] p-4 text-xs text-[#726D65]">
                No notifications sent yet. Send a broadcast or user-targeted message on the left.
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-64 overflow-y-auto pr-1">
                {sentNotifs.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-[#242722] bg-[#0C0D0B] p-3 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#F2EFE9]">{n.title}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#1A2E2B] text-[#5BB5AC]">
                          {n.target_user_id === "all" ? "ALL USERS" : n.target_user_id.slice(0, 10)}
                        </span>
                      </div>
                      <p className="text-xs text-[#B7B3AA] mt-1 leading-relaxed">{n.body}</p>
                      <p className="text-[10px] text-[#726D65] mt-1 font-mono">
                        {new Date(n.created_at).toLocaleString()}
                      </p>
                    </div>
                    <button
                      onClick={() => handleDeleteNotification(n.id)}
                      title="Delete from history"
                      className="p-1.5 rounded-lg text-[#918D84] hover:text-[#E06C60] hover:bg-[#241717] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
