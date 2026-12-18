import { createContext, useContext, type ReactNode } from "react";
import { type BriefingSummary } from "../../shared/brief.ts";
import {
  type AccountMap,
  type DraftRecord,
  type FeaturesState,
  type FeedMap,
  type ItemKind,
  type PlanState,
  type SessionRecord,
} from "../api/client.ts";
import { type OrbitRecord, type WorkspacePage } from "../lib/ui.ts";

export interface WorkspaceContextValue {
  nowTick: number;
  items: OrbitRecord[];
  projects: OrbitRecord[];
  tasks: OrbitRecord[];
  brief: BriefingSummary;
  features: FeaturesState;
  plan: PlanState | null;
  feeds: FeedMap;
  status: Record<string, string>;
  accounts: AccountMap;
  sessions: SessionRecord[];
  profileName: string;
  pushEnabled: boolean;
  testTime: string;
  syncing: boolean;
  quickAddForm: ReactNode;
  ofKind: (kind: ItemKind) => OrbitRecord[];
  go: (target: string, searchParams?: Record<string, string>) => void;
  add: (kind?: ItemKind, projectId?: string) => void;
  openDraft: (item: DraftRecord) => void;
  saveItem: (item: DraftRecord) => Promise<boolean>;
  optimisticPatch: (
    item: OrbitRecord,
    patch: Partial<OrbitRecord>,
    undoLabel?: string,
  ) => Promise<boolean>;
  syncNow: () => void;
  onSaveProfile: (name: string) => void;
  onToggleReminder: () => Promise<boolean>;
  onScheduleTest: () => Promise<boolean>;
  onControlsMutate: (
    path: string,
    method: "POST" | "DELETE",
    body: unknown,
  ) => Promise<boolean>;
  onToggleCalendar: () => Promise<boolean>;
  onConnectProvider: (providerId: "google" | "microsoft") => Promise<boolean>;
  onPurgeInbox: (
    mode: "archive-fyi" | "purge-archived",
    olderThanDays?: number,
  ) => Promise<boolean>;
  row: (item: OrbitRecord) => ReactNode;
  card: (
    name: string,
    list: OrbitRecord[],
    empty: string,
    kind?: ItemKind | null,
    link?: WorkspacePage,
  ) => ReactNode;
}

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(
  null,
);

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw Error("WorkspaceContext missing");
  return ctx;
}
