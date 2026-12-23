import { Textarea } from "../../components/ui/textarea.tsx";
import { Card } from "../../components/ui/card.tsx";
import { useRef, useState } from "react";
import { Button } from "../../components/ui/button.tsx";
import { apiFetch } from "../../api/client.ts";
import type { OrbitRecord } from "../../lib/ui.ts";
import { copyHandoff, handoff, verifyAndCopy } from "./handoff.ts";

export function HandoffPreview({ project }: { project: OrbitRecord }) {
  const [preview, setPreview] = useState("");
  const [status, setStatus] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState(false);
  async function refresh(copy: boolean) {
    setBusy(true);
    setStatus("");
    try {
      const verified = apiFetch<OrbitRecord[]>("work").then((items) => {
        const current = items.find(
          (i) => i.id === project.id && i.kind === "project",
        );
        return current ? handoff(current, items) : "";
      });
      const writing =
        copy &&
        typeof ClipboardItem !== "undefined" &&
        typeof navigator.clipboard?.write === "function"
          ? verifyAndCopy(preview, verified)
          : null;
      const copied = await writing;
      const next = await verified;
      if (!next) {
        setPreview("");
        setStatus("This project is unavailable to assistants.");
        return;
      }
      setPreview(next);
      if (copy && next !== preview)
        setStatus("The handoff changed. Review it before copying.");
      else if (copied) setStatus("Handoff copied.");
      else if (copy) setStatus(await copyHandoff(next, field.current));
    } catch {
      setPreview("");
      setStatus("Could not verify assistant access. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        aria-expanded={!!preview}
        onClick={() => {
          if (preview) setPreview("");
          else void refresh(false);
          setStatus("");
        }}
      >
        {preview ? "Close preview" : "Preview handoff"}
      </Button>
      {preview && (
        <div className="mt-3 grid gap-3">
          <p>
            Review before sharing. This snapshot includes up to five recently
            changed titles per section. Reopen to refresh.
          </p>
          <Textarea
            ref={field}
            className="w-full rounded-xl border p-3 font-mono text-sm"
            aria-label="Handoff text"
            readOnly
            rows={10}
            value={preview}
          />
          <Button
            type="button"
            disabled={busy}
            onClick={() => void refresh(true)}
          >
            Copy handoff
          </Button>
        </div>
      )}
      {status && <span role="status">{status}</span>}
    </Card>
  );
}
