"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import {
  ArrowLeft,
  Check,
  CircleAlert,
  KeyRound,
  Loader2,
  Plug,
} from "lucide-react";

import type {
  AiSettingsPatch,
  AiSettingsSource,
  AiSettingsView,
} from "@openbuddy/core/client";
import { Badge } from "@openbuddy/ui/components/badge";
import { Button } from "@openbuddy/ui/components/button";
import { Input } from "@openbuddy/ui/components/input";

import type { AiConnectionTest } from "@/lib/ai/connection-test";
import {
  saveAiSettings,
  SettingsApiError,
  testAiConnection,
} from "@/lib/settings-api.client";

const SOURCE_LABEL: Record<AiSettingsSource, string> = {
  config: "配置文件",
  env: "环境变量",
  default: "默认值",
};

function SourceBadge({
  source,
  envKey,
}: {
  source: AiSettingsSource;
  envKey?: string;
}) {
  return (
    <Badge
      size="sm"
      className="h-5 font-normal"
      title={envKey ? `环境变量 ${envKey}` : undefined}
    >
      {SOURCE_LABEL[source]}
    </Badge>
  );
}

/** A settings row: what the thing is on the left, the control for it on the right. */
function FieldRow({
  label,
  hint,
  source,
  envKey,
  children,
}: {
  label: string;
  hint: string;
  source: AiSettingsSource;
  envKey: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-x-6 gap-y-1.5 border-b border-border px-4 py-3 last:border-b-0 sm:grid-cols-[9rem_minmax(0,1fr)]">
      <div className="pt-1.5">
        <div className="text-[13px] leading-5 font-medium text-foreground">
          {label}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <SourceBadge source={source} envKey={envKey} />
        </div>
      </div>
      <div className="min-w-0 space-y-1.5">
        {children}
        <p className="text-xs leading-relaxed text-muted-foreground">
          {hint}
          {source === "env" ? (
            <>
              {" "}
              来自环境变量 <span className="font-mono text-secondary-foreground">{envKey}</span>
            </>
          ) : null}
        </p>
      </div>
    </div>
  );
}

const NOTE =
  "rounded-md px-3 py-2 text-[13px] leading-relaxed";

