import { Link } from "react-router-dom";
import { CheckCircle2, Circle } from "lucide-react";
import type { SetupStatus } from "@/lib/api/briefings";

type Step = { done: boolean; label: string; hint: string; to?: string; cta?: string };

export function setupSteps(status: SetupStatus): Step[] {
  return [
    {
      done: status.has_resume,
      label: "Upload your resume",
      hint: "Grades, why-apply notes, and chance estimates all compare listings with your resume. Use Upload resume in the sidebar.",
    },
    {
      done: status.has_target_titles,
      label: "Name the roles you want",
      hint: "Add target titles, and a salary floor if you have one, so grading knows what good looks like.",
      to: "/settings",
      cta: "Open Career Profile",
    },
    {
      done: status.active_searches > 0,
      label: "Add a saved search",
      hint: "Each briefing runs your active saved searches on SEEK.",
      to: "/settings",
      cta: "Add a search",
    },
  ];
}

/** A short checklist of what is still missing before a briefing can be useful. Hidden once everything is done. */
export function SetupChecklist({ status }: { status: SetupStatus | null }) {
  if (!status) return null;
  const steps = setupSteps(status);
  const remaining = steps.filter((s) => !s.done).length;
  const serviceNotes = [
    !status.ai_configured && "AI grading is not configured on the server, so listings will not be graded.",
    !status.scraper_configured && "Firecrawl is not configured, so SEEK searches may be blocked.",
  ].filter(Boolean) as string[];
  if (!remaining && !serviceNotes.length) return null;
  return (
    <section className="rounded-lg border border-primary/30 bg-primary/5 p-4" data-testid="setup-checklist" aria-label="Getting started">
      <h2 className="font-semibold">
        {remaining ? `Getting started: ${remaining} step${remaining === 1 ? "" : "s"} left` : "Almost ready"}
      </h2>
      <ul className="mt-3 space-y-3">
        {steps.map((step) => (
          <li key={step.label} className="flex gap-3">
            {step.done ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-label="Done" />
            ) : (
              <Circle className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-label="To do" />
            )}
            <div className="text-sm">
              <p className={step.done ? "text-muted-foreground line-through" : "font-medium"}>{step.label}</p>
              {!step.done && (
                <p className="text-muted-foreground">
                  {step.hint}{" "}
                  {step.to && (
                    <Link className="font-medium text-primary hover:underline" to={step.to}>
                      {step.cta}
                    </Link>
                  )}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
      {serviceNotes.map((note) => (
        <p key={note} className="mt-3 text-xs text-muted-foreground">
          {note}
        </p>
      ))}
    </section>
  );
}

/** Plain-English wording for the common "every day at H:MM" and weekday schedules; otherwise the raw expression. */
export function describeCron(expression: string): string {
  const m = expression.trim().match(/^(\d{1,2}) (\d{1,2}) \* \* (\*|1-5)$/);
  if (!m) return `on the schedule ${expression}`;
  const minute = Number(m[1]),
    hour = Number(m[2]);
  const time = `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
  return `${m[3] === "1-5" ? "every weekday" : "every day"} at ${time}`;
}

export function scheduleSentence(status: SetupStatus | null): string {
  if (!status) return "Use Run now in Career Profile to create your first briefing.";
  if (status.schedule.paused)
    return "Scheduled runs are paused right now, so use Run now in Career Profile to create a briefing.";
  return `Briefings run ${describeCron(status.schedule.expression || "")} (${status.schedule.timezone}). You can also use Run now in Career Profile.`;
}
