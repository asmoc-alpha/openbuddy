import { Context, Service } from "@cordisjs/core";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import {
  generatedWidgetManifest,
  parseGeneratedWidget,
  type GeneratedWidgetSpec,
} from "../generated-widget";
import type { WidgetManifest } from "../types/registry";
import { widgetManifests } from "../vocabulary";

/**
 * Agent 安装的动态面板规格,一份规格一个文件,存 `<dataRoot>/widgets/`。
 * 规格是数据:校验与渲染都不需要重启,解析失败的规格会被跳过而不是致命。
 */

const SPEC_SUFFIX = ".json";

function specFile(directory: string, id: string): string {
  return path.join(directory, `${id}${SPEC_SUFFIX}`);
}

function readAll(directory: string): GeneratedWidgetSpec[] {
  if (!existsSync(directory)) return [];
  const specs: GeneratedWidgetSpec[] = [];
  for (const name of readdirSync(directory)) {
    if (!name.endsWith(SPEC_SUFFIX)) continue;
    try {
      const parsed = parseGeneratedWidget(
        JSON.parse(readFileSync(path.join(directory, name), "utf8")),
      );
      if (parsed.ok) specs.push(parsed.spec);
    } catch {
      // 手改坏的规格跳过,其余继续工作。
    }
  }
  return specs.sort((left, right) => left.id.localeCompare(right.id));
}

export class GeneratedWidgetsService extends Service {
  static [Service.provide] = "generatedWidgets";
  static inject = ["paths"];

  constructor(ctx: Context) {
    super(ctx, "generatedWidgets", true);
  }


  private directory(): string {
    return this.ctx.paths.widgetsDirectory();
  }

  /** 规格集合的指纹:文件名与修改时间,给校验服务的缓存失效用。 */
  stamp(): string {
    const directory = this.directory();
    if (!existsSync(directory)) return "none";
    try {
      return readdirSync(directory)
        .filter((name) => name.endsWith(SPEC_SUFFIX))
        .map((name) => {
          const stats = statSync(path.join(directory, name));
          return `${name}:${Math.round(stats.mtimeMs)}`;
        })
        .join("|");
    } catch {
      return "error";
    }
  }

  list(): GeneratedWidgetSpec[] {
    return readAll(this.directory());
  }

  read(id: string): GeneratedWidgetSpec | null {
    try {
      const parsed = parseGeneratedWidget(
        JSON.parse(readFileSync(specFile(this.directory(), id), "utf8")),
      );
      return parsed.ok ? parsed.spec : null;
    } catch {
      return null;
    }
  }

  install(input: unknown):
    | { ok: true; spec: GeneratedWidgetSpec }
    | { ok: false; issues: string[] } {
    const parsed = parseGeneratedWidget(input);
    if (!parsed.ok) return { ok: false, issues: parsed.issues };
    const spec = parsed.spec;
    // gen- 前缀已经与内置词表隔开;同 id 重装即替换。
    if (widgetManifests.some((manifest) => manifest.name === spec.id)) {
      return { ok: false, issues: [`${spec.id} 与内置插件重名`] };
    }
    const directory = this.directory();
    mkdirSync(directory, { recursive: true });
    const target = specFile(directory, spec.id);
    const temporary = `${target}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(spec, null, 2)}\n`, "utf8");
    renameSync(temporary, target);
    return { ok: true, spec };
  }

  delete(id: string): boolean {
    const file = specFile(this.directory(), id);
    if (!existsSync(file)) return false;
    unlinkSync(file);
    return true;
  }

  manifests(): WidgetManifest[] {
    return this.list().map((spec) => generatedWidgetManifest(spec));
  }
}

declare module "@cordisjs/core" {
  interface Context {
    generatedWidgets: GeneratedWidgetsService;
  }
}
