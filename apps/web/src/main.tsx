import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import { resumeSession } from "./net/actions";
import "./styles.css";

// Rejoin with the session saved in this tab (e.g. after a refresh) before the first render.
resumeSession();

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
