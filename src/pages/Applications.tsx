import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { BellRing, CalendarClock, ChevronDown, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SeekLink } from "@/components/jobs/SeekLink";
import { useToast } from "@/hooks/use-toast";
import { useLayoutContext } from "@/components/layout/MainLayout";
import { isGuest } from "@/lib/guest";
import {
  addApplicationNote,
  fetchApplicationEvents,
  fetchJobsByStatus,
  markFollowUpDone,
  updateJobStatus,
  updateJobTracking,
  type ApplicationEvent,
} from "@/lib/api/jobs";
import type { JobWithMatch, PipelineStatus } from "@/types/job";
import { ACTIVE, CLOSED, groupApplications, todayIso } from "@/lib/applications";

const STAGES: Array<{ value: PipelineStatus; label: string }> = [
  { value: "applied", label: "Applied" },
  { value: "screening", label: "Screening" },
  { value: "interview", label: "Interview" },
  { value: "final_interview", label: "Final interview" },
  { value: "offer", label: "Offer" },
  { value: "rejected", label: "Rejected" },
  { value: "withdrawn", label: "Withdrawn" },
  { value: "shortlist", label: "Back to shortlist" },
];

const eventLabel: Record<string, string> = {
  status_change: "Stage",
  note: "Note",
  followed_up: "Followed up",
  follow_up_scheduled: "Follow-up",
};

function Timeline({ jobId, guest }: { jobId: string; guest: boolean }) {
  const { toast } = useToast();
  const [events, setEvents] = useState<ApplicationEvent[] | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (guest) return setEvents([]);
    fetchApplicationEvents(jobId).then(setEvents).catch(() => setEvents([]));
  }, [jobId, guest]);
  const save = async () => {
    try {
      setEvents(await addApplicationNote(jobId, note));
      setNote("");
    } catch (e) {
      toast({ title: "Could not save note", description: e instanceof Error ? e.message : undefined, variant: "destructive" });
    }
  };
  if (events === null) return <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />;
  return (
    <div className="space-y-3">
      {!guest && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Textarea aria-label="Add a note" rows={2} placeholder="Add a note, e.g. who you spoke to or what they asked" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button size="sm" variant="outline" className="sm:self-start" disabled={!note.trim()} onClick={save}>
            Add note
          </Button>
        </div>
      )}
      {events.length ? (
        <ol className="space-y-2 border-l pl-4">
          {events.map((e) => (
            <li key={e.id} className="text-sm">
              <span className="text-xs text-muted-foreground">
                {new Date(e.created_at).toLocaleDateString("en-AU", { day: "numeric", month: "short" })} · {eventLabel[e.event_type] || e.event_type}
              </span>
              <p>{e.note}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">No history yet.</p>
      )}
    </div>
  );
}

function ApplicationRow({ job, today, onChanged, guest }: { job: JobWithMatch; today: string; onChanged: () => void; guest: boolean }) {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const overdue = !!job.follow_up_at && job.follow_up_at <= today && ACTIVE.includes(job.pipeline_status);
  const run = async (action: () => Promise<unknown>, success?: string) => {
    setBusy(true);
    try {
      await action();
      if (success) toast({ title: success });
      onChanged();
    } catch (e) {
      toast({ title: "Could not update this application", description: e instanceof Error ? e.message : undefined, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="rounded-lg border p-4" data-testid="application-row">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{job.title}</p>
          <p className="text-sm text-muted-foreground">
            {job.company}
            {job.location ? ` · ${job.location}` : ""}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-sm">
            <SeekLink job={job} />
            <Link className="text-primary hover:underline" to={`/run/jobs/${job.id}`}>
              Why it was picked
            </Link>
          </div>
        </div>
        <Select value={job.pipeline_status} disabled={busy} onValueChange={(value) => run(() => updateJobStatus(job.id, value as PipelineStatus), "Stage updated")}>
          <SelectTrigger className="w-44" aria-label={`Stage for ${job.title}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STAGES.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {guest ? (
        <p className="mt-3 text-sm text-muted-foreground">Sign in to track applied dates and follow-ups.</p>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block text-muted-foreground">Applied on</span>
            <Input type="date" value={job.applied_at || ""} max={today} onChange={(e) => run(() => updateJobTracking(job.id, { applied_at: e.target.value || null }))} />
          </label>
          {ACTIVE.includes(job.pipeline_status) && (
            <label className="text-sm">
              <span className="mb-1 flex items-center gap-2 text-muted-foreground">
                Follow up on {overdue && <Badge variant="destructive">Due</Badge>}
              </span>
              <Input type="date" value={job.follow_up_at || ""} onChange={(e) => run(() => updateJobTracking(job.id, { follow_up_at: e.target.value || null }), "Follow-up date saved")} />
            </label>
          )}
        </div>
      )}
      {overdue && !guest && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={() => run(() => markFollowUpDone(job.id), "Marked as followed up. Next follow-up in a week.")}>
            I followed up
          </Button>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => markFollowUpDone(job.id, { next_follow_up_at: null }), "Follow-up cleared")}>
            No more follow-ups
          </Button>
        </div>
      )}
      <Collapsible className="mt-3">
        <CollapsibleTrigger className="flex min-h-11 items-center gap-1 text-sm font-medium text-primary">
          History and notes <ChevronDown className="h-4 w-4" />
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-2">
          <Timeline jobId={job.id} guest={guest} />
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

export default function Applications() {
  const { refreshCounts } = useLayoutContext();
  const guest = isGuest();
  const [jobs, setJobs] = useState<JobWithMatch[] | null>(null);
  const today = todayIso();
  const load = useCallback(async () => {
    try {
      setJobs(await fetchJobsByStatus([...ACTIVE, ...CLOSED]));
    } catch {
      setJobs([]);
    }
    refreshCounts?.();
  }, [refreshCounts]);
  useEffect(() => {
    load();
  }, [load]);
  const groups = useMemo(() => groupApplications(jobs || [], today), [jobs, today]);

  if (jobs === null)
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );

  const section = (title: string, icon: ReactNode, items: JobWithMatch[], empty: string) => (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        {icon}
        {title} <span className="text-sm font-normal text-muted-foreground">({items.length})</span>
      </h2>
      {items.length ? (
        <ul className="space-y-3">
          {items.map((job) => (
            <ApplicationRow key={job.id} job={job} today={today} onChanged={load} guest={guest} />
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">{empty}</p>
      )}
    </section>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-8 pb-10">
      <header>
        <h1 className="text-2xl font-bold">Applications</h1>
        <p className="mt-1 text-muted-foreground">
          Roles you have applied to. Moving a job to Applied records today’s date and sets a follow-up a week later. Seek Smarter never applies for you.
        </p>
      </header>
      {section("Follow up today", <BellRing className="h-5 w-5 text-primary" />, groups.due, "Nothing to chase today.")}
      {section("In progress", <CalendarClock className="h-5 w-5 text-muted-foreground" />, groups.inProgress, "No applications in progress. When you apply to a role, set it to Applied from the Shortlist or the briefing.")}
      <Collapsible>
        <CollapsibleTrigger className="flex min-h-11 w-full items-center justify-between border-b text-left font-semibold">
          Closed ({groups.closed.length})
          <ChevronDown className="h-4 w-4" />
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-3 pt-3">
          {groups.closed.length ? (
            <ul className="space-y-3">
              {groups.closed.map((job) => (
                <ApplicationRow key={job.id} job={job} today={today} onChanged={load} guest={guest} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No closed applications.</p>
          )}
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
