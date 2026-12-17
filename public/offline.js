const page = globalThis.document;
page.querySelector("form").onsubmit = (e) => {
  e.preventDefault();
  const field = page.querySelector("input");
  const status = page.querySelector("[role=status]");
  if (!field.value.trim()) return;
  try {
    globalThis.localStorage.setItem(
      "orbit.capture." + crypto.randomUUID(),
      field.value.trim(),
    );
    field.value = "";
    status.textContent = "Saved. Reopen Orbit online to sync.";
  } catch {
    status.textContent = "Storage unavailable. Copy the task before leaving.";
  }
};
globalThis.addEventListener("online", () => {
  if (!page.querySelector("input").value) globalThis.location.assign("/");
});
