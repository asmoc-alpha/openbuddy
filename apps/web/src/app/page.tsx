import { redirect } from "next/navigation";

import { WorkspaceListPage } from "@/components/home/workspace-list-page";
import { getWorkspaceLibrary } from "@/lib/instances.server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "OpenBuddy",
};

export default function Home() {
  const library = getWorkspaceLibrary();
  // The one the person picked opens straight away; a broken copy falls back
  // to the list, where it can be repaired.
  const home = library.instances.find(
    (instance) => instance.home && !instance.damaged,
  );
  if (home) redirect(`/w/${home.id}`);
  // Nothing picked yet (or it can't open): the list is where you choose one.
  return <WorkspaceListPage />;
}
