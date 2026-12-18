import {
  ChartColumn,
  CheckCircle2,
  Folder,
  Inbox,
  LayoutDashboard,
  Orbit,
  Plug,
  Radio,
  Scale,
  SlidersHorizontal,
  type LucideIcon,
} from "lucide-react";
import { type WorkspacePage } from "../lib/ui.ts";

export const ICONS: Record<WorkspacePage, LucideIcon> = {
  Today: LayoutDashboard,
  Tasks: CheckCircle2,
  Inbox,
  Projects: Folder,
  Decisions: Scale,
  Updates: Radio,
  Assistants: Orbit,
  Insights: ChartColumn,
  Connections: Plug,
  Settings: SlidersHorizontal,
};

export const WORKSPACE_PAGES: readonly WorkspacePage[] = [
  "Today",
  "Tasks",
  "Inbox",
  "Projects",
  "Decisions",
  "Updates",
  "Assistants",
  "Insights",
];

export function isWorkspacePage(value: string): value is WorkspacePage {
  return Object.hasOwn(ICONS, value);
}
