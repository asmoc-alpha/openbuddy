"use client";

import type { ReactNode } from "react";
import { Sparkles } from "lucide-react";

import {
  fillTaskTemplate,
  isCapabilityGranted,
  type Action,
  type EntityRef,
  type Workspace,
} from "@openbuddy/core/client";
import { capabilityLabel } from "../data/labels";
import { Badge } from "@openbuddy/ui/components/badge";
import { Button } from "@openbuddy/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@openbuddy/ui/components/dialog";
import { Separator } from "@openbuddy/ui/components/separator";

export function ActionPreviewDialog({
  action,
  entity,
  workspace,
  onClose,
}: {
  action: Action | null;
  entity: EntityRef | null;
  workspace: Workspace;
  onClose: () => void;
}) {
  const open = action !== null && entity !== null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        {action && entity ? (
          <PreviewBody action={action} entity={entity} workspace={workspace} />
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            关闭
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PreviewBody({
  action,
  entity,
  workspace,
}: {
  action: Action;
  entity: EntityRef;
  workspace: Workspace;
}) {
  const run = action.run;

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          {action.label}
          {action.provenance?.by === "ai" ? (
            <Badge variant="outline" className="gap-1 text-[11px]">
              <Sparkles className="size-3" />
              AI 生成
            </Badge>
          ) : null}
        </DialogTitle>
        <DialogDescription>
          对象:{entity.path ?? entity.branch ?? entity.id ?? entity.kind}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3 text-[13px]">
        {run.type === "call-capability" ? (
          <CapabilityPreview capability={run.capability} params={run.params} workspace={workspace} />
        ) : null}

        {run.type === "invoke-agent" ? (
          <div className="space-y-2">
            <Field
              label="Agent"
              value={
                workspace.agents.find((agent) => agent.id === run.agent)?.name ??
                run.agent
              }
            />
            <Field label="任务(已填充实体)">
              <p className="rounded-md bg-muted px-3 py-2 text-xs leading-relaxed">
                {fillTaskTemplate(run.task, entity)}
              </p>
            </Field>
            <GrantStatus
              granted={isCapabilityGranted("agent.invoke", workspace.grants)}
              capability="agent.invoke"
            />
          </div>
        ) : null}

        {run.type === "chain" ? (
          <div className="space-y-2">
            <Field label="链路(按序执行)">
              <ol className="list-inside list-decimal rounded-md bg-muted px-3 py-2 text-xs leading-relaxed">
                {run.steps.map((step) => (
                  <li key={step} className="font-mono">
                    {step}
                  </li>
                ))}
              </ol>
            </Field>
          </div>
        ) : null}

        <Separator />

        <div className="space-y-1 text-xs text-muted-foreground">
          <p>
            M0 预览:动作仅展示将要执行的配置,不会真正调用能力或模型。
          </p>
          {action.provenance?.intent ? (
            <p>
              来源:用户曾说「{action.provenance.intent}」,AI 添加于{" "}
              {action.provenance.at.slice(0, 10)}。
            </p>
          ) : null}
        </div>
      </div>
    </>
  );
}

function CapabilityPreview({
  capability,
  params,
  workspace,
}: {
  capability: string;
  params: Record<string, unknown>;
  workspace: Workspace;
}) {
  return (
    <div className="space-y-2">
      <Field label="能力" value={`${capabilityLabel(capability)} · ${capability}`} />
      <Field label="参数">
        <pre className="overflow-auto rounded-md bg-muted px-3 py-2 font-mono text-xs leading-relaxed">
          {JSON.stringify(params, null, 2)}
        </pre>
      </Field>
      <GrantStatus
        granted={isCapabilityGranted(capability, workspace.grants)}
        capability={capability}
      />
    </div>
  );
}

function Field({
  label,
  value,
  mono = false,
  children,
}: {
  label: string;
  value?: string;
  mono?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <div className="mb-1 text-xs font-medium text-muted-foreground">{label}</div>
      {value !== undefined ? (
        <div className={mono ? "font-mono text-xs" : "text-sm"}>{value}</div>
      ) : (
        children
      )}
    </div>
  );
}

function GrantStatus({
  granted,
  capability,
}: {
  granted: boolean;
  capability: string;
}) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <Badge tone={granted ? "success" : "danger"} appearance="tinted" size="sm">
        {granted ? "已授权" : "未授权"}
      </Badge>
      <span className="text-muted-foreground">
        {granted
          ? `${capability} 在 grants 白名单内`
          : `${capability} 不在 grants 白名单内`}
      </span>
    </div>
  );
}
