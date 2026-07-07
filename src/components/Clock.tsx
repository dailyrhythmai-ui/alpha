import { useEffect, useState } from "react";
import { format } from "date-fns";

export function Clock({ className }: { className?: string }) {
  const [now, setNow] = useState(() => new Date());
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!mounted) return <span className={className}>{"\u00A0"}</span>;
  return <span className={className}>{format(now, "EEEE, d MMMM yyyy · HH:mm:ss")}</span>;
}

export function useGreeting() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);
  if (!mounted) return "\u00A0";
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}
