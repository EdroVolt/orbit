import {
  Command,
  CommandInput,
  CommandList,
  CommandItem,
} from "../components/ui/command.tsx";
import { useState } from "react";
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
  const dismiss = () => {
    set("");
    close();
  };
  const choose = (fn: () => void) => {
    dismiss();
    fn();
  };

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
        <Command label="Command" shouldFilter={false} loop>
          <CommandInput
            autoFocus
            placeholder="Type a page, project, task, or action…"
            aria-label="Command"
            value={term}
            onValueChange={set}
            onKeyDown={(event) => {
              if (
                event.nativeEvent.isComposing ||
                event.nativeEvent.keyCode === 229
              )
                event.stopPropagation();
            }}
          />
          <CommandList
            hidden={!actions.length}
            className="palette-list"
            label="Commands"
          >
            {actions.map((cmd) => (
              <CommandItem
                key={cmd.id}
                value={cmd.id}
                onSelect={() => choose(cmd.run)}
              >
                <span className="label">{cmd.label}</span>
                <span className="palette-group">{cmd.group}</span>
              </CommandItem>
            ))}
          </CommandList>
          <p role="status" className={actions.length ? "sr-only" : "empty"}>
            {actions.length ? "" : "No matching commands."}
          </p>
        </Command>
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
