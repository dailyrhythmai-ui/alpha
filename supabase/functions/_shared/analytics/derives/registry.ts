// Canonical registry of per-agent per-day derivations.
//
// To add a new agent derive:
//   1. Copy `wellbeing.ts` as `<agent>.ts`, fill in `compute()` so it returns
//      `{ metrics, formula_version, tone_logs }` for one (user, log_date).
//   2. Import it here and append to `AGENT_DERIVES`. No other changes — the
//      generic `runner.ts` handles candidate days, bulk-loading inputs,
//      `agent_daily_metrics` upserts, and tone-log writes back to
//      `progress_logs` (which are then picked up by the normal normalizer).
import type { AgentDeriveEntry } from "./types.ts";
import { WELLBEING_DERIVE } from "./wellbeing.ts";

export const AGENT_DERIVES: AgentDeriveEntry[] = [WELLBEING_DERIVE];