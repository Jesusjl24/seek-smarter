import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { applyStoredUiSettings } from "./theme/settingsStore";

// Paint the saved theme before the first render so there is no flash.
applyStoredUiSettings();

createRoot(document.getElementById("root")!).render(<App />);
