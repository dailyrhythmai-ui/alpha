# progress feature

## Independence contract

The progress module runs independently of feedback, analytics, and the
onboarding feature module (onboarding is still a global routing gate).

- **Required surface flag**: `progress_page`
- **Required DB tables**: `public.progress_logs`, `public.question_sets`,
  `public.question_set_items`, `public.question_definitions`,
  `public.question_options`
- **Required agent binding (optional)**: progress agent. Progress page
  works without it; the agent only enriches the surface.
- **Onboarding**: Onboarding remains the global gate. After onboarding is
  complete, progress functions normally even if feedback or analytics are
  disabled.
- **Shared types**: Imports `JsonValue`, `QuestionPlanItem`, and
  `SurfaceQuestion` from `@/shared/types/questions`. It does NOT import
  from `@/features/onboarding/*`.
