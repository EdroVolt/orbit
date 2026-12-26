import { useNavigate, useSearch } from "@tanstack/react-router";
import { Suggestions } from "../features/planner/Suggestions.tsx";
import { Mailbox } from "../features/workspace/Mailbox.tsx";
import { INBOX_LANES } from "../../shared/constants.ts";
import { useWorkspace } from "../app/WorkspaceContext.ts";

const VALID_FILTERS: readonly string[] = ["Inbox", ...INBOX_LANES];

export function InboxPage() {
  const { items, openDraft, optimisticPatch, onPurgeInbox } = useWorkspace();
  const navigate = useNavigate();
  const searchParams = useSearch({ strict: false }) as { filter?: string };
  const filter =
    searchParams.filter && VALID_FILTERS.includes(searchParams.filter)
      ? searchParams.filter
      : "Inbox";
  return (
    <>
      <h1>Inbox</h1>
      <Suggestions items={items} edit={openDraft} />
      <Mailbox
        onPurge={onPurgeInbox}
        save={(next, prev) => {
          const archivedChanged =
            Boolean(prev.archived) !== Boolean(next.archived);
          void optimisticPatch(
            prev,
            { archived: next.archived, triage: next.triage },
            archivedChanged
              ? next.archived
                ? "Message archived"
                : "Message restored"
              : "",
          );
        }}
        edit={openDraft}
        filter={filter}
        onFilter={(next) =>
          void navigate({
            to: "/inbox",
            search: next === "Inbox" ? { filter: undefined } : { filter: next },
            replace: true,
          })
        }
      />
    </>
  );
}
