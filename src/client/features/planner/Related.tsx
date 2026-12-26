import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui/button.tsx";
import { type OrbitRecord } from "../../lib/ui.ts";
import type { DraftRecord } from "../../api/client.ts";

export function Related({
  api,
  items,
  query,
  edit,
  morning = false,
}: {
  api: <T = unknown>(
    path: string,
    method?: "GET" | "POST" | "PATCH" | "DELETE",
    body?: unknown,
    signal?: AbortSignal,
  ) => Promise<T>;
  items: OrbitRecord[];
  query: string;
  edit: (item: DraftRecord) => void;
  morning?: boolean;
}) {
  const [extra, setExtra] = useState<OrbitRecord[]>([]);
  const [ids, set] = useState<string[] | null>(null);
  const [state, status] = useState("");
  const pending = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      pending.current?.abort();
      pending.current = null;
    },
    [],
  );
  const term = query.trim().slice(0, 500);
  async function ask() {
    if (!term) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    status("Ranking…");
    try {
      const next = await api<string[]>(
        "related",
        "POST",
        { query: term, morning },
        controller.signal,
      );
      if (pending.current !== controller) return;
      const missing =
        morning && Array.isArray(next)
          ? next.filter((id) => !items.some((item) => item.id === id))
          : [];
      const messages = missing.length
        ? await api<OrbitRecord[]>(
            "inbox/lookup",
            "POST",
            missing,
            controller.signal,
          )
        : [];
      if (pending.current !== controller) return;
      setExtra(messages);
      set(Array.isArray(next) ? next : []);
      status("");
    } catch (e) {
      if (
        (e as { name?: string })?.name === "AbortError" ||
        pending.current !== controller
      )
        return;
      status("Local model unavailable or busy. Try again.");
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }
  const matches = ids
    ? [...items, ...extra.filter((m) => !items.some((x) => x.id === m.id))]
        .filter(
          (x) => ids.includes(x.id) && (!morning || (!x.archived && !x.done)),
        )
        .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
    : [];
  return (
    <div>
      <Button
        type="button"
        disabled={!term || state === "Ranking…"}
        onClick={ask}
      >
        {morning
          ? "Find follow-ups with local AI"
          : "Find related records with local AI"}
      </Button>
      <p role="status">
        {state || (ids && !matches.length ? "No close matches" : "")}
      </p>
      {matches.map((i) => (
        <Button
          variant="plain"
          type="button"
          key={i.id}
          className="row"
          onClick={() => edit(i)}
        >
          <span className="label">
            <strong>{i.title}</strong>
            <small>
              {i.source} · {i.notes?.slice(0, 140)}
            </small>
          </span>
        </Button>
      ))}
    </div>
  );
}
