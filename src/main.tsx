import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { applyTheme } from "./theme";
import { initPlatform } from "./reminders";
import "./styles.css";

applyTheme();
initPlatform();
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
