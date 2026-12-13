import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BibleSite } from "./components/bibleSite/BibleSite";
import "./components/bibleSite/bibleSite.css";

// astarinus.com/bible/: only the Bible, one card at a time, with the soundtrack underneath.
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BibleSite />
  </StrictMode>,
);
