// Single source of truth for Orbit API schemas and shared record types.
// Client code must use `import type` from this module so Zod is never bundled.
import { z } from "zod";
import {
  ACTIVITY_PHASES,
  ACTIVITY_SOURCES,
  INBOX_PURGE_MODES,
  ITEM_KINDS,
  PRIORITIES,
  ROUTINE_DAYS,
  TRIAGE_VALUES,
  WORK_KINDS,
  type ItemKind,
  type WorkKind,
} from "./constants.ts";

export type { ItemKind, WorkKind };

export const workKindSchema = z.enum(WORK_KINDS);

export const mcpProjectIdSchema = z.string().trim().min(1).max(160).optional();
export const mcpRecordIdSchema = z.string().trim().min(1).max(160);

export const mcpRecordInputShape = {
  kind: workKindSchema,
  project: mcpProjectIdSchema,
  title: z.string().trim().min(1).max(160),
  notes: z.string().max(2000).optional(),
  source: z.string().trim().min(1).max(48),
  due: z.string().datetime({ offset: true }).optional(),
};

export const mcpUpdateInputShape = {
  id: mcpRecordIdSchema,
  title: z.string().trim().min(1).max(160).optional(),
  notes: z.string().max(2000).optional(),
  priority: z.enum(PRIORITIES).optional(),
  due: z
    .union([z.literal(""), z.string().datetime({ offset: true })])
    .optional(),
  project: z.string().trim().max(160).optional(),
};

export type WorkRecord = Omit<OrbitRecord, "kind"> & { kind: WorkKind };

export interface WorkSummary {
  id: string;
  kind: WorkKind;
  title: string;
  project?: string;
  notes?: string;
  done?: boolean;
  due?: string;
  priority?: (typeof PRIORITIES)[number];
  source?: string;
}

export function isWorkRecord(item: unknown): item is WorkRecord {
  const parsed = orbitRecordSchema.safeParse(item);
  return (
    parsed.success &&
    (WORK_KINDS as readonly string[]).includes(parsed.data.kind)
  );
}

export const itemInputSchema = z.object({
  kind: z.enum(ITEM_KINDS),
  title: z.string().trim().min(1).max(500),
  notes: z.string().max(20000).default(""),
  project: z.string().default(""),
  source: z.string().max(100).default("You"),
  due: z
    .union([z.literal(""), z.string().datetime({ offset: true })])
    .default(""),
  done: z.boolean().default(false),
  priority: z.enum(PRIORITIES).default("Normal"),
  archived: z.boolean().default(false),
  triage: z.enum(TRIAGE_VALUES).default("Automatic"),
  url: z
    .literal("")
    .or(z.string().regex(/^https:\/\//i))
    .optional(),
});

export type ItemInput = z.input<typeof itemInputSchema>;
export type ParsedItemInput = z.infer<typeof itemInputSchema>;

export const orbitRecordSchema = z.object({
  id: z.string(),
  kind: z.enum(ITEM_KINDS),
  title: z.string(),
  notes: z.string().optional(),
  project: z.string().optional(),
  source: z.string().optional(),
  due: z.string().optional(),
  done: z.boolean().optional(),
  priority: z.enum(PRIORITIES).optional(),
  archived: z.boolean().optional(),
  triage: z.enum(TRIAGE_VALUES).optional(),
  url: z.string().optional(),
  created: z.string().optional(),
  updated: z.string().optional(),
  completedAt: z.string().optional(),
});

export type Visibility = "private" | "inherit";
export interface OwnerAccess {
  mode: Visibility;
  visible: boolean;
  pending: boolean;
  paused: boolean;
  revision: string;
}
export interface AccessPreview {
  revision: string;
  titles: string[];
}
export type OrbitRecord = z.infer<typeof orbitRecordSchema> & {
  access?: OwnerAccess;
  originalMessage?: string;
  linkedTasks?: string[];
  messageRevision?: string;
};

export interface DraftRecord extends Omit<OrbitRecord, "id"> {
  link?: {
    message: string;
    revision: string;
    request: string;
    archive: boolean;
  };
  visibility?: Visibility;
  privacyChange?: {
    mode: Visibility;
    revision?: string;
    parent?: string;
    confirmation?: string;
  };
  id?: string;
}

export const captureSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(500),
});

