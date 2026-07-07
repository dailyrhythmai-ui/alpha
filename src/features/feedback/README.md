# feedback feature

## Independence contract

The feedback module runs independently of all other feature modules
(progress, analytics, onboarding) once onboarding is complete.

- **Required surface flag**: `feedback_page`
- **Required DB table**: `public.user_feedback`
- **Required agent binding (optional)**: `feedback_agent` (Anna). Feedback
  works without the agent, text submission is the baseline path.
- **Onboarding**: Onboarding remains the global gate at the routing layer.
  Once a user has completed onboarding, feedback functions normally even if
  the progress and analytics surfaces are disabled.
- **Cross-feature imports**: None. Feedback must not import runtime code
  from `@/features/progress`, `@/features/analytics`, or
  `@/features/onboarding`. Shared primitives live in `@/shared/types/*`.
