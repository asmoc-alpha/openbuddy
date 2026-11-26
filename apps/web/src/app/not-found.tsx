import Link from "next/link";
import { ArrowRight, LayoutGrid } from "lucide-react";

import { Button } from "@openbuddy/ui/components/button";

export default function NotFound() {
  return (
    <main className="app-canvas flex min-h-svh flex-col items-center justify-center gap-2 px-6 text-center">
      <p className="font-mono text-xs text-muted-foreground">404</p>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">
        这里没有这个工作台
      </h1>
      <p className="max-w-sm text-base leading-relaxed text-muted-foreground">
        这个 id 既不在示例里,也不是一个已启用的工作台。它可能被重置或移走了。
      </p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <Button size="lg" asChild className="gap-1.5">
          <Link href="/setup">
            配置新工作台
            <ArrowRight />
          </Link>
        </Button>
        <Button size="lg" variant="outline" asChild className="gap-1.5">
          <Link href="/examples">
            <LayoutGrid />
            去示例画廊
          </Link>
        </Button>
      </div>
    </main>
  );
}
