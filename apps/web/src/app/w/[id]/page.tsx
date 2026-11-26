import { notFound } from "next/navigation";

import { WorkspaceHost } from "@/components/workspace-host";
import { listExamples } from "@/lib/examples.server";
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
      examples={listExamples().map((item) => ({
        id: item.id,
        title: item.title,
      }))}
    />
  );
}
