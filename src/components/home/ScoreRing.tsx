import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const R = 52;
const C = 2 * Math.PI * R;

/** Circular score that animates from 0 to its value. Ungraded jobs show a dashed ring. */
export function ScoreRing({ score, size = 64, label, className }: { score: number | null; size?: number; label?: string; className?: string }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(score ?? 0));
    return () => cancelAnimationFrame(id);
  }, [score]);
  const tone = score === null ? "text-muted-foreground" : score >= 80 ? "text-primary" : score >= 65 ? "text-info" : "text-muted-foreground";
  return (
    <div className={cn("relative shrink-0", className)} style={{ width: size, height: size }} role="img" aria-label={score === null ? "Not graded yet" : `Fit score ${score} out of 100`}>
      <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r={R} fill="none" className="stroke-muted" strokeWidth="11" strokeDasharray={score === null ? "6 8" : undefined} />
        {score !== null && (
          <circle
            cx="60" cy="60" r={R} fill="none" strokeWidth="11" strokeLinecap="round"
            className={cn("stroke-current transition-[stroke-dasharray] duration-700 ease-out motion-reduce:transition-none", tone)}
            strokeDasharray={`${(shown / 100) * C} ${C}`}
            transform="rotate(-90 60 60)"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="font-heading font-bold" style={{ fontSize: size * 0.28 }}>{score ?? "–"}</span>
        {label && size >= 80 && <span className="mt-1 text-[11px] text-muted-foreground">{label}</span>}
      </div>
    </div>
  );
}