export function AiSettingsForm({
  initial,
  nextPath,
}: {
  initial: AiSettingsView;
  /** 首次引导进入时,保存并连通后自动回到配置室。 */
  nextPath?: string;
}) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [model, setModel] = useState(initial.model);
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState(initial.baseUrl ?? "");
  const [busy, setBusy] = useState<"save" | "test" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [test, setTest] = useState<AiConnectionTest | null>(null);

  const fail = (cause: unknown) => {
    setError(
      cause instanceof SettingsApiError
        ? cause.message
        : cause instanceof Error
          ? cause.message
          : String(cause),
    );
  };

  const runTest = useCallback(async (): Promise<AiConnectionTest | null> => {
    setBusy("test");
    setError(null);
    try {
      const result = await testAiConnection();
      setTest(result);
      return result;
    } catch (cause) {
      fail(cause);
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const save = useCallback(
    async (patch: AiSettingsPatch) => {
      const next = await saveAiSettings(patch);
      setView(next);
      setModel(next.model);
      setBaseUrl(next.baseUrl ?? "");
      setApiKey("");
      return next;
    },
    [],
  );

  const buildPatch = (): AiSettingsPatch | null => {
    const trimmedModel = model.trim();
    if (trimmedModel.length === 0) {
      setError("模型名不能为空");
      return null;
    }
    const patch: AiSettingsPatch = { model: trimmedModel };
    if (apiKey.trim().length > 0) patch.apiKey = apiKey.trim();
    // 输入框里的 Base URL 与当前值不同才提交(清空 = 删除该字段)。
    const trimmedBaseUrl = baseUrl.trim();
    if (trimmedBaseUrl !== (view.baseUrl ?? "")) {
      patch.baseUrl = trimmedBaseUrl.length > 0 ? trimmedBaseUrl : null;
    }
    return patch;
  };

  /** 保存 → 立即自检一次:填错 Key 不该等到下次生成才发现。 */
  const onSaveAndTest = async () => {
    const patch = buildPatch();
    if (!patch) return;
    setBusy("save");
    setError(null);
    setSaved(null);
    setTest(null);
    try {
      const next = await save(patch);
      setBusy(null);
      if (!next.configured) {
        setTest({
          ok: false,
          model: next.model,
          kind: "not-configured",
          message: "还没有可用的 API Key",
          hint: "填写 API Key 后再保存",
        });
        return;
      }
      const result = await runTest();
      if (result?.ok) {
        setSaved("已保存并连通");
        if (nextPath) router.push(nextPath);
      } else {
        setSaved("配置已保存,但连通性测试未通过");
      }
    } catch (cause) {
      fail(cause);
    } finally {
      setBusy(null);
    }
  };

  const onSaveOnly = async () => {
    const patch = buildPatch();
    if (!patch) return;
    setBusy("save");
    setError(null);
    setSaved(null);
    setTest(null);
    try {
      await save(patch);
      setSaved("已保存,下一次生成即生效");
    } catch (cause) {
      fail(cause);
    } finally {
      setBusy(null);
    }
  };

  const onClearKey = async () => {
    setBusy("save");
    setError(null);
    setSaved(null);
    setTest(null);
    try {
      const next = await saveAiSettings({ apiKey: null });
      setView(next);
      setSaved("已清除 Key");
    } catch (cause) {
      fail(cause);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="flex h-11 shrink-0 items-center gap-3 border-b border-border px-4">
          <Plug className="size-4 text-muted-foreground" strokeWidth={1.6} />
          <h2 className="text-sm font-semibold text-foreground">模型与凭据</h2>
          <span className="text-xs text-muted-foreground">
            保存后立刻生效,不需要重启
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/60 px-4 py-2 text-xs">
          <span className="text-muted-foreground">当前</span>
          <span
            data-tone={view.configured ? "success" : "warning"}
            className="flex items-center gap-1.5 font-medium text-secondary-foreground"
          >
            <span
              className="size-1.5 rounded-full"
              style={{ background: "var(--tone)" }}
            />
            {view.configured ? "已配置" : "还没有 Key"}
          </span>
          <span className="font-mono text-secondary-foreground">{view.model}</span>
        </div>

        <FieldRow
          label="模型"
          source={view.sources.model}
          envKey="OPENBUDDY_MODEL"
          hint="默认 claude-opus-5。换模型只改这里,不用改代码。"
        >
          <Input
            value={model}
            onChange={(event) => setModel(event.target.value)}
            placeholder="claude-opus-5"
            disabled={busy !== null}
            className="max-w-sm font-mono text-[13px]"
          />
        </FieldRow>

        <FieldRow
          label="API Key"
          source={view.sources.apiKey}
          envKey="ANTHROPIC_API_KEY"
          hint={
            view.sources.apiKey === "env"
              ? "在这里保存会覆盖环境变量里的 Key。"
              : apiKey.length === 0 && view.apiKeyMasked
                ? `已保存的 Key:${view.apiKeyMasked},留空则保持不变。`
                : "只写入本地配置文件;页面上永远只显示末四位。"
          }
        >
          <Input
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            placeholder={view.apiKeyMasked ?? "sk-ant-..."}
            disabled={busy !== null}
            className="max-w-sm font-mono text-[13px]"
          />
        </FieldRow>

        <FieldRow
          label="Base URL"
          source={view.sources.baseUrl}
          envKey="ANTHROPIC_BASE_URL"
          hint="可选。走自建或第三方兼容网关时填写,留空用官方地址。"
        >
          <Input
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
            placeholder="https://api.anthropic.com"
            disabled={busy !== null}
            className="max-w-sm font-mono text-[13px]"
          />
        </FieldRow>

        <div className="space-y-2.5 border-t border-border bg-muted/30 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => void onSaveAndTest()}
              disabled={busy !== null}
            >
              {busy === "save" ? (
                <Loader2 className="animate-spin" />
              ) : null}
              {busy === "save" ? "保存中…" : "保存并测试"}
            </Button>
            <Button
              variant="outline"
              onClick={() => void onSaveOnly()}
              disabled={busy !== null}
            >
              仅保存
            </Button>
            <Button
              variant="outline"
              onClick={() => void runTest()}
              disabled={busy !== null || !view.configured}
              title={view.configured ? undefined : "先保存一份可用的配置"}
            >
              {busy === "test" ? <Loader2 className="animate-spin" /> : null}
              测试连接
            </Button>
            <Button
              variant="outline"
              onClick={() => void onClearKey()}
              disabled={
                busy !== null ||
                !view.apiKeyMasked ||
                view.sources.apiKey === "env"
              }
              title={
                view.sources.apiKey === "env"
                  ? "当前 Key 来自环境变量,清空配置文件不会生效"
                  : undefined
              }
            >
              <KeyRound />
              清除 Key
            </Button>
            {saved ? (
              <span className="flex items-center gap-1.5 text-xs text-secondary-foreground">
                <Check className="size-3.5 text-calm-ink" strokeWidth={2} />
                {saved}
              </span>
            ) : null}
          </div>

          {test ? (
            <div
              className={
                test.ok
                  ? `${NOTE} bg-[color-mix(in_oklch,var(--calm)_12%,transparent)] text-calm-ink`
                  : `${NOTE} bg-destructive/8 text-destructive`
              }
            >
              <div className="flex items-center gap-1.5 font-medium">
                {test.ok ? (
                  <Check className="size-3.5" strokeWidth={2} />
                ) : (
                  <CircleAlert className="size-3.5" strokeWidth={1.6} />
                )}
                {test.ok
                  ? `已连通 · ${test.model}${
                      test.latencyMs !== undefined
                        ? ` · ${(test.latencyMs / 1000).toFixed(1)}s`
                        : ""
                    }`
                  : test.message}
              </div>
              {test.ok ? null : (
                <p className="mt-0.5 opacity-90">{test.hint}</p>
              )}
            </div>
          ) : null}

          {error ? (
            <p className={`${NOTE} bg-destructive/8 text-destructive`}>
              {error}
            </p>
          ) : null}
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="flex h-11 shrink-0 items-center gap-3 border-b border-border px-4">
          <h2 className="text-sm font-semibold text-foreground">配置文件</h2>
          <span className="text-xs text-muted-foreground">
            配置文件 &gt; 环境变量 &gt; 默认值,逐字段生效
          </span>
        </div>
        <div className="space-y-2.5 px-4 py-3">
          <code className="block overflow-x-auto rounded-md bg-muted px-2.5 py-1.5 font-mono text-xs leading-5 text-secondary-foreground">
            {view.configPath}
          </code>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {view.exists
              ? "文件已存在,权限 600,仅当前用户可读。"
              : "文件还不存在,保存后自动创建。"}
            也可以用 <span className="font-mono text-secondary-foreground">OPENBUDDY_CONFIG</span>{" "}
            指定别的位置。
          </p>
          {view.issues.length > 0 ? (
            <ul className="space-y-1 rounded-md bg-destructive/8 px-3 py-2 text-xs text-destructive">
              {view.issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          ) : null}
          <details className="text-xs text-muted-foreground">
            <summary className="w-fit cursor-pointer select-none text-secondary-foreground transition-colors hover:text-foreground">
              也可以手写这份 JSON
            </summary>
            <pre className="mt-2 overflow-x-auto rounded-md bg-muted px-3 py-2 font-mono leading-relaxed text-secondary-foreground">
              {`{
  "model": "claude-opus-5",
  "apiKey": "sk-ant-...",
  "baseUrl": "https://api.anthropic.com"
}`}
            </pre>
            <p className="mt-1.5">
              也支持 <span className="font-mono text-secondary-foreground">authToken</span>
              (走 Bearer 认证的网关)。
            </p>
          </details>
        </div>
      </section>

      <p>
        <Link
          href="/setup"
          className="inline-flex items-center gap-1 text-xs font-medium text-secondary-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-3" strokeWidth={1.8} />
          回到配置室
        </Link>
      </p>
    </div>
  );
}