export type CapturePayload = z.infer<typeof captureSchema>;

export const workPatchSchema = z
  .object({
    title: z.string().trim().min(1).max(500).optional(),
    notes: z.string().max(20000).optional(),
    project: z.string().max(160).optional(),
    due: z
      .union([z.literal(""), z.string().datetime({ offset: true })])
      .optional(),
    done: z.boolean().optional(),
    priority: z.enum(PRIORITIES).optional(),
  })
  .strict();

export type WorkPatch = z.infer<typeof workPatchSchema>;

export const inboxPurgeSchema = z.object({
  mode: z.enum(INBOX_PURGE_MODES),
  olderThanDays: z.number().int().min(1).max(365).default(30),
});

export type InboxPurgeInput = z.input<typeof inboxPurgeSchema>;
export type InboxPurgePayload = z.infer<typeof inboxPurgeSchema>;

export interface InboxPurgeResult {
  updated?: number;
  deleted?: number;
}

export const activityEventSchema = z
  .object({
    source: z.enum(ACTIVITY_SOURCES),
    session: z.string().regex(/^[a-f0-9]{64}$/),
    project: z.string().uuid(),
    phase: z.enum(ACTIVITY_PHASES),
  })
  .strict();

export type ActivityEvent = z.infer<typeof activityEventSchema>;

export interface SessionRecord {
  session: string;
  source: string;
  project: string;
  first: string;
  last: string;
  phase: string;
}

export const clockSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const quietHoursSchema = z.object({
  start: clockSchema,
  end: clockSchema,
});

export type QuietHours = z.infer<typeof quietHoursSchema>;

export const routineRuleSchema = z.object({
  title: z.string().trim().min(1).max(200),
  time: clockSchema,
  days: z.enum(ROUTINE_DAYS),
});

export type RoutineRuleInput = z.infer<typeof routineRuleSchema>;

export interface HealthResponse {
  ok: true;
  uptimeSeconds: number;
  schemaVersion: number;
  itemsCount: number;
}

export interface FeaturesState {
  releaseMaintenance?: boolean;
  ai?: boolean;
  meetings: OrbitRecord[];
  calendar?: boolean;
  calendarDisabled?: boolean;
  calendarError?: boolean;
}

export interface PlanState {
  weekly?: import("./weekly.ts").WeeklyRow[];
  travel?: import("./travel.ts").TravelState;
  exceptions?: import("./exceptions.ts").Exceptions;
  schedule?: import("./schedule.ts").Schedule;
  time?: import("./time.ts").WorkspaceTime;
  hours: QuietHours;
  rules: Array<RoutineRuleInput & { id: string; last?: string | null }>;
  health: Record<string, { checked?: string; success?: string }>;
  backup: string;
  retentionError?: boolean;
}

export interface AccountState {
  ready: boolean;
  connected: boolean;
}

export type AccountMap = Record<string, AccountState>;

export interface FeedRow {
  title: string;
  url?: string;
  detail?: string;
}

export interface FeedEntry {
  rows?: FeedRow[];
  updated?: string;
  error?: boolean;
  limited?: boolean;
  partial?: boolean;
}

export type FeedMap = Record<string, FeedEntry>;
export type ReviewDecision = "private" | "inherit" | "unrelated";
export interface ReviewEntry {
  id: string;
  title: string;
  evidence: "strong" | "moderate";
  reason: string;
  visible: boolean;
  reviewed: boolean;
  restricted: boolean;
  decision?: ReviewDecision;
  revision: string;
}
export interface ReviewState {
  ready: boolean;
  revision?: string;
  entries: ReviewEntry[];
}
export interface DecisionPreview {
  confirmation: string;
  visible: boolean;
  task: OrbitRecord;
}
