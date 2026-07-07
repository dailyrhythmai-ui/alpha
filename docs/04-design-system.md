# 04 · Design System

## Aesthetic
Glass-first, iOS-inspired, calm. Dark default. An iOS-style time wheel everywhere a time is picked.

## Tokens
Defined in `src/styles.css` as `oklch(...)` semantic tokens. NEVER hardcode colours in components.

| Token | Use |
|---|---|
| `--background`, `--foreground` | Surfaces + body text |
| `--primary`, `--primary-foreground` | Primary actions |
| `--accent`, `--muted` | Secondary accents, subdued surfaces |
| `--glass-bg`, `--glass-border` | Glass surface fill + stroke |
| `--gradient-orb` | Meditation orb canonical reference (deep blue → lavender → soft indigo) |

Brand colours and gradients are edited **only** in `src/styles.css`. The orb + promo cards consume them automatically.

## Shared UI — strict single source of truth

| Concern | Component | Path |
|---|---|---|
| Pop-up form / picker | `<GlassSheet>` | `src/design-system/` |
| Short confirmation | `<GlassDialog>` | `src/design-system/` |
| Anchored menu | `<GlassPopover>` | `src/design-system/` |
| Button | `<AppButton>` | `src/design-system/` |
| Toggle | `<AppToggle>` | `src/design-system/` |
| Time picker | `<TimeWheel>` | `src/components/inputs/` |
| Number picker | `<NumberWheel>` | `src/components/inputs/` |
| Phone input | `<PhoneInput>` | `src/components/inputs/` |
| Progress ring | `<ProgressRing>` | `src/design-system/` |

### Forbidden
- Raw `<Sheet>`, `<Dialog>`, `<Drawer>`, `<Popover>` from shadcn
- Raw `<input type="time">`, `<input type="checkbox">`
- Inline glass classes (`backdrop-blur-*`, `bg-white/10`, etc.) outside `src/design-system/`
- Hand-rolled phone inputs — use `<PhoneInput>` backed by `@/lib/phone`

## Phone rule
Single-source: `@/lib/phone` is used on **server** AND **client**. UI always renders `<PhoneInput>`. Server fns and edge functions both call `parsePhone()` from the same module.

## Motion
`framer-motion` is the only animation library. Centralised easings/durations in `@/lib/motion`. Prefer one well-timed hero motion over scattered micro-interactions.

## Editing brand
1. Open `src/styles.css`.
2. Change the relevant `oklch()` token.
3. Verify the orb, AppButton, and glass surfaces — all pick it up automatically.

## Adding a new shared component
1. Build it under `src/design-system/` or `src/components/inputs/`.
2. Export from the package barrel.
3. Add a usage example to the component's own JSDoc.
4. If it replaces a previously-allowed primitive, add the new ban to `mem://design/design-system`.
