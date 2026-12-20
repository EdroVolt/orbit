import { useEffect } from "react";
import { Toaster as Sonner, toast, useSonner } from "sonner";
export function Toaster({
  dark,
  covered,
}: {
  dark: boolean;
  covered: boolean;
}) {
  const { toasts } = useSonner();
  // Modal focus traps make Undo unreachable. Give it a fresh window after dismissal.
  useEffect(() => {
    for (const notice of toasts) {
      if (!notice.action || typeof notice.title !== "string") continue;
      if (covered === (notice.duration === Infinity)) continue;
      toast(notice.title, {
        id: notice.id,
        action: notice.action,
        duration: covered ? Infinity : 5000,
      });
    }
  }, [covered, toasts]);
  return (
    <Sonner
      theme={dark ? "dark" : "light"}
      position="bottom-right"
      duration={5000}
      expand
      style={{ visibility: covered ? "hidden" : "visible" }}
      visibleToasts={3}
      className="workspace-toaster"
      offset={20}
      mobileOffset={{
        bottom: "calc(78px + env(safe-area-inset-bottom))",
        left: 14,
        right: 14,
      }}
      toastOptions={{
        className: "orbit-toast",
        style: {
          background: "var(--panel)",
          color: "var(--ink)",
          borderColor: "var(--line)",
          borderRadius: 12,
          fontFamily: "inherit",
        },
      }}
    />
  );
}
export function showToast(message: string, undo?: () => void, itemId?: string) {
  toast(message, {
    id: itemId ? "undo-" + itemId : undo ? undefined : "workspace-status",
    duration: 5000,
    action: undo ? { label: "Undo", onClick: undo } : undefined,
  });
}
