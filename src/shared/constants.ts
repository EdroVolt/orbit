// Zero-dependency shared domain constants and literal union types.
export const ITEM_KINDS = [
  "task",
  "decision",
  "project",
  "update",
  "message",
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const WORK_KINDS = ["project", "task", "decision", "update"] as const;
export type WorkKind = (typeof WORK_KINDS)[number];

export const PRIORITIES = ["High", "Normal"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const TRIAGE_CATEGORIES = ["Action", "Waiting", "FYI"] as const;
export type TriageCategory = (typeof TRIAGE_CATEGORIES)[number];

export const TRIAGE_VALUES = ["Automatic", ...TRIAGE_CATEGORIES] as const;
export type TriageValue = (typeof TRIAGE_VALUES)[number];

export const INBOX_LANES = [...TRIAGE_CATEGORIES, "Archived"] as const;
export type InboxLane = (typeof INBOX_LANES)[number];

export const INBOX_PURGE_MODES = ["archive-fyi", "purge-archived"] as const;
export type InboxPurgeMode = (typeof INBOX_PURGE_MODES)[number];

export const ACTIVITY_SOURCES = [
  "Claude Code",
  "Codex",
  "Antigravity",
] as const;
export type ActivitySource = (typeof ACTIVITY_SOURCES)[number];

export const ACTIVITY_PHASES = ["SessionStart", "Stop"] as const;
export type ActivityPhase = (typeof ACTIVITY_PHASES)[number];

export const ROUTINE_DAYS = ["Daily", "Weekdays", "Monday"] as const;
export type RoutineDays = (typeof ROUTINE_DAYS)[number];
