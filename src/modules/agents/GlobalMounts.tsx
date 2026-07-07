/**
 * <GlobalMounts /> — renders every agent-contributed global mount.
 *
 * Each entry is gated by `useEnabledAgents`: while the enabled list is
 * loading the mount is hidden (avoids flashing a disabled FAB), and
 * once loaded only mounts whose `agentKey` is active render.
 *
 * Mounted once at the app root (see `src/routes/__root.tsx`).
 */
import { useMemo } from "react";
import { getGlobalMounts } from "./global-mount-registry";
import { useEnabledAgents } from "./useEnabledAgents";

export function GlobalMounts() {
  const { enabledAgents } = useEnabledAgents();
  const mounts = useMemo(() => getGlobalMounts(), []);

  if (!enabledAgents) return null;

  return (
    <>
      {mounts.map((m) => {
        if (!enabledAgents.has(m.agentKey)) return null;
        const Render = m.Render;
        return (
          <span key={m.id} style={{ display: "contents" }}>
            <Render />
          </span>
        );
      })}
    </>
  );
}