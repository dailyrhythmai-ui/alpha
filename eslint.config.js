import js from "@eslint/js";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", ".output", ".vinxi"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  eslintPluginPrettier,
  {
    // Supabase Edge Functions run on Deno, not the browser/Node ESLint
    // pipeline. They use the untyped Supabase JS client and consume
    // external provider payloads (Twilio, ElevenLabs, Web Push) where
    // `any` / `@ts-expect-error` are intentional. These files already
    // carry `// deno-lint-ignore-file no-explicit-any`, and Deno's own
    // typecheck runs on deploy.
    files: ["supabase/functions/**/*.ts"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/ban-ts-comment": "off",
    },
  },
  {
    // Routes must not import pillar-agent cards directly. Pillar cards
    // (HabitHomeCard, HabitProgressCard, HabitAnalyticsCard, and the
    // equivalents for Wake / Wellbeing / Meditation) are wired through
    // the agent registries in `src/modules/agents/` and
    // `src/modules/analytics/`. Adding a new pillar agent should never
    // require editing a route file.
    //
    // Spine agents (Support, Aria, Onboarding, Feedback, Analytics) are
    // singletons with dedicated mounts and are allowed to be imported
    // directly by the route that owns their surface — that's why
    // `@/features/support` is NOT in this restriction list.
    files: ["src/routes/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/features/habits",
                "@/features/habits/components/*",
                "@/features/wake",
                "@/features/wake/components/*",
                "@/features/meditation",
                "@/features/meditation/components/*",
              ],
              message:
                "Pillar agent cards (Habit/Wake/Meditation) must be wired through src/modules/agents/registerAll.ts, not imported directly from a route. See src/modules/agents/README.md.",
            },
          ],
        },
      ],
    },
  },
);
