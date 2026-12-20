import { useState, useEffect, type ReactNode } from "react";
import { Orbit, PanelLeftClose, PanelLeftOpen, Plus, X } from "lucide-react";
import { Tooltip } from "radix-ui";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "../components/ui/dialog.tsx";
import { initials, type WorkspacePage } from "../lib/ui.ts";
import { ICONS, WORKSPACE_PAGES } from "./navigation.ts";
import { useWorkspace } from "./WorkspaceContext.ts";

const preference = "orbit.sidebar.compact";

export function Sidebar({
  page,
  open,
  setOpen,
}: {
  page: string;
  open: boolean;
  setOpen: (value: boolean) => void;
}) {
  const { projects, go, profileName, brief, add } = useWorkspace();
  const [compact, setCompact] = useState(() => {
    try {
      return localStorage.getItem(preference) === "yes";
    } catch {
      return false;
    }
  });
  function toggle() {
    setCompact(!compact);
    try {
      localStorage.setItem(preference, compact ? "no" : "yes");
    } catch {
      /* Use this session's choice. */
    }
  }
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 961px)");
    const close = () => {
      if (desktop.matches) setOpen(false);
    };
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, [open, setOpen]);
  function contents(rail: boolean, mobile: boolean) {
    function item(id: string, title: string, icon: ReactNode, count = 0) {
      const button = (
        <button
          type="button"
          key={id}
          className="side-link"
          aria-current={page === id ? "page" : undefined}
          onClick={() => go(id)}
        >
          {icon}
          <span className={rail ? "sr-only" : "side-label"}>{title}</span>
          {count > 0 && <em>{count}</em>}
        </button>
      );
      return rail ? (
        <Tooltip.Root key={id}>
          <Tooltip.Trigger asChild>{button}</Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content className="side-tip" side="right" sideOffset={12}>
              {title}
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      ) : (
        button
      );
    }
    function destination(name: WorkspacePage) {
      const Icon = ICONS[name];
      return item(
        name,
        name,
        <Icon />,
        name === "Inbox" ? brief.messages.length : 0,
      );
    }
    const label = rail ? "Expand sidebar" : "Collapse sidebar";
    return (
      <Tooltip.Provider delayDuration={150}>
        <div className="side-head">
          {!rail && (
            <div className="wordmark">
              <Orbit /> Orbit
            </div>
          )}
          {mobile ? (
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setOpen(false)}
            >
              <X />
            </button>
          ) : (
            <button
              type="button"
              aria-label={label}
              title={label}
              aria-expanded={!rail}
              onClick={toggle}
            >
              {rail ? <PanelLeftOpen /> : <PanelLeftClose />}
            </button>
          )}
        </div>
        <div className="side-scroll" role="navigation" aria-label="Workspace">
          {WORKSPACE_PAGES.map(destination)}
          <div className="side-projects">
            {!rail && <span>My projects</span>}
            <button
              type="button"
              title="Add project"
              aria-label="Add project"
              onClick={() => {
                setOpen(false);
                add("project");
              }}
            >
              <Plus />
            </button>
          </div>
          {projects.map((p, i) =>
            item(
              p.id,
              p.title,
              <span
                aria-hidden="true"
                className={"project-key tone-" + (i % 3)}
              >
                {Array.from(p.title.trim())[0]?.toUpperCase()}
              </span>,
            ),
          )}
        </div>
        <div className="side-foot">
          {destination("Connections")}
          {destination("Settings")}
          <div
            className="side-profile"
            title={profileName.trim() || "Personal workspace"}
          >
            <span>{initials(profileName)}</span>
            {!rail && (profileName.trim() || "Personal workspace")}
          </div>
        </div>
      </Tooltip.Provider>
    );
  }
  return (
    <>
      <aside
        aria-label="Orbit"
        className={compact ? "sidebar compact" : "sidebar"}
      >
        {contents(compact, false)}
      </aside>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="sidebar mobile-sidebar"
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            document.querySelector<HTMLButtonElement>(".hamb")?.focus();
          }}
        >
          <DialogTitle className="sr-only">Orbit menu</DialogTitle>
          <DialogDescription className="sr-only">
            Choose a workspace page or project.
          </DialogDescription>
          {open && contents(false, true)}
        </DialogContent>
      </Dialog>
    </>
  );
}
