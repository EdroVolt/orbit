import { Button } from "../../components/ui/button.tsx";
import { Card, CardHeader, CardTitle } from "../../components/ui/card.tsx";
import { useId, useState } from "react";
import {
  Sunrise,
  CheckCheck,
  Inbox,
  Radio,
  Clock3,
  ArrowUpRight,
  ChevronRight,
  Star,
  type LucideIcon,
} from "lucide-react";
import { type BriefingSummary } from "../../../shared/brief.ts";
import type { OrbitRecord } from "../../lib/ui.ts";
import type { DraftRecord } from "../../api/client.ts";

export function Digest({
  brief,
  go,
  edit,
  review,
}: {
  brief: BriefingSummary;
  go: (target: string) => void;
  edit: (item: DraftRecord) => void;
  review: () => void;
}) {
  const { open, late, dueToday, actions, completed, changes, sessions } = brief;
  const focus = open[0];
  const stats: ReadonlyArray<
    readonly [LucideIcon, string, OrbitRecord[], string]
  > = [
    [Clock3, "Overdue", late, "warm"],
    [Sunrise, "Due today", dueToday, "due"],
    [Inbox, "Needs action", actions, "blue"],
    [CheckCheck, "Done today", completed, "green"],
  ];
  const [view, choose] = useState("");
  const panelId = useId();
  const selected = stats.find((x) => x[1] === view);
  return (
    <Card className="digest">
      <CardHeader>
        <Sunrise />
        <CardTitle>Daily briefing</CardTitle>
        <Button variant="plain" type="button" onClick={() => go("Assistants")}>
          {sessions.length} {sessions.length === 1 ? "session" : "sessions"}{" "}
          today <ArrowUpRight />
        </Button>
      </CardHeader>
      <div className="stats">
        {stats.map(([Icon, label, rows, color]) => (
          <Button
            variant="plain"
            type="button"
            key={label}
            className={color}
            aria-controls={view === label ? panelId : undefined}
            aria-expanded={view === label}
            onClick={() =>
              label === "Needs action"
                ? review()
                : choose(view === label ? "" : label)
            }
          >
            <Icon />
            <b>
              {label === "Needs action"
                ? (brief.mailCounts?.Action ?? rows.length)
                : rows.length}
            </b>
            <span>{label}</span>
          </Button>
        ))}
      </div>
      {selected ? (
        <div className="peek" id={panelId}>
          {selected[2].length ? (
            selected[2].map((i) => (
              <Button
                variant="plain"
                type="button"
                key={i.id}
                onClick={() => edit(i)}
              >
                {i.title}
                <ChevronRight />
              </Button>
            ))
          ) : (
            <p>Nothing in this group today.</p>
          )}
        </div>
      ) : (
        <div className="focusline">
          {focus ? (
            <Button variant="plain" type="button" onClick={() => edit(focus)}>
              <Star />
              <span>
                <strong>
                  {late.length
                    ? "Overdue"
                    : dueToday.length
                      ? "Due today"
                      : focus.priority === "High"
                        ? "High priority"
                        : "Start here"}
                </strong>{" "}
                {focus.title}
              </span>
              <ChevronRight />
            </Button>
          ) : (
            <span>You’re caught up on tasks.</span>
          )}
          {(brief.mailCounts?.Action ?? actions.length) > 0 && (
            <Button variant="plain" type="button" onClick={review}>
              <Inbox />
              <span>
                Review {brief.mailCounts?.Action ?? actions.length}{" "}
                {(brief.mailCounts?.Action ?? actions.length) === 1
                  ? "message"
                  : "messages"}{" "}
                flagged for action
              </span>
              <ChevronRight />
            </Button>
          )}
          {changes.length > 0 && (
            <Button
              variant="plain"
              type="button"
              onClick={() => edit(changes[0])}
            >
              <Radio />
              <span>
                <strong>Latest · {changes[0].source}</strong> {changes[0].title}
              </span>
              <ChevronRight />
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
