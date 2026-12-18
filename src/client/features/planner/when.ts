export const when = (t?: string) => {
  if (!t) return "";
  const parsed = new Date(t);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
};
