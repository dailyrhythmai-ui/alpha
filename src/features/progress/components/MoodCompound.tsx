import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { FeelingPicker } from "./FeelingPicker";
import type { JsonValue, QuestionPlanItem } from "@/shared/types/questions";

interface MoodCompoundProps {
  statusQuestion: QuestionPlanItem;
  tagsQuestion: QuestionPlanItem | null;
  statusValue: string | null;
  tagsValue: string[];
  onStatusChange: (next: string | null) => void | Promise<void>;
  onTagsChange: (next: string[]) => void | Promise<void>;
}

export function MoodCompound({
  statusQuestion,
  tagsQuestion,
  statusValue,
  tagsValue,
  onStatusChange,
  onTagsChange,
}: MoodCompoundProps) {
  const tagOptions = tagsQuestion?.options ?? [];

  return (
    <div className="space-y-3">
      <FeelingPicker
        questionKey={statusQuestion.key}
        options={statusQuestion.options ?? []}
        value={statusValue}
        onChange={(next) => void onStatusChange(next)}
      />
      <AnimatePresence initial={false}>
        {statusValue && tagOptions.length > 0 ? (
          <motion.div
            key="mood-tags"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="flex flex-wrap gap-2 pt-1">
              {tagOptions.map((opt) => {
                const selected = tagsValue.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      const next = selected
                        ? tagsValue.filter((v) => v !== opt.value)
                        : [...tagsValue, opt.value];
                      void onTagsChange(next);
                    }}
                    aria-pressed={selected}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all active:scale-[0.95]",
                      selected
                        ? "border border-primary/30 bg-primary/15 text-primary ring-1 ring-primary/20"
                        : "border border-border/30 bg-transparent text-muted-foreground hover:border-primary/20",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** Helper coercion exported for SectionPanel. */
export function asStringArray(v: JsonValue): string[] {
  return Array.isArray(v) ? v.map(String) : [];
}
