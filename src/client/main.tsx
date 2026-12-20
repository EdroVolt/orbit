import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import "@fontsource-variable/inter";
import "./styles/style.css";
import "./styles/planner.css";
import "./styles/today.css";
import "./styles/details.css";
import "./styles/sidebar.css";
import "./styles/mobile.css";
import { createOrbitQueryClient } from "./api/queries.ts";
import { resolveLegacyHash } from "./lib/ui.ts";
import { createOrbitRouter } from "./router.tsx";

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {
    /* Offline capture service worker registration is best-effort. */
  });
}

const queryClient = createOrbitQueryClient();
const router = createOrbitRouter();

window.addEventListener("hashchange", () => {
  const mapped = resolveLegacyHash(window.location.hash);
  if (!mapped) return;
  void router.navigate({
    to: mapped.path as never,
    search: (mapped.oauth ? { oauth: mapped.oauth } : {}) as never,
    replace: true,
  });
});

const container = document.getElementById("root");
if (container) {
  createRoot(container).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
}
