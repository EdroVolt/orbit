import { useNavigate, useSearch } from "@tanstack/react-router";
import { Suggestions } from "../features/planner/Suggestions.tsx";
import { Mailbox } from "../features/workspace/Mailbox.tsx";
import { useWorkspace } from "../app/WorkspaceContext.ts";

export function InboxPage() {
  const { items, openDraft, saveItem, optimisticPatch, onPurgeInbox } =
    useWorkspace();
  const navigate = useNavigate();
  const searchParams = useSearch({ strict: false }) as { filter?: string };
  const filter = searchParams.filter || "Inbox";
  return (
    <>
      <h1>Inbox</h1>
      <Suggestions items={items} edit={openDraft} />
      <Mailbox
        items={items}
        onPurge={onPurgeInbox}
        save={(next) => {
          const prev = items.find((x) => x.id === next.id);
          if (!prev) {
            void saveItem(next);
            return;
          }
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
