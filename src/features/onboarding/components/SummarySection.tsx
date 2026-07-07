import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Briefcase,
  ChevronDown,
  Heart,
  Moon,
  Settings,
  Sun,
  User,
  type LucideIcon,
} from "lucide-react";
import type { OnboardingQuestion } from "../types";

const sectionIcons: Record<string, LucideIcon> = {
  Identity: User,
  "Wake Up": Sun,
  Work: Briefcase,
  Wellness: Heart,
  "Wind Down": Moon,
  Checkins: Bell,
  Settings,
  "About you": User,
};

function summarize(fields: OnboardingQuestion[], answers: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const f of fields) {
    const val = answers[f.field];
    if (val === undefined || val === null || val === "") continue;
    if (f.inputType === "toggle") {
      if (val === true) parts.push(f.question.replace(/\?$/, "").trim());
    } else if (f.inputType === "select" && f.options) {
      const opt = f.options.find((o) => o.value === val);
      if (opt) parts.push(opt.label);
    } else if (f.inputType === "multi-select" && Array.isArray(val))
      parts.push(`${val.length} selected`);
    else parts.push(String(val));
  }
  return parts.slice(0, 3).join(" · ") || "Not set";
}

export function SummarySection({
  name,
  fields,
  answers,
  children,
  defaultOpen = false,
}: {
  name: string;
  fields: OnboardingQuestion[];
  answers: Record<string, unknown>;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const Icon = sectionIcons[name] || Settings;
  const summary = summarize(fields, answers);
  return (
    <div className="overflow-hidden rounded-2xl bg-card/60 backdrop-blur-xl">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors active:bg-card/80 touch-manipulation"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[hsl(200,80%,55%)]/10">
          <Icon className="h-4 w-4 text-[hsl(200,80%,55%)]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">{name}</p>
          {!open && <p className="mt-0.5 truncate text-xs text-muted-foreground/60">{summary}</p>}
        </div>
        <motion.div
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.2 }}
          className="shrink-0"
        >
          <ChevronDown className="h-4 w-4 text-muted-foreground/40" />
        </motion.div>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="space-y-4 px-4 pb-4 pt-1">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
