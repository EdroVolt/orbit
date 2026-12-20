import * as React from "react";
import { Button } from "./button.tsx";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "./sheet.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "./tooltip.tsx";
import { cn } from "../../lib/utils.ts";
const preference = "orbit.sidebar.compact";
type SidebarContextProps = {
  state: "expanded" | "collapsed";
  open: boolean;
  setOpen: (open: boolean) => void;
  openMobile: boolean;
  setOpenMobile: (open: boolean) => void;
  isMobile: boolean;
  toggleSidebar: () => void;
};

const SidebarContext = React.createContext<SidebarContextProps | null>(null);

function useSidebar() {
  const context = React.useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider.");
  }

  return context;
}

function SidebarProvider({
  children,
  openMobile,
  setOpenMobile,
  className,
}: React.ComponentProps<"div"> & {
  openMobile: boolean;
  setOpenMobile: (value: boolean) => void;
}) {
  const [open, update] = React.useState(() => {
    try {
      return localStorage.getItem(preference) !== "yes";
    } catch {
      return true;
    }
  });
  const [isMobile, setMobile] = React.useState(
    () => window.matchMedia("(max-width: 960px)").matches,
  );
  React.useEffect(() => {
    const media = window.matchMedia("(max-width: 960px)");
    const change = () => {
      setMobile(media.matches);
      if (!media.matches) setOpenMobile(false);
    };
    change();
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, [setOpenMobile]);
  const setOpen = React.useCallback((value: boolean) => {
    update(value);
    try {
      localStorage.setItem(preference, value ? "no" : "yes");
    } catch {
      /* Retain this session's preference. */
    }
  }, []);
  const toggleSidebar = React.useCallback(
    () => (isMobile ? setOpenMobile(!openMobile) : setOpen(!open)),
    [isMobile, setOpenMobile, openMobile, setOpen, open],
  );
  const value = React.useMemo<SidebarContextProps>(
    () => ({
      state: open ? "expanded" : "collapsed",
      open,
      setOpen,
      isMobile,
      openMobile,
      setOpenMobile,
      toggleSidebar,
    }),
    [open, setOpen, isMobile, openMobile, setOpenMobile, toggleSidebar],
  );
  return (
    <SidebarContext.Provider value={value}>
      <TooltipProvider delayDuration={150}>
        <div className={className} data-slot="sidebar-wrapper">
          {children}
        </div>
      </TooltipProvider>
    </SidebarContext.Provider>
  );
}
function Sidebar({ children }: React.PropsWithChildren) {
  const { state, isMobile, openMobile, setOpenMobile } = useSidebar();
  if (isMobile)
    return (
      <Sheet open={openMobile} onOpenChange={setOpenMobile}>
        <SheetContent
          side="left"
          data-sidebar="sidebar"
          className="sidebar mobile-sidebar"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            document.querySelector<HTMLButtonElement>(".hamb")?.focus();
          }}
        >
          <SheetTitle className="sr-only">Orbit menu</SheetTitle>
          <SheetDescription className="sr-only">
            Choose a workspace page or project.
          </SheetDescription>
          {children}
        </SheetContent>
      </Sheet>
    );
  return (
    <aside
      aria-label="Orbit"
      data-slot="sidebar"
      data-state={state}
      data-collapsible={state === "collapsed" ? "icon" : ""}
      className={cn("sidebar", state === "collapsed" && "compact")}
    >
      {children}
    </aside>
  );
}
function SidebarTrigger({ mobileMenu = false }: { mobileMenu?: boolean }) {
  const { open, isMobile, openMobile, toggleSidebar } = useSidebar();
  const label = mobileMenu
    ? "Menu"
    : isMobile
      ? "Close menu"
      : open
        ? "Collapse sidebar"
        : "Expand sidebar";
  const expanded = isMobile ? openMobile : open;
  const trigger = (
    <Button
      variant="plain"
      type="button"
      className={mobileMenu ? "hamb" : "wordmark"}
      data-sidebar="trigger"
      aria-label={label}
      aria-expanded={expanded}
      onClick={toggleSidebar}
    >
      <svg
        className="orbit-mark"
        viewBox="0 0 28 28"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <g className="orbit-track">
          <circle cx="14" cy="14" r="11" />
          <circle cx="21.78" cy="6.22" r="2.6" fill="var(--accent)" />
          <circle cx="6.22" cy="21.78" r="2.6" fill="var(--accent)" />
        </g>
        <circle className="orbit-core" cx="14" cy="14" r="4" />
      </svg>
      {!mobileMenu && <span aria-hidden="true">Orbit</span>}
    </Button>
  );
  if (isMobile || mobileMenu) return trigger;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{trigger}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
function SidebarMenuButton({
  tooltip,
  isActive,
  className,
  ...props
}: React.ComponentProps<typeof Button> & {
  tooltip: string;
  isActive: boolean;
}) {
  const { state, isMobile } = useSidebar();
  const button = (
    <Button
      variant="plain"
      data-sidebar="menu-button"
      data-active={isActive}
      aria-current={isActive ? "page" : undefined}
      type="button"
      className={cn("side-link", className)}
      {...props}
    />
  );
  return state === "collapsed" && !isMobile ? (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={12}>
        {tooltip}
      </TooltipContent>
    </Tooltip>
  ) : (
    button
  );
}
function SidebarHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-header"
      className={cn("side-head", className)}
      {...props}
    />
  );
}
function SidebarContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-content"
      className={cn("side-scroll", className)}
      role="navigation"
      {...props}
    />
  );
}
function SidebarFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sidebar-footer"
      className={cn("side-foot", className)}
      {...props}
    />
  );
}
export {
  SidebarProvider,
  Sidebar,
  SidebarMenuButton,
  SidebarContent,
  SidebarHeader,
  SidebarFooter,
  SidebarTrigger,
  useSidebar,
};
