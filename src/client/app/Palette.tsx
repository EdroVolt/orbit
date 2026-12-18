import { useEffect, useRef, useState } from "react";
import { Button } from "../components/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../components/ui/dialog.tsx";
import { paletteActions, type OrbitRecord } from "../lib/ui.ts";
import type { DraftRecord } from "../api/client.ts";

export function Palette({
  open,
  pages,
  projects = [],
  items = [],
  go,
  add,
  edit,
  toggleTheme,
  syncNow,
  close,
}: {
  open: boolean;
  pages: string[];
  projects?: OrbitRecord[];
  items?: OrbitRecord[];
  go: (target: string) => void;
  add: (kind: OrbitRecord["kind"]) => void;
  edit: (item: DraftRecord) => void;
  toggleTheme: () => void;
  syncNow: () => void;
  close: () => void;
}) {
  const [term, set] = useState("");
  const [selected, setSelected] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const actions = open
    ? paletteActions({
        pages,
        projects,
        items,
        term,
        go,
        add,
        edit,
        toggleTheme,
        syncNow,
      })
    : [];
  const active = actions.length ? Math.min(selected, actions.length - 1) : 0;
  const dismiss = () => {
    set("");
    setSelected(0);
    close();
  };
  const choose = (fn: () => void) => {
    dismiss();
    fn();
  };
  useEffect(() => {
    if (!open || !listRef.current) return;
    const node = listRef.current.children[active] as HTMLElement | undefined;
    node?.scrollIntoView?.({ block: "nearest" });
  }, [active, open]);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) dismiss();
      }}
    >
      <DialogContent data-palette="true" className="palette max-h-[78dvh]">
        <DialogHeader>
          <div>
            <DialogTitle>Command palette</DialogTitle>
            <DialogDescription>
              Jump to pages, projects, records, or actions.
            </DialogDescription>
          </div>
        </DialogHeader>
        <input
          autoFocus
          role="combobox"
          aria-expanded={open && actions.length > 0}
          aria-controls="palette-listbox"
          placeholder="Type a page, project, task, or action…"
          aria-label="Command"
          aria-activedescendant={
            actions[active] ? "palette-opt-" + active : undefined
          }
          value={term}
          onChange={(e) => {
            set(e.target.value);
            setSelected(0);
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229)
              return;
            if (e.key === "ArrowDown" && actions.length) {
              e.preventDefault();
              setSelected((active + 1) % actions.length);
            } else if (e.key === "ArrowUp" && actions.length) {
              e.preventDefault();
              setSelected((active - 1 + actions.length) % actions.length);
            } else if (e.key === "Enter" && actions.length) {
              e.preventDefault();
              choose(actions[active].run);
            }
          }}
        />
        <div
          hidden={!actions.length}
          id="palette-listbox"
          ref={listRef}
          className="palette-list"
          role="listbox"
          aria-label="Commands"
        >
          {actions.map((cmd, idx) => (
            <button
              id={"palette-opt-" + idx}
              type="button"
              role="option"
              aria-selected={idx === active}
              className={"row palette-item" + (idx === active ? " active" : "")}
              key={cmd.id}
              onMouseEnter={() => setSelected(idx)}
              onClick={() => choose(cmd.run)}
            >
              <span className="label">{cmd.label}</span>
              <span className="palette-group">{cmd.group}</span>
            </button>
          ))}
        </div>
        <p role="status" className={actions.length ? "sr-only" : "empty"}>
          {actions.length ? "" : "No matching commands."}
        </p>
        <div className="palette-foot">
          <small>↑↓ navigate · Enter run · Esc close</small>
          <Button type="button" variant="ghost" size="sm" onClick={dismiss}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
