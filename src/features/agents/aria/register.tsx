/**
 * Aria (main_agent) — agent registration.
 *
 * Aria's only global surface today is the floating action button
 * (`FloatingAgentPill`). It is registered here as a global mount; the
 * app root renders `<GlobalMounts />` and per-agent gating (via
 * `useEnabledAgents`) hides the pill automatically when `main_agent`
 * is disabled.
 */
import { registerGlobalMount } from "@/modules/agents/global-mount-registry";
import { FloatingAgentPill } from "@/components/agents/FloatingAgentPill";

export function registerAriaAgent(): void {
  registerGlobalMount({
    id: "aria-fab",
    agentKey: "main_agent",
    order: 10,
    Render: () => <FloatingAgentPill />,
  });
}