export function EmptyAnalyticsCard({ title, hint }: { title: string; hint: string }) {
  return (
    <article className="rounded-2xl border border-dashed border-border/50 bg-card/30 p-5 text-center backdrop-blur-xl">
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </article>
  );
}
