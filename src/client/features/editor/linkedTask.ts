import type { DraftRecord, OrbitRecord } from "../../../shared/contracts.ts";
export function linkedDraft(message: OrbitRecord): DraftRecord {
  if (message.kind !== "message" || !message.messageRevision)
    throw Error("Refresh the inbox before creating a linked task.");
  return {
    kind: "task",
    title: "",
    notes: "",
    due: "",
    project: message.project || "",
    priority: "Normal",
    link: {
      message: message.id,
      revision: message.messageRevision,
      request: crypto.randomUUID(),
      archive: true,
    },
  };
}
export function linkedPayload(draft: DraftRecord) {
  const { link, privacyChange, title, notes, project, due, priority } = draft;
  if (!link || !privacyChange)
    throw Error("Review the task and assistant access.");
  return {
    ...link,
    mode: privacyChange.mode,
    parent: privacyChange.parent,
    confirmation: privacyChange.confirmation,
    task: { title, notes, project, due, priority },
  };
}
