import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { createCoreRuntime } from "../src/runtime";
import { setInstanceHome } from "../src/node/instance-meta";

// core 领域容器的行为验证:服务注入、路径绑定、校验上下文合并、
// 工作台服务的中枢派发。临时 dataRoot,不碰真实数据。

const created: string[] = [];

afterEach(() => {
  for (const directory of created) rmSync(directory, { recursive: true, force: true });
  created.length = 0;
});

function runtimeWithInstances(): { ctx: ReturnType<typeof createCoreRuntime>; root: string } {
  const root = mkdtempSync(path.join(tmpdir(), "openbuddy-rt-"));
  created.push(root);
  // 一个最小实例目录:模板副本,能被 workspaces 服务打开
  const instanceDir = path.join(root, "workspaces", "daily-office-v1");
  mkdirSync(instanceDir, { recursive: true });
  const ctx = createCoreRuntime({ dataRoot: root });
  return { ctx, root };
}

describe("core runtime", () => {
  it("binds paths from config over env", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "openbuddy-rt-"));
    created.push(root);
    const ctx = createCoreRuntime({ dataRoot: root });
    await ctx.start();
    expect(ctx.paths.dataRoot).toBe(root);
    expect(ctx.paths.instanceDirectory("ws-x")).toBe(path.join(root, "workspaces", "ws-x"));
    await ctx.stop();
  });

  it("provides the validation context with the merged vocabulary", async () => {
    const { ctx } = runtimeWithInstances();
    await ctx.start();
    const context = ctx.validation.getContext();
    expect(context.schema).toBeTruthy();
    // 内置词汇 + 词表注册表里有 task-board
    expect(context.registry.has("task-board")).toBe(true);
    await ctx.stop();
  });

  it("opens a template-backed workspace through the hub", async () => {
    const { ctx, root } = runtimeWithInstances();
    await ctx.start();
    // 激活一份模板实例(直接落盘,模拟既有实例)
    const registry = ctx.templates.getTemplateRegistry();
    const template = registry.get("daily-office-v1");
    expect(template).toBeTruthy();
    const { instantiateTemplate } = await import("../src/personalization/templates");
    const directory = ctx.paths.instanceDirectory("daily-office-v1");
    const instantiated = instantiateTemplate(template!, "daily-office-v1", new Date().toISOString());
    writeFileSync(path.join(directory, "rev-0001.json"), JSON.stringify(instantiated.workspace));
    writeFileSync(path.join(directory, "HEAD"), "1\n");
    writeFileSync(
      path.join(directory, "instance.json"),
      JSON.stringify({ id: "daily-office-v1", origin: "template", templateId: "daily-office-v1", createdAt: new Date().toISOString(), headRevision: 1 }),
    );
    setInstanceHome(root, "daily-office-v1", true);

    const service = ctx.workspaces.get("daily-office-v1");
    expect(service).not.toBeNull();
    const snapshot = service!.snapshot();
    expect(snapshot.revision).toBe(1);

    // 首页标记在修订写入后仍保留(updateHead 读盘合并)
    const applied = service!.applyCandidate(
      { ...snapshot.workspace, title: "改名之后" },
      "测试修订",
    );
    expect(applied.ok).toBe(true);
    const meta = JSON.parse(
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      (await import("node:fs")).readFileSync(path.join(directory, "instance.json"), "utf8"),
    );
    expect(meta.home).toBe(true);
  });

  it("returns null for unknown instances", async () => {
    const { ctx } = runtimeWithInstances();
    await ctx.start();
    expect(ctx.workspaces.get("no-such-id")).toBeNull();
    await ctx.stop();
  });
});
