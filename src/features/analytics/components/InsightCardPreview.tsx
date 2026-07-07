// Empty-state preview of the InsightCard: shows the structure users will see
// once analytics_insights start being generated from their progress logs.

export function InsightCardPreview() {
  return (
    <article className="glass-card relative overflow-hidden rounded-2xl border border-dashed border-border/50 bg-card/40 p-5 backdrop-blur-xl">
      {/* "Preview" ribbon */}
      <div className="absolute right-3 top-3">
        <span className="rounded-full border border-border/40 bg-muted/70 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          Preview
        </span>
      </div>

      <div className="opacity-70">
        {/* Header */}
        <header className="flex items-center gap-2 text-sm font-semibold text-foreground/80">
          <span aria-hidden>🔍</span>
          <span>Discovery</span>
          <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-primary">
            Latest
          </span>
        </header>

        {/* Lead */}
        <p className="mt-3 text-sm font-medium leading-snug text-foreground/80">
          You sleep ~45 min later on days you skip your wind-down.
        </p>

        {/* Evidence */}
        <div className="mt-3 space-y-1.5 border-l-2 border-primary/30 pl-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground/70">On Monday, you said: </span>
            <span className="italic">"skipped wind-down, scrolled in bed"</span>
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground/70">On Wednesday, you said: </span>
            <span className="italic">"hit lights at 23:50, felt wired"</span>
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground/70">On Friday, you said: </span>
            <span className="italic">"long day, no wind-down"</span>
          </p>
        </div>

        {/* Why it matters */}
        <p className="mt-3 border-t border-border/40 pt-2 text-[11px] text-muted-foreground/80">
          <span className="font-medium text-foreground/70">Why this matters:</span> A consistent
          wind-down is your strongest lever for waking up on time tomorrow.
        </p>

        {/* Domain chips */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground/70">
          <span className="rounded-full bg-muted/60 px-2 py-0.5">progress · sleep</span>
          <span className="rounded-full bg-muted/60 px-2 py-0.5">evening</span>
        </div>
      </div>

      {/* Footer hint */}
      <p className="mt-4 rounded-xl border border-border/40 bg-background/60 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
        <span className="font-medium text-foreground/80">No insights yet.</span> Log a few more days
        in <span className="font-medium text-foreground/80">Progress</span>, then tap{" "}
        <span className="font-medium text-foreground/80">Recompute</span> above to generate your
        first one.
      </p>
    </article>
  );
}
