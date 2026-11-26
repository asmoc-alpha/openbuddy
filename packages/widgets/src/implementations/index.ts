import type { ComponentType } from "react";

import type { SelectorContext, WidgetViewProps } from "../widget-types";
import {
  selectAgentRosterData,
  selectChatThreadData,
  selectDailyBriefingData,
  selectDayBriefData,
  selectDocumentEditorData,
  selectFileListData,
  selectNavTabsData,
  selectRunViewerData,
  selectSlideEditorData,
  selectTaskBoardWidgetData,
  selectTaskProgressData,
  selectTodayInboxData,
} from "../data/selectors";
import { AgentRosterView } from "./agent-roster";
import { ChatThreadView } from "./chat-thread";
import { DailyBriefingView } from "./daily-briefing";
import { DayBriefView } from "./day-brief";
import { DocumentEditorView } from "./document-editor";
import { FileListView } from "./file-list";
import { NavTabsView } from "./nav-tabs";
import { RunViewerView } from "./run-viewer";
import { SlideEditorView } from "./slide-editor";
import { SplashBrandView } from "./splash-brand";
import { TaskBoardView } from "./task-board";
import { TaskProgressView } from "./task-progress";
import { TodayInboxView } from "./today-inbox";

export interface WidgetImplementation {
  // Type-erased at the registry boundary; each implementation narrows its own
  // props/data types internally.
  component: ComponentType<WidgetViewProps<Record<string, unknown>, unknown>>;
  selectData: (context: SelectorContext) => unknown;
}

export const widgetImplementations: Record<string, WidgetImplementation> = {
  "file-list": {
    component: FileListView as unknown as WidgetImplementation["component"],
    selectData: selectFileListData,
  },
  "chat-thread": {
    component: ChatThreadView as unknown as WidgetImplementation["component"],
    selectData: selectChatThreadData,
  },
  "agent-roster": {
    component: AgentRosterView as unknown as WidgetImplementation["component"],
    selectData: selectAgentRosterData,
  },
  "task-board": {
    component: TaskBoardView as unknown as WidgetImplementation["component"],
    selectData: selectTaskBoardWidgetData,
  },
  "run-viewer": {
    component: RunViewerView as unknown as WidgetImplementation["component"],
    selectData: selectRunViewerData,
  },
  "slide-editor": {
    component: SlideEditorView as unknown as WidgetImplementation["component"],
    selectData: selectSlideEditorData,
  },
  "document-editor": {
    component:
      DocumentEditorView as unknown as WidgetImplementation["component"],
    selectData: selectDocumentEditorData,
  },
  "nav-tabs": {
    component: NavTabsView as unknown as WidgetImplementation["component"],
    selectData: selectNavTabsData,
  },
  "task-progress": {
    component:
      TaskProgressView as unknown as WidgetImplementation["component"],
    selectData: selectTaskProgressData,
  },
  "splash-brand": {
    component: SplashBrandView as unknown as WidgetImplementation["component"],
    selectData: () => ({}),
  },
  "day-brief": {
    component: DayBriefView as unknown as WidgetImplementation["component"],
    selectData: selectDayBriefData,
  },
  "today-inbox": {
    component: TodayInboxView as unknown as WidgetImplementation["component"],
    selectData: selectTodayInboxData,
  },
  "daily-briefing": {
    component:
      DailyBriefingView as unknown as WidgetImplementation["component"],
    selectData: selectDailyBriefingData,
  },
};

export {
  AgentRosterView,
  ChatThreadView,
  DailyBriefingView,
  DayBriefView,
  DocumentEditorView,
  FileListView,
  NavTabsView,
  RunViewerView,
  SlideEditorView,
  SplashBrandView,
  TaskBoardView,
  TaskProgressView,
  TodayInboxView,
};
