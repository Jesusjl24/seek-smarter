import type { HomeData } from "@/lib/api/home";

export function greetingFor(date: Date) {
  const h = date.getHours();
  return h < 5 ? "Good evening" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function headlineFor(data: HomeData, visibleTop: number, tone: "warm" | "direct") {
  if (!data.matches.length) return tone === "direct" ? "No roles collected yet." : "Let's find your first roles.";
  if (!data.has_resume) return `${data.matches.length} role${data.matches.length === 1 ? " is" : "s are"} waiting for your resume.`;
  if (visibleTop) return tone === "direct" ? `${visibleTop} strong match${visibleTop === 1 ? "" : "es"}.` : `${visibleTop} strong role${visibleTop === 1 ? " is" : "s are"} waiting for you.`;
  return tone === "direct" ? "No strong matches right now." : "No standout roles today. Your radar is still watching.";
}
