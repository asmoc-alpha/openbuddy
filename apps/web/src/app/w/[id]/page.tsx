import { notFound } from "next/navigation";

import { WorkspaceHost } from "@/components/workspace-host";
import { getWorkspaceLibrary } from "@/lib/instances.server";
import { dataRoot } from "@/lib/templates.server";
import { listGeneratedWidgets } from "@/lib/widgets/generated.server";
import { getWorkspaceService } from "@/lib/workspace-service.server";

export const dynamic = "force-dynamic";

export default async function InstanceWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[a-z][a-z0-9-]*$/.test(id)) notFound();

  let snapshot;
  try {
    const service = getWorkspaceService(id);
    if (!service) notFound();
    snapshot = service.snapshot();
  } catch {
    notFound();
  }

  return (
    <WorkspaceHost
      id={id}
      persistLayout
      workspace={snapshot.workspace}
      root={snapshot.resolved.root}
      regions={snapshot.resolved.regions}
      library={getWorkspaceLibrary()}
      generatedSpecs={listGeneratedWidgets(dataRoot())}
    />
  );
}
