import { useEffect } from "react";
import "./settings.css";

/** Marks the already built settings page. The sections stay outside this frame. */
export function SettingsScreen() {
  useEffect(() => {
    const root = document.getElementById("ws-settings-root");
    if (!root) return;
    root.dataset.stripeSettings = "1";
    return () => {
      delete root.dataset.stripeSettings;
    };
  }, []);
  return null;
}
