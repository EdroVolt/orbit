import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import "@fontsource-variable/inter";
import "./styles/style.css";
import { createOrbitQueryClient } from "./api/queries.ts";
import { createOrbitRouter, normalizeLegacyHash } from "./router.tsx";

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {
    /* Offline capture service worker registration is best-effort. */
  });
}

const queryClient = createOrbitQueryClient();
const router = createOrbitRouter();

window.addEventListener("hashchange", () => {
  const before = window.location.hash;
  normalizeLegacyHash();
  if (window.location.hash !== before) {
    void router.invalidate();
  }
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
