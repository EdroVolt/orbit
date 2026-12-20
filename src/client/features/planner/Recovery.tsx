import { Input } from "../../components/ui/input.tsx";
import { Card, CardTitle } from "../../components/ui/card.tsx";
import { useQueryClient } from "@tanstack/react-query";
import { refreshRecoveredItems } from "../../api/queries.ts";
import { useReducer, useState } from "react";
import { Button } from "../../components/ui/button.tsx";

function readDraft(key: string): string {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

export function Recovery() {
  const client = useQueryClient();
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [syncFailed, setSyncFailed] = useState(false);
  const [failure, setFailure] = useState("");
  let keys: string[];
  try {
    keys = Object.keys(localStorage).filter((k) =>
      k.startsWith("orbit.rejected."),
    );
  } catch {
    return (
      <p role="status">
        Storage unavailable. Allow site storage to recover offline drafts.
      </p>
    );
  }
  return (
    <>
      {syncFailed && (
        <p role="alert">
          Could not refresh tasks. Orbit will retry automatically.
        </p>
      )}
      {keys.map((k) => {
        const id = k.slice("orbit.rejected.".length);
        const source = "orbit.capture." + id;
        return (
          <Card className="planner" key={k}>
            <CardTitle>Recover offline task</CardTitle>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                try {
                  const titleInput = e.currentTarget.elements.namedItem(
                    "title",
                  ) as HTMLInputElement | null;
                  const trimmed = titleInput?.value.trim() ?? "";
                  if (!trimmed) return;
                  localStorage.setItem(source, trimmed);
                  localStorage.removeItem(k);
                  setFailure("");
                  refresh();
                  setSyncFailed(false);
                  void refreshRecoveredItems(client, refresh).catch(() =>
                    setSyncFailed(true),
                  );
                } catch {
                  setFailure(k);
                }
              }}
            >
              <Input
                aria-label="Recover task"
                required
                pattern=".*\S.*"
                name="title"
                maxLength={500}
                defaultValue={readDraft(source)}
              />
              <Button type="submit">Retry</Button>
              {failure === k && (
                <p role="alert">
                  Storage unavailable. Copy the title before leaving.
                </p>
              )}
            </form>
          </Card>
        );
      })}
    </>
  );
}
