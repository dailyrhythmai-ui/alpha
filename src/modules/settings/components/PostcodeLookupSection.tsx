import { useState } from "react";
import { MapPin, Search, X, Check, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { lookupPostcode } from "@/server/features/location.functions";
import { callAuthedServerFn } from "@/lib/server-fn-auth";

export function PostcodeLookupSection({
  label,
  postcode,
  location,
  onChange,
}: {
  label: "Home" | "Work";
  postcode?: string | null;
  location?: string | null;
  onChange: (data: { postcode: string | null; location: string | null }) => void;
}) {
  const [query, setQuery] = useState(postcode || location || "");
  const [lookingUp, setLookingUp] = useState(false);
  const [editableName, setEditableName] = useState<string | null>(null);
  const [foundName, setFoundName] = useState<string | null>(null);
  const [foundPostcode, setFoundPostcode] = useState<string | null>(null);

  async function handleLookup() {
    if (!query.trim()) return toast.error(`Enter a ${label.toLowerCase()} postcode or location.`);
    setLookingUp(true);
    try {
      const result = await callAuthedServerFn(lookupPostcode, { data: { query } });
      if (!result) throw new Error("Please sign in again.");
      setQuery(result.postcode ?? query);
      setFoundName(result.placeName);
      setFoundPostcode(result.postcode);
      setEditableName(result.placeName);
      onChange({ postcode: result.postcode, location: result.placeName });
      toast.success(`${label} location found, edit the name if needed`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Location lookup failed.");
    } finally {
      setLookingUp(false);
    }
  }

  function confirmName() {
    const trimmed = (editableName ?? "").trim();
    if (!trimmed) return toast.error("Name cannot be empty.");
    onChange({ postcode: foundPostcode ?? postcode ?? null, location: trimmed });
    setFoundName(trimmed);
    toast.success(`${label} name updated`);
  }

  function clear() {
    setQuery("");
    setEditableName(null);
    setFoundName(null);
    setFoundPostcode(null);
    onChange({ postcode: null, location: null });
  }

  return (
    <div className="rounded-3xl border border-primary/20 bg-primary/10 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <MapPin className="h-4 w-4 text-primary" />
        {label} postcode
      </div>
      <div className="mt-3 flex gap-2">
        <Input
          className="h-12 rounded-2xl bg-background/70"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void handleLookup();
            }
          }}
          placeholder={label === "Home" ? "SW1A 1AA" : "EC2R 8AH"}
        />
        <button
          type="button"
          onClick={handleLookup}
          disabled={lookingUp}
          className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border/50 bg-card/70 text-foreground disabled:opacity-60"
          aria-label={`Look up ${label.toLowerCase()} location`}
        >
          <Search className="h-4 w-4" />
        </button>
      </div>
      {editableName !== null ? (
        <div className="mt-3 space-y-1.5">
          <label className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            <Pencil className="h-3 w-3" /> Area name
          </label>
          <div className="flex gap-2">
            <Input
              className="h-11 rounded-2xl bg-background/70"
              value={editableName}
              onChange={(e) => setEditableName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  confirmName();
                }
              }}
              placeholder="e.g. Mum's place"
            />
            <button
              type="button"
              onClick={confirmName}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-primary/30 bg-primary/15 text-primary"
              aria-label="Save area name"
            >
              <Check className="h-4 w-4" />
            </button>
          </div>
          {foundName && editableName === foundName ? (
            <p className="text-[11px] text-muted-foreground">
              Found near {foundPostcode ?? query.toUpperCase()}, edit if it's wrong.
            </p>
          ) : null}
        </div>
      ) : location || postcode ? (
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Saved: <span className="font-medium text-foreground">{location ?? "Location"}</span>
          {postcode ? ` (${postcode})` : ""}
        </p>
      ) : null}
      <button
        type="button"
        onClick={clear}
        className="mt-3 inline-flex h-9 items-center gap-2 rounded-full border border-border/50 bg-card/70 px-3 text-xs font-semibold text-muted-foreground"
      >
        <X className="h-3.5 w-3.5" />
        Clear {label.toLowerCase()}
      </button>
    </div>
  );
}
