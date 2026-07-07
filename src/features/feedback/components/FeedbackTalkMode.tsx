import { TalkShell } from "@/components/agents/TalkShell";
import { AgentQuickActions } from "@/components/agents/AgentQuickActions";

interface FeedbackTalkModeProps {
  onSwitchMode: () => void;
}

export function FeedbackTalkMode({ onSwitchMode }: FeedbackTalkModeProps) {
  return (
    <TalkShell
      agentKey="feedback_agent"
      mode="voice"
      footerSlot={
        <AgentQuickActions
          agentKey="feedback_agent"
          mode="voice"
          onToggleMode={onSwitchMode}
          showExtras
        />
      }
    />
  );
}
