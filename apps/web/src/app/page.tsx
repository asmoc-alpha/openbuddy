import { redirect } from "next/navigation";

import { WorkspaceHome } from "@/components/home/workspace-home";
import { getWorkspaceLibrary } from "@/lib/instances.server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "我的工作台 · OpenBuddy",
};

export default function Home() {
  const library = getWorkspaceLibrary();
  // With nothing on this machine yet, start where a workbench gets made.
  if (library.instances.length === 0) redirect("/setup");
  return <WorkspaceHome library={library} />;
}
