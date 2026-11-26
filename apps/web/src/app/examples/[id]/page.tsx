import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@openbuddy/ui/components/button";

import { ValidationBanner } from "@/components/validation-banner";
import { WorkspaceHost } from "@/components/workspace-host";
import { getWorkspaceExample, listExamples } from "@/lib/examples.server";

export function generateStaticParams() {
  return listExamples().map((example) => ({ id: example.id }));
}

export default async function WorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const example = getWorkspaceExample(id);

  if (!example) notFound();

  if (!example.workspace || !example.resolved) {
    return (
      <main className="mx-auto max-w-3xl space-y-4 px-6 py-10">
        <ValidationBanner
          title={`${id} 未通过校验链`}
          issues={example.validation.errors}
        />
        <Button asChild variant="outline">
          <Link href="/">返回画廊</Link>
        </Button>
      </main>
    );
  }

  return (
    <WorkspaceHost
      id={id}
      workspace={example.workspace}
      root={example.resolved.root}
      regions={example.resolved.regions}
      examples={listExamples().map((item) => ({
        id: item.id,
        title: item.title,
      }))}
    />
  );
}
