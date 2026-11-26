import path from "node:path";

import {
  formatIssue,
  validateWorkspace,
  walkPanels,
  type Workspace,
} from "@openbuddy/core";
import {
  findRepoRoot,
  loadWorkspaceExamples,
  loadWorkspaceSchema,
  loadWorkspaceTemplates,
} from "@openbuddy/core/node";
import { widgetRegistry } from "@openbuddy/widgets/manifests";

const verbose = process.argv.includes("--verbose");
const repoRoot = findRepoRoot();
const schema = loadWorkspaceSchema(repoRoot);
const examples = [
  ...loadWorkspaceExamples(repoRoot).map((item) => ({
    ...item,
    kind: "example",
  })),
  ...loadWorkspaceTemplates(repoRoot).map((item) => ({
    ...item,
    kind: "template",
  })),
];

let hasErrors = false;
let errorCount = 0;
let warningCount = 0;

for (const example of examples) {
  const result = validateWorkspace(example.raw, {
    schema,
    registry: widgetRegistry,
  });
  const relativeFile = path.relative(repoRoot, example.file);
  const workspace = result.ok ? result.workspace : undefined;
  const title =
    workspace?.title ??
    (example.raw as Partial<Workspace>).title ??
    example.id;

  errorCount += result.errors.length;
  warningCount += result.warnings.length;
  if (result.errors.length > 0) hasErrors = true;

  const marker = result.errors.length > 0 ? "✗" : "✓";
  const meta = workspace
    ? `rev ${workspace.revision} · ${walkPanels(workspace.views.root).length} panels · ${workspace.grants?.length ?? 0} grants`
    : "not renderable";
  const kind = (example as { kind?: string }).kind ?? "example";
  console.log(
    `${marker} ${example.id.padEnd(16)} ${title}  (${kind} · ${meta})`,
  );
  console.log(`  ${relativeFile}`);

  for (const issue of result.errors) {
    console.log(`  ${formatIssue(issue)}`);
  }
  if (verbose) {
    for (const issue of result.warnings) {
      console.log(`  ${formatIssue(issue)}`);
    }
  }
}

console.log(
  `\n${examples.length} 份数据(示例 + 模板) · ${errorCount} errors · ${warningCount} warnings${
    verbose ? "" : " (use --verbose for warnings)"
  }`,
);

if (hasErrors) {
  process.exitCode = 1;
}
