import { useCallback, useState, useSyncExternalStore } from "react";
import { apiPut } from "@/lib/api/client";
import { isGuest } from "@/lib/guest";
import { uiSettingsStore, type UiSettings } from "@/theme/settingsStore";

/** Current UI settings (theme, density, tone, radar). Updates instantly. */
export function useUiSettings() {
  return useSyncExternalStore(uiSettingsStore.subscribe, uiSettingsStore.get, uiSettingsStore.get);
}

/**
 * Loads the signed-in user's settings from the server once, and returns an
 * updater that applies changes immediately and saves them in the background.
 * Guests keep settings in this browser only.
 */
export function useUserSettings() {
  const settings = useUiSettings();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = useCallback(async (patch: Partial<UiSettings>) => {
    const previous = uiSettingsStore.get();
    uiSettingsStore.set(patch);
    setError(null);
    if (isGuest()) return;
    setSaving(true);
    try {
      uiSettingsStore.set(await apiPut<UiSettings>("/api/user-settings", patch));
    } catch (e) {
      uiSettingsStore.set(previous);
      setError(e instanceof Error ? e.message : "Could not save your settings");
    } finally {
      setSaving(false);
    }
  }, []);

  return { settings, update, saving, error };
}
