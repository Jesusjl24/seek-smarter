import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUserSettings } from "@/hooks/useUserSettings";
import { themeById } from "@/theme/themes";

/** Quick switch between the default light and dark themes. The full choice lives in Personalization. */
export function ThemeToggle() {
  const { settings, update } = useUserSettings();
  const dark = themeById(settings.theme).mode === "dark";
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => update({ theme: dark ? "morning-linen" : "midnight-studio" })}
      className="h-8 w-8"
      aria-label={dark ? "Switch to a light theme" : "Switch to a dark theme"}
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}
