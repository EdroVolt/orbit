const page = globalThis.document;
const sharing = globalThis.location.pathname === "/share";
page.querySelector("form").onsubmit = (e) => {
  e.preventDefault();
  const field = page.querySelector("input");
  const status = page.querySelector("[role=status]");
  if (field.value.trim().length > 500) {
    status.textContent = "Shorten the task to 500 characters before saving.";
    return;
  }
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
    if (sharing) {
      field.defaultValue = "";
      globalThis.location.replace("/");
      return;
    }
    status.textContent = "Saved. Reopen Orbit online to sync.";
  } catch {
    status.textContent = "Storage unavailable. Copy the task before leaving.";
  }
};
page.querySelector("a").onclick = (e) => {
  if (sharing) {
    e.preventDefault();
    globalThis.location.replace("/");
    return;
  }
  if (page.querySelector("input").value.trim()) {
    e.preventDefault();
    page.querySelector("[role=status]").textContent =
      "Save or clear the task before retrying.";
  }
};
globalThis.addEventListener("online", () => {
  if (!sharing && !page.querySelector("input").value.trim())
    globalThis.location.assign("/");
});
