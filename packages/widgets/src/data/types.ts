import type {
  DispatchMode,
  HarnessAgent,
  Provenance,
  RunEntry,
  TaskRecord,
  TaskRun,
  TaskStatus,
} from "@openbuddy/core/client";

export type FileKind = "pptx" | "docx" | "pdf" | "video" | "image" | "other";

export interface FileEntry {
  path: string;
  name: string;
  kind: FileKind;
  modifiedAt: string;
  displayModified: string;
  /** Second-line hint from the data source: pages, duration, size. */
  meta?: string;
}

export interface FileGroup {
  key: string;
  label: string;
  entries: FileEntry[];
}

export interface FileListData {
  entries: FileEntry[];
  groups: FileGroup[];
  empty: boolean;
  source: string;
  card: "row" | "thumbnail";
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: string;
}

export interface ChatThreadData {
  messages: ChatMessage[];
  attachedPanelTitle: string | null;
  knowledge: { id: string; name: string }[];
  readOnlyNote: string;
}

export interface RosterAgent {
  id: string;
  name: string;
  primaryModel: string;
  fallbackModel?: string;
  approval: "auto" | "ask" | "forbidden";
  tools: string[];
  knowledgeNames: string[];
  maxCostPerTask?: number;
  provenance: Provenance | null;
}

export interface ExternalRosterAgent {
  id: string;
  name: string;
  health: HarnessAgent["health"];
  connectorType?: string;
  capabilities: string[];
  description?: string;
}

export interface AgentRosterData {
  agents: RosterAgent[];
  externalAgents: ExternalRosterAgent[];
  showCost: boolean;
  showHealth: boolean;
}

export interface TaskCard {
  id: string;
  taskType: string;
  entity?: string;
  mode: DispatchMode;
  agents: string[];
  onComplete?: string;
}

export interface TaskColumn {
  id: string;
  label: string;
  unassigned: boolean;
  cards: TaskCard[];
}

export interface DispatchBoardData {
  mode: "dispatch";
  columns: TaskColumn[];
  totalRules: number;
  groupBy: "agent" | "taskType";
}

export interface TaskDisplay {
  id: string;
  title: string;
  taskType: string;
  status: TaskStatus;
  assigneeName?: string;
  unassigned: boolean;
  updatedAt: string;
}

export interface TaskGroup {
  key: string;
  label: string;
  tasks: TaskDisplay[];
}

export interface TaskBoardTasksData {
  mode: "tasks";
  groups: TaskGroup[];
  total: number;
}

export type TaskBoardData = DispatchBoardData | TaskBoardTasksData;

export interface RunViewerData {
  task: TaskRecord | null;
  run: TaskRun | null;
  agentName: string | null;
  emptyReason: string | null;
}

export interface NavTabsData {
  activeId: string | null;
}

export interface TaskProgressData {
  task: TaskRecord | null;
  run: TaskRun | null;
  agentName: string | null;
}

export interface SlideData {
  id: string;
  title: string;
  bullets: string[];
  /** Speaker notes, shown under the canvas. */
  notes?: string;
}

export interface SlideEditorData {
  slides: SlideData[];
}

export interface DocumentEditorData {
  title: string;
  content: string;
}

export interface DayMeeting {
  id: string;
  time: string;
  end: string;
  title: string;
  meta: string;
  /** Position along the working-day track, 0–100. */
  position: number;
  state: "past" | "live" | "next" | "later";
}

export interface DayBriefData {
  dateLabel: string;
  weekdayLabel: string;
  /** Big numeral for the date block. */
  dayNumber: string;
  monthLabel: string;
  nowLabel: string;
  /** Where "now" sits on the track, 0–100. */
  nowPosition: number;
  windowStart: string;
  windowEnd: string;
  meetings: DayMeeting[];
  meetingCount: number;
  deadlineCount: number;
  decisionCount: number;
  next: { time: string; title: string; remaining: string } | null;
}

export interface InboxItem {
  id: string;
  title: string;
  meta: string;
  tone: "urgent" | "soon" | "neutral";
  /** Wall-clock hint rendered on the right. */
  hint?: string;
  /** Meeting rows show their state on the track. */
  state?: "past" | "live" | "next" | "later";
}

export interface InboxGroup {
  key: string;
  label: string;
  items: InboxItem[];
}

export interface AgendaEntry {
  id: string;
  time: string;
  title: string;
  meta: string;
  state: "past" | "live" | "next" | "later";
}

export interface TodayInboxData {
  /** The day as a vertical spine: meetings with their state. */
  agenda: AgendaEntry[];
  groups: InboxGroup[];
  total: number;
  openCount: number;
  /** How far the working day has run, 0–100 — used for the header rule. */
  progressPercent: number;
  nowLabel: string;
  /** Where the today's data comes from — surfaced so a missing grant is visible. */
  sources: string[];
}

export interface BriefingLine {
  id: string;
  time: string;
  title: string;
  meta: string;
  state: "past" | "live" | "next" | "later";
}

export interface DailyBriefingData {
  greeting: string;
  dateLabel: string;
  weekdayLabel: string;
  dayNumber: string;
  monthLabel: string;
  nowLabel: string;
  agenda: BriefingLine[];
  footnote: string;
  meetingCount: number;
  deadlineCount: number;
  decisionCount: number;
}

export type { RunEntry };

export interface DiffEntryView {
  seq: number;
  path: string;
  patch: string;
}

/** What a run changed, one block per file. */
export interface DiffViewData {
  taskTitle: string | null;
  diffs: DiffEntryView[];
  empty: boolean;
  emptyReason: string | null;
}

export interface TerminalLineView {
  seq: number;
  stream: "stdout" | "stderr";
  text: string;
}

/** What a run said while working, replayed in order. */
export interface TerminalViewData {
  taskTitle: string | null;
  lines: TerminalLineView[];
  empty: boolean;
  emptyReason: string | null;
}

export interface FileTreeNode {
  name: string;
  path: string;
  kind: "dir" | "file";
  /** Files only: when they last changed, as the data reports it. */
  modifiedAt?: string;
  meta?: string;
  children?: FileTreeNode[];
}

/** The file library folded into directories. */
export interface FileTreeData {
  root: string;
  nodes: FileTreeNode[];
  fileCount: number;
  empty: boolean;
}
