import { Toaster as Sonner, toast } from "sonner";
export function Toaster({ dark }: { dark: boolean }) {
  return (
    <Sonner
      theme={dark ? "dark" : "light"}
      position="bottom-right"
      duration={5000}
      expand
      style={{ zIndex: 10 }}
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
    action: undo ? { label: "Undo", onClick: undo } : undefined,
  });
}
