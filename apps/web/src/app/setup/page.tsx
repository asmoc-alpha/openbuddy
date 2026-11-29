import { notFound } from "next/navigation";

import { FirstRunSetup } from "@/components/setup/first-run-setup";
import { SetupRoom } from "@/components/setup/setup-room";
import { getAiSettingsView } from "@/lib/ai/config.server";
import { setupCatalog } from "@/lib/setup-generation.server";
import { dataRoot } from "@/lib/templates.server";
import { listGeneratedWidgets } from "@/lib/widgets/generated.server";
import { getWorkspaceService } from "@/lib/workspace-service.server";

export const dynamic = "force-dynamic";

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<{ workspace?: string }>;
}) {
  const { workspace: workspaceId } = await searchParams;
  const ai = getAiSettingsView();

  // 首次运行:没有任何可用凭据时,先讲清楚要配什么,不要让人先点一次生成再失败。
  // 配置模式(?workspace=)不拦,只在配置室里提示。
  if (!ai.configured && !workspaceId) {
    return <FirstRunSetup model={ai.model} configPath={ai.configPath} />;
  }

  const catalog = setupCatalog().plugins;

  let initial = null;
  if (workspaceId) {
    if (!/^[a-z][a-z0-9-]*$/.test(workspaceId)) notFound();
    try {
      const service = getWorkspaceService(workspaceId);
      if (service) {
        const snapshot = service.snapshot();
        initial = {
          workspaceId,
          workspace: snapshot.workspace,
          root: snapshot.resolved.root,
        };
      }
    } catch {
      // fall through to notFound
    }
    if (!initial) notFound();
  }

  return (
    <SetupRoom
      catalog={catalog}
      initial={initial}
      aiConfigured={ai.configured}
      generatedSpecs={listGeneratedWidgets(dataRoot())}
    />
  );
}
