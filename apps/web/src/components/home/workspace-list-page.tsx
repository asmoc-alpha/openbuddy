import { redirect } from "next/navigation";

import { WorkspaceHome } from "./workspace-home";
import { getWorkspaceLibrary } from "@/lib/instances.server";

/**
 * The list page proper: every workbench on this machine, whatever is home.
 * `/` lands on the home workbench when there is one, and falls back here —
 * this route is where the list can always be found.
 */
export async function WorkspaceListPage() {
  const library = getWorkspaceLibrary();
  // With nothing on this machine yet, start where a workbench gets made.
  if (library.instances.length === 0) redirect("/setup");
  return <WorkspaceHome library={library} />;
}
