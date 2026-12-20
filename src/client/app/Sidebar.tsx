import { Button } from "../components/ui/button.tsx";
import type { ReactNode } from "react";
import { Orbit, Plus } from "lucide-react";
import {
  Sidebar,
  SidebarTrigger,
  SidebarContent,
  SidebarHeader,
  SidebarFooter,
  SidebarMenuButton,
  useSidebar,
} from "../components/ui/sidebar.tsx";
import { initials, type WorkspacePage } from "../lib/ui.ts";
import { ICONS, WORKSPACE_PAGES } from "./navigation.ts";
import { useWorkspace } from "./WorkspaceContext.ts";
export function AppSidebar({ page }: { page: string }) {
  const { projects, go, profileName, brief, add } = useWorkspace();
  const { state, isMobile, setOpenMobile } = useSidebar();
  const rail = !isMobile && state === "collapsed";
  function item(id: string, title: string, icon: ReactNode, count = 0) {
    return (
      <SidebarMenuButton
        key={id}
        tooltip={title}
        isActive={page === id}
        onClick={() => go(id)}
      >
        {icon}
        <span className={rail ? "sr-only" : "side-label"}>{title}</span>
        {count > 0 && <em>{count}</em>}
      </SidebarMenuButton>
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

  return (
    <Sidebar>
      <SidebarHeader>
        <div className="wordmark">
          <Orbit aria-hidden="true" />
          <span className={rail ? "sr-only" : undefined}>Orbit</span>
        </div>
        <SidebarTrigger />
      </SidebarHeader>
      <SidebarContent aria-label="Workspace">
        {!rail && <div className="side-heading">Workspace</div>}
        {WORKSPACE_PAGES.map(destination)}
        <div className="side-projects side-heading">
          {!rail && <span>My projects</span>}
          <Button
            variant="plain"
            type="button"
            title="Add project"
            aria-label="Add project"
            onClick={() => {
              setOpenMobile(false);
              add("project");
            }}
          >
            <Plus />
          </Button>
        </div>
        {projects.map((p, i) =>
          item(
            p.id,
            p.title,
            <span aria-hidden="true" className={"project-key tone-" + (i % 3)}>
              {Array.from(p.title.trim())[0]?.toUpperCase()}
            </span>,
          ),
        )}
      </SidebarContent>
      <SidebarFooter>
        {destination("Connections")}
        {destination("Settings")}
        <div
          className="side-profile"
          title={profileName.trim() || "Personal workspace"}
        >
          <span>{initials(profileName)}</span>
          {!rail && (
            <div>
              {profileName.trim() || "Personal workspace"}
              {profileName.trim() && <small>Personal workspace</small>}
            </div>
          )}
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
