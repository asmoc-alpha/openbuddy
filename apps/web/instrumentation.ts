
/**
 * Next.js 服务器启动钩子:预热平台容器(core 领域服务 + 应用服务),
 * 让第一个请求进来时服务已经就绪,而不是等到路由里懒初始化。
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { getRuntime } = await import("@/lib/runtime.server");
  getRuntime();
}
