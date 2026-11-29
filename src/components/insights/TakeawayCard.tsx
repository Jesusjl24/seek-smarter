import { Bookmark, BookmarkCheck, Building2, MessageCircle, Sparkles, TrendingUp, Wallet, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Takeaway } from "@/lib/api/insights";

const KIND_ICON = { salary: Wallet, demand: TrendingUp, skills: Wrench, employers: Building2 };

export function TakeawayCard({ t, saved, onToggle, onDiscuss }: { t: Takeaway; saved: boolean; onToggle: () => void; onDiscuss: () => void }) {
  const Icon = KIND_ICON[t.kind] ?? Sparkles;
  return (
    <article className="flex flex-col gap-3 rounded-2xl border bg-card p-4 animate-in fade-in-0 slide-in-from-bottom-1" data-testid="takeaway">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-assistant-soft text-assistant"><Icon className="h-4 w-4" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold leading-snug">{t.title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{t.body}</p>
        </div>
      </div>
      <div className="mt-auto flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" onClick={onToggle} aria-pressed={saved} className="min-h-9">
          {saved ? <BookmarkCheck className="mr-1 h-4 w-4 text-primary" aria-hidden="true" /> : <Bookmark className="mr-1 h-4 w-4" aria-hidden="true" />}
          {saved ? "Saved" : "Save"}
        </Button>
        <Button size="sm" variant="outline" onClick={onDiscuss} className="min-h-9">
          <MessageCircle className="mr-1 h-4 w-4" aria-hidden="true" />Discuss with Agent
        </Button>
      </div>
    </article>
  );
}
