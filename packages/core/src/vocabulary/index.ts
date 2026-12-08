import { createWidgetRegistry, type WidgetManifest } from "../types/registry";

import { agentRosterManifest } from "./agent-roster";
import { chatThreadManifest } from "./chat-thread";
import { dailyBriefingManifest } from "./daily-briefing";
import { dayBriefManifest } from "./day-brief";
import { diffViewManifest } from "./diff-view";
import { documentEditorManifest } from "./document-editor";
import { fileListManifest } from "./file-list";
import { fileTreeManifest } from "./file-tree";
import { navTabsManifest } from "./nav-tabs";
import { runViewerManifest } from "./run-viewer";
import { slideEditorManifest } from "./slide-editor";
import { splashBrandManifest } from "./splash-brand";
import { terminalManifest } from "./terminal";
import { taskBoardManifest } from "./task-board";
import { taskProgressManifest } from "./task-progress";
import { todayInboxManifest } from "./today-inbox";
import { vocabularyStubs } from "./vocabulary-stubs";

export {
  agentRosterManifest,
  chatThreadManifest,
  dailyBriefingManifest,
  dayBriefManifest,
  diffViewManifest,
  documentEditorManifest,
  fileListManifest,
  fileTreeManifest,
  navTabsManifest,
  runViewerManifest,
  slideEditorManifest,
  splashBrandManifest,
  taskBoardManifest,
  terminalManifest,
  taskProgressManifest,
  todayInboxManifest,
  vocabularyStubs,
};

/** The platform vocabulary: implemented widgets first, then stubs. */
export const widgetManifests: readonly WidgetManifest[] = [
  fileListManifest,
  fileTreeManifest,
  chatThreadManifest,
  agentRosterManifest,
  taskBoardManifest,
  runViewerManifest,
  diffViewManifest,
  slideEditorManifest,
  terminalManifest,
  documentEditorManifest,
  navTabsManifest,
  taskProgressManifest,
  splashBrandManifest,
  dayBriefManifest,
  todayInboxManifest,
  dailyBriefingManifest,
  ...vocabularyStubs,
];

export const widgetRegistry = createWidgetRegistry(widgetManifests);

export function getWidgetManifest(name: string): WidgetManifest | undefined {
  return widgetRegistry.get(name);
}
