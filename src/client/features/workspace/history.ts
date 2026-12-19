import type { OrbitRecord } from "../../lib/ui.ts";

const normalize = (text: string) =>
  text.normalize("NFKC").toLowerCase().toUpperCase();
export const author = (item: OrbitRecord) => item.source?.trim() || "You";

export function historyResults(
  records: OrbitRecord[],
  query: string,
  project: string | null,
  source: string,
) {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return records.filter((item) => {
    if (project !== null && (item.project || "") !== project) return false;
    if (source && author(item) !== source) return false;
    if (!words.length) return true;
    const text = normalize(item.title + " " + (item.notes ?? ""));
    return words.every((word) => text.includes(word));
  });
}
