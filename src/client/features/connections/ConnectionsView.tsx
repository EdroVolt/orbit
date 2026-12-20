import { Card, CardHeader, CardTitle } from "../../components/ui/card.tsx";
import { useEffect, useState } from "react";
import {
  ChevronRight,
  Orbit,
  Plug,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "../../components/ui/button.tsx";
import type { OrbitRecord } from "../../lib/ui.ts";
import {
  formatDate,
  type AccountMap,
  type FeaturesState,
  type PlanState,
} from "../../api/client.ts";

interface ConnectionsViewProps {
  accounts: AccountMap;
  features: FeaturesState;
  status: Record<string, string>;
  items: OrbitRecord[];
  plan: PlanState | null;
  busy: boolean;
  oauthNotice?: string;
  onSyncNow: () => void;
  onToggleCalendar: () => Promise<boolean | void> | boolean | void;
  onConnectProvider: (
    providerId: "google" | "microsoft",
  ) => Promise<boolean | void> | boolean | void;
  onOpenSettings: () => void;
}

export function ConnectionsView({
  accounts,
  features,
  status,
  items,
  plan,
  busy,
  oauthNotice,
  onSyncNow,
  onToggleCalendar,
  onConnectProvider,
  onOpenSettings,
}: ConnectionsViewProps) {
  const [connecting, setConnecting] = useState<string | null>(null);
  const locked = busy || connecting !== null;

  useEffect(() => {
    if (!connecting) return;
    const reset = () => setConnecting(null);
    const timer = window.setTimeout(reset, 10000);
    window.addEventListener("pageshow", reset);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", reset);
    };
  }, [connecting]);

  const startConnect = async (
    key: string,
    action: () => Promise<boolean | void> | boolean | void,
  ) => {
    if (locked) return;
    setConnecting(key);
    let navigating = false;
    try {
      navigating = (await action()) === true;
    } finally {
      if (!navigating) setConnecting(null);
    }
  };

  return (
    <>
      {accounts.google?.ready && features.calendarDisabled === false && (
        <Card>
          <CardTitle>Google Calendar</CardTitle>
          <p>
            {features.calendar
              ? "Reconnect with Gmail only to stop reading events in Orbit. Revoke previous grants in your Google account settings."
              : "Read upcoming events alongside Gmail headers."}
          </p>
          <Button
            type="button"
            disabled={locked}
            onClick={() => startConnect("calendar", onToggleCalendar)}
          >
            {connecting === "calendar"
              ? "Opening Google…"
              : features.calendar
                ? "Switch to Gmail only"
                : "Connect Gmail + Calendar"}
          </Button>
        </Card>
      )}
      <Card>
        <CardHeader>
          <Plug />
          <CardTitle>Read-only feeds</CardTitle>
          <Button
            variant="plain"
            type="button"
            disabled={locked}
            onClick={onSyncNow}
          >
            <RefreshCw />
            {busy ? "Syncing" : "Sync now"}
          </Button>
        </CardHeader>
        {oauthNotice === "cancelled" && (
          <p>Sign-in cancelled. You can try again below.</p>
        )}
        {oauthNotice === "credential-error" && (
          <p>
            Orbit could not save your sign-in. Check access to the system
            credential store and reconnect.
          </p>
        )}
        {oauthNotice === "failed" && (
          <p>
            Authorization failed. Check your provider settings and try again.
          </p>
        )}
        {Object.entries(status).map(([k, v]) => {
          const id =
            k === "Gmail" ? "google" : k === "Outlook" ? "microsoft" : null;
          const count = items.filter(
            (i) => i.kind === "message" && i.source === k,
          ).length;
          return (
            <div className="row" key={k}>
              <div className="label">
                <strong>{k}</strong>
                <small>
                  {count > 0 && v === "Not configured"
                    ? count + " imported · automatic sync off"
                    : v}
                  {plan?.health?.[k]?.success &&
                    " · Last success " + formatDate(plan.health[k].success)}
                </small>
              </div>
              {id && accounts[id]?.ready && (
                <Button
                  variant="plain"
                  type="button"
                  disabled={locked}
                  onClick={() => startConnect(id, () => onConnectProvider(id))}
                >
                  {connecting === id
                    ? "Connecting…"
                    : (accounts[id].connected ? "Reconnect " : "Connect ") +
                      (id === "google" ? "Gmail" : "Microsoft")}
                </Button>
              )}
            </div>
          );
        })}
        <p>
          Connected feeds refresh every 10 minutes while Orbit is running.
          Microsoft covers Outlook and selected Teams chats. Slack requires an
          approved workspace app.
        </p>
      </Card>
      <Card>
        <CardHeader>
          <Orbit />
          <CardTitle>AI assistants</CardTitle>
        </CardHeader>
        <p>
          Use the Orbit MCP tools in Codex, Claude Code or Antigravity. Try
          “Record a short decision in Orbit with the trade-off we discussed.”
          See docs/MCP.md for setup.
        </p>
      </Card>
      <Button
        variant="plain"
        type="button"
        className="connect"
        onClick={onOpenSettings}
      >
        <SlidersHorizontal /> Reminders, quiet hours & routines <ChevronRight />
      </Button>
    </>
  );
}
