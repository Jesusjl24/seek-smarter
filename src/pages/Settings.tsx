import { useEffect, useState } from "react";
import { PreferencesForm } from "@/components/preferences/PreferencesForm";
import { fetchPreferences, savePreferences } from "@/lib/api/preferences";
import {
  EMPTY_PREFERENCES,
  type CandidatePreferences,
} from "@/types/preferences";
import { useToast } from "@/hooks/use-toast";
import { isGuest } from "@/lib/guest";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { runSavedSearchesNow } from "@/lib/api/pipeline";
import { apiGet, apiPut } from "@/lib/api/client";
import { LearnedPreferencesPanel } from "@/components/preferences/LearnedPreferencesPanel";
import { SavedSearchesPanel } from "@/components/search/SavedSearchesPanel";
import { PersonalizationStudio } from "@/components/me/PersonalizationStudio";
import { SourcesPanel } from "@/components/me/SourcesPanel";
import { AgentHub } from "@/components/me/AgentHub";

const Settings = () => {
  const [prefs, setPrefs] = useState<CandidatePreferences>(EMPTY_PREFERENCES);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const [schedule, setSchedule] = useState({
    pipeline_cron: "0 6 * * *",
    pipeline_timezone: "Australia/Sydney",
  });
  const [running, setRunning] = useState(false);

  useEffect(() => {
    fetchPreferences()
      .then(setPrefs)
      .catch((e) => {
        console.error(e);
        toast({
          title: "Could not load your career profile",
          description: e instanceof Error ? e.message : undefined,
          variant: "destructive",
        });
      })
      .finally(() => setLoading(false));
  }, [toast]);
  useEffect(() => {
    if (!isGuest())
      apiGet<typeof schedule>("/api/settings/schedule")
        .then(setSchedule)
        .catch(console.error);
  }, []);

  const errorToast = (title: string, e: unknown) =>
    toast({
      title,
      description: e instanceof Error ? e.message : "Please try again.",
      variant: "destructive",
    });

  const saveSchedule = async () => {
    try {
      await apiPut("/api/settings/schedule", schedule);
      toast({ title: "Schedule saved" });
    } catch (e) {
      errorToast("Could not save the schedule", e);
    }
  };

  const runNow = async () => {
    setRunning(true);
    try {
      await runSavedSearchesNow();
      toast({
        title: "Briefing run complete",
        description: "Open Briefing to see the results.",
      });
    } catch (e) {
      errorToast("The briefing run did not finish", e);
    } finally {
      setRunning(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await savePreferences(prefs);
      setPrefs(saved);
      toast({
        title: "Career profile saved",
        description: isGuest()
          ? "Stored locally for this demo session."
          : "Scoring and document generation will use these preferences.",
      });
    } catch (e) {
      toast({
        title: "Save failed",
        description: e instanceof Error ? e.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold mb-1">Career profile</h1>
        <p className="text-muted-foreground">
          Goals, constraints, and the score policy the assistant applies to
          every role.
        </p>
      </div>
      <PersonalizationStudio />
      <LearnedPreferencesPanel />
      <PreferencesForm
        value={prefs}
        onChange={setPrefs}
        onSave={handleSave}
        saving={saving}
      />
      {!isGuest() && <SavedSearchesPanel />}
      {!isGuest() && <SourcesPanel />}
      {!isGuest() && <AgentHub />}
      {!isGuest() && (
        <section className="space-y-4 rounded-lg border p-4">
          <div>
            <h2 className="font-semibold">Daily briefing schedule</h2>
            <p className="text-sm text-muted-foreground">
              Saved searches run automatically at this time. Changes apply
              immediately.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              aria-label="Cron expression"
              value={schedule.pipeline_cron}
              onChange={(e) =>
                setSchedule({ ...schedule, pipeline_cron: e.target.value })
              }
            />
            <Input
              aria-label="Timezone"
              value={schedule.pipeline_timezone}
              onChange={(e) =>
                setSchedule({ ...schedule, pipeline_timezone: e.target.value })
              }
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={saveSchedule}
            >
              Save schedule
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={running}
              onClick={runNow}
            >
              {running ? "Running…" : "Run now"}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
};

export default Settings;
