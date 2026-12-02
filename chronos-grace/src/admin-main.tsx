import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import { AdminApp } from "./components/admin/AdminApp";
import "./index.css";

// The admin portal's own page (astarinus.com/admin/), so it can be its own Home Screen app.
registerSW({ immediate: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AdminApp />
  </StrictMode>,
);
