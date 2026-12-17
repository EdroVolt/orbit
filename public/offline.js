const page = globalThis.document;
page.querySelector("form").onsubmit = (e) => {
  e.preventDefault();
  const field = page.querySelector("input");
  const status = page.querySelector("[role=status]");
  if (!field.value.trim()) {
    status.textContent = "Enter a task title.";
    return;
  }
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
page.querySelector("a").onclick = (e) => {
  if (page.querySelector("input").value.trim()) {
    e.preventDefault();
    page.querySelector("[role=status]").textContent =
      "Save or clear the task before retrying.";
  }
};
globalThis.addEventListener("online", () => {
  if (!page.querySelector("input").value.trim())
    globalThis.location.assign("/");
});
