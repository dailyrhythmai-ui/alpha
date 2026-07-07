/**
 * Public API for the `main` feature — Aria, the daily companion agent.
 * Owns the main-agent manifest + client tool surface; no UI cards (Aria
 * lives in the global ActiveAgent shell, not a feature card).
 */
export { manifest as mainAgentManifest } from "./agent/manifest";
export { useMainAgentTools } from "./agent/useAgentTools";
