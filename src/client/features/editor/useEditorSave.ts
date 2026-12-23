import { linkedPayload } from "./linkedTask.ts";
import { useState } from "react";
import { accessChoice } from "./AccessField.tsx";
import { apiFetch } from "../../api/client.ts";
import type {
  OrbitRecord,
  DraftRecord,
  AccessPreview,
} from "../../../shared/contracts.ts";
export function useEditorSave(
  draft: DraftRecord | null,
  projects: OrbitRecord[],
  onSave: (draft: DraftRecord) => Promise<boolean | void> | boolean | void,
) {
  const [saving, setSaving] = useState(false);
  const [review, setReview] = useState<{
    preview: AccessPreview;
    payload: DraftRecord;
  } | null>(null);
  const [localError, setLocalError] = useState("");

  async function submit() {
    if (!draft || saving || review) return;
    setSaving(true);
    setLocalError("");
    try {
      if (draft.kind === "message") {
        await onSave(draft);
        return;
      }
      const { privacyChange, expansion } = accessChoice(draft, projects);
      const payload = { ...draft, privacyChange };
      if (expansion && (draft.id || draft.link)) {
        const preview = await apiFetch<AccessPreview>(
          draft.link
            ? "inbox/tasks/preview"
            : "privacy/preview/" + encodeURIComponent(draft.id || ""),
          "POST",
          draft.link ? linkedPayload(payload) : payload,
        );
        setReview({ preview, payload });
      } else await onSave(payload);
    } catch (error) {
      setLocalError(
        error instanceof Error ? error.message : "Unable to check privacy.",
      );
    } finally {
      setSaving(false);
    }
  }
  async function confirm() {
    if (!review?.payload.privacyChange || saving) return;
    setReview(null);
    setSaving(true);
    try {
      await onSave({
        ...review.payload,
        privacyChange: {
          ...review.payload.privacyChange,
          confirmation: review.preview.revision,
        },
      });
    } finally {
      setSaving(false);
    }
  }

  return {
    saving,
    setSaving,
    review,
    setReview,
    localError,
    setLocalError,
    submit,
    confirm,
  };
}
