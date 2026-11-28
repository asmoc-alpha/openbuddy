import { WorkspaceListPage } from "@/components/home/workspace-list-page";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "我的工作台 · OpenBuddy",
};

/** The list at a fixed address, reachable however the entry behaves. */
export default function WorkspacesPage() {
  return <WorkspaceListPage />;
}
