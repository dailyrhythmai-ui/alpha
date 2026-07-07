import { TalkShell } from "@/components/agents/TalkShell";
import { AgentQuickActions } from "@/components/agents/AgentQuickActions";

interface FeedbackTypeModeProps {
  onSwitchMode: () => void;
}

export function FeedbackTypeMode({ onSwitchMode }: FeedbackTypeModeProps) {
  return (
    <TalkShell
      agentKey="feedback_agent"
      mode="text"
      footerSlot={
        <AgentQuickActions
          agentKey="feedback_agent"
          mode="text"
          onToggleMode={onSwitchMode}
          showExtras
        />
      }
    />
  );
}
