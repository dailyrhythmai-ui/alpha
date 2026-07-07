import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/admin/questions")({
  component: () => (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-semibold">Question editor</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Coming soon. Will allow org admins to edit onboarding questions, options, and visibility
        rules directly against the question_definitions / question_options tables.
      </p>
    </div>
  ),
});
