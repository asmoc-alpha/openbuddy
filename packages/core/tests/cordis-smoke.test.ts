import { describe, expect, it } from "vitest";

import { Context, Service } from "@cordisjs/core";

// cordis 3.x 在本仓库环境下的行为冒烟:immediate 服务、依赖注入、
// ready/stop 生命周期与 Context 类型扩充,都要按预期工作,迁移才可靠。

class BaseService extends Service {
  static [Service.provide] = "base";
  static [Service.immediate] = true;

  constructor(ctx: Context) {
    super(ctx, "base", true);
  }

  hello(): string {
    return "base";
  }
}

class DependentService extends Service {
  static [Service.provide] = "dependent";
  static inject = ["base"];
  started = false;

  constructor(ctx: Context) {
    super(ctx, "dependent", true);
  }

  protected override async start(): Promise<void> {
    this.started = true;
  }

  viaBase(): string {
    return `dep:${this.ctx.base.hello()}`;
  }
}

class LateService extends Service {
  static [Service.provide] = "late";

  constructor(ctx: Context) {
    super(ctx, "late");
  }

  value(): number {
    return 42;
  }
}

declare module "@cordisjs/core" {
  interface Context {
    base: BaseService;
    dependent: DependentService;
    late: LateService;
  }
}

describe("cordis smoke", () => {
  it("starts the container and fires ready", async () => {
    const ctx = new Context();
    let ready = false;
    ctx.on("ready", () => {
      ready = true;
    });
    await ctx.start();
    expect(ready).toBe(true);
    await ctx.stop();
  });

  it("exposes immediate services synchronously with dependencies", async () => {
    const ctx = new Context();
    ctx.plugin(BaseService);
    ctx.plugin(DependentService);
    await ctx.start();
    expect(ctx.base.hello()).toBe("base");
    expect(ctx.dependent.started).toBe(true);
    expect(ctx.dependent.viaBase()).toBe("dep:base");
    await ctx.stop();
  });

  it("keeps non-immediate services awaitable after start", async () => {
    const ctx = new Context();
    ctx.plugin(BaseService);
    ctx.plugin(LateService);
    await ctx.start();
    expect(ctx.late.value()).toBe(42);
    await ctx.stop();
  });

  it("supports function plugins with config", async () => {
    const ctx = new Context();
    let seen: string | null = null;
    ctx.plugin(
      function configure(_, config: { label: string }) {
        seen = config.label;
      },
      { label: "hello" },
    );
    await ctx.start();
    expect(seen).toBe("hello");
    await ctx.stop();
  });
});
