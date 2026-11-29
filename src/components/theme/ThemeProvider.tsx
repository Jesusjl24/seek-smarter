import { ThemeProvider as NextThemesProvider } from "next-themes";
import { useUiSettings } from "@/hooks/useUserSettings";
import { themeById } from "@/theme/themes";

/**
 * next-themes still owns the light/dark class (toasts and `dark:` utilities read it),
 * but the mode is forced from the chosen Seek Smarter theme so the two never disagree.
 */
export function ThemeProvider({ children, ...props }: React.ComponentProps<typeof NextThemesProvider>) {
  const { theme } = useUiSettings();
  return (
    <NextThemesProvider {...props} forcedTheme={themeById(theme).mode}>
      {children}
    </NextThemesProvider>
  );
}
