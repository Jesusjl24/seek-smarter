import { useEffect, useRef } from "react";
import { apiGet } from "@/lib/api/client";
import { isGuest } from "@/lib/guest";
import { useAuth } from "@/hooks/useAuth";
import { uiSettingsStore, type UiSettings } from "@/theme/settingsStore";

/** Mount once inside AuthProvider: pulls the account's saved settings after sign-in. */
export function UserSettingsSync() {
  const { user } = useAuth();
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    const id = user?.id ?? null;
    if (!id || isGuest() || loadedFor.current === id) return;
    loadedFor.current = id;
    apiGet<UiSettings & { updated_at: string | null }>("/api/user-settings")
      .then((saved) => {
        // An account that never saved settings keeps whatever this browser already shows.
        if (saved.updated_at) uiSettingsStore.set(saved);
      })
      .catch(() => {
        /* offline or signed out: keep the cached look */
      });
  }, [user?.id]);
  return null;
}
