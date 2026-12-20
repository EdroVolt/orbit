import { Textarea } from "../../components/ui/textarea.tsx";
import { Card } from "../../components/ui/card.tsx";
import { useRef, useState } from "react";
import { Button } from "../../components/ui/button.tsx";
import { useWorkspace } from "../../app/WorkspaceContext.ts";
import type { OrbitRecord } from "../../lib/ui.ts";
import { copyHandoff, handoff } from "./handoff.ts";

export function HandoffPreview({ project }: { project: OrbitRecord }) {
  const { items } = useWorkspace();
  const [preview, setPreview] = useState("");
  const [status, setStatus] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const copying = status === "Copying…";
  async function copy() {
    setStatus("Copying…");
    setStatus(await copyHandoff(preview, field.current));
  }
  return (
    <Card>
      <Button
        type="button"
        variant="outline"
        disabled={copying}
        aria-expanded={!!preview}
        onClick={() => {
          setPreview(preview ? "" : handoff(project, items));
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
            className="w-full rounded-xl border bg-transparent p-3 font-mono text-sm"
            aria-label="Handoff text"
            readOnly
            rows={10}
            value={preview}
          />
          <Button type="button" disabled={copying} onClick={copy}>
            Copy handoff
          </Button>
          <span role="status">{status}</span>
        </div>
      )}
    </Card>
  );
}
