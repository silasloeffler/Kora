---
name: Kora Design System
version: 1.0.0
description: Calm, high-trust minimalist Liquid Glass design system for Kora — synthesizing C24 Bank / PayPal structural clarity, Apple Music translucent floating chrome, and Nothing OS monochrome precision.
colors:
  # Dark Mode (Primary OLED / Charcoal Canvas — C24 & Apple Music inspired)
  canvas-dark: "#0E0F10"
  canvas-oled: "#000000"
  surface-dark: "#1C1D1F"
  surface-nested-dark: "#262729"
  glass-dark: "rgba(28, 30, 34, 0.84)"
  glass-solid-dark: "rgba(22, 23, 26, 0.96)"
  fill-dark: "rgba(255, 255, 255, 0.06)"
  fill-strong-dark: "rgba(255, 255, 255, 0.12)"
  border-dark: "rgba(255, 255, 255, 0.08)"
  border-strong-dark: "rgba(255, 255, 255, 0.14)"
  on-surface-dark: "#F5F5F7"
  muted-dark: "#98989F"
  cta-monochrome-bg-dark: "#FFFFFF"
  cta-monochrome-text-dark: "#0E0F10"

  # Light Mode
  canvas-light: "#F2F2F7"
  surface-light: "#FFFFFF"
  surface-nested-light: "#F6F6FA"
  glass-light: "rgba(246, 246, 250, 0.80)"
  glass-solid-light: "rgba(248, 248, 252, 0.96)"
  fill-light: "rgba(0, 0, 0, 0.045)"
  fill-strong-light: "rgba(0, 0, 0, 0.09)"
  border-light: "rgba(0, 0, 0, 0.07)"
  border-strong-light: "rgba(0, 0, 0, 0.12)"
  on-surface-light: "#1D1D1F"
  muted-light: "#6E6E73"
  cta-monochrome-bg-light: "#1D1D1F"
  cta-monochrome-text-light: "#FFFFFF"

  # Restrained Semantic & Brand Accent Tokens (never stack multiple accents)
  accent-default: "#FA2D48"
  accent-neutral: "#D4D4D8"
  semantic-positive: "#34D399"
  semantic-warning: "#F59E0B"
  semantic-danger: "#EF4444"

  # Nothing OS 5 Translucent Widget-Style Launcher Icon
  launcher-glass-top: "#7A181C22"
  launcher-glass-mid: "#8C12151A"
  launcher-glass-bottom: "#990C0E12"
  launcher-glyph: "#FFFFFF"

typography:
  font-sans: "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Inter', 'Segoe UI', Roboto, sans-serif"
  display:
    fontFamily: "{typography.font-sans}"
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.03em"
  h1:
    fontFamily: "{typography.font-sans}"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: 1.18
    letterSpacing: "-0.025em"
  h2:
    fontFamily: "{typography.font-sans}"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  card-title:
    fontFamily: "{typography.font-sans}"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.01em"
  body:
    fontFamily: "{typography.font-sans}"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  body-sm:
    fontFamily: "{typography.font-sans}"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  eyebrow:
    fontFamily: "{typography.font-sans}"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.06em"
    textTransform: "uppercase"
  caption:
    fontFamily: "{typography.font-sans}"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "0em"
  numeric:
    fontFamily: "{typography.font-sans}"
    fontVariantNumeric: "tabular-nums"
    fontWeight: 600

spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
  2xl: "24px"
  3xl: "32px"

rounded:
  sm: "12px"
  md: "16px"
  lg: "20px"
  xl: "24px"
  sheet: "28px"
  pill: "9999px"

elevation:
  card-border-width: "0.5px"
  chrome-blur: "blur(32px) saturate(180%)"
  shadow-card-dark: "none"
  shadow-card-light: "0 1px 3px rgba(0, 0, 0, 0.04)"
  shadow-floating-dark: "0 12px 34px -8px rgba(0, 0, 0, 0.82)"
  shadow-floating-light: "0 10px 30px -10px rgba(0, 0, 0, 0.16)"

components:
  card:
    backgroundColor: "{colors.surface-dark}"
    borderColor: "{colors.border-dark}"
    borderWidth: "{elevation.card-border-width}"
    rounded: "{rounded.lg}"
    padding: "{spacing.lg}"
  card-nested:
    backgroundColor: "{colors.surface-nested-dark}"
    borderColor: "{colors.border-dark}"
    rounded: "{rounded.md}"
    padding: "{spacing.md}"
  floating-dock:
    backgroundColor: "{colors.glass-dark}"
    borderColor: "{colors.border-strong-dark}"
    backdropFilter: "{elevation.chrome-blur}"
    rounded: "{rounded.pill}"
    padding: "{spacing.xs}"
  button-primary:
    backgroundColor: "{colors.cta-monochrome-bg-dark}"
    textColor: "{colors.cta-monochrome-text-dark}"
    rounded: "{rounded.pill}"
    minHeight: "46px"
  button-secondary:
    backgroundColor: "{colors.fill-dark}"
    borderColor: "{colors.border-dark}"
    textColor: "{colors.on-surface-dark}"
    rounded: "{rounded.pill}"
    minHeight: "44px"
  segmented-control:
    backgroundColor: "{colors.fill-dark}"
    thumbBackgroundColor: "{colors.fill-strong-dark}"
    borderColor: "{colors.border-dark}"
    rounded: "{rounded.pill}"
    minHeight: "44px"
---

# Kora Design System (`DESIGN.md`)

> Single source of truth for Kora's visual language, structured per the [Google Labs `design.md` specification](https://github.com/google-labs-code/design.md). Every screen, modal, component, and native asset must adhere to the tokens and rules in this file so radii, spacing, typography, and colors remain unified across iterations.

---

## 1. Overview & Visual Theme

Kora combines three deliberate visual influences into one calm, high-trust personal wellness interface:

1. **C24 Bank & PayPal (Structural Calm & Fintech Clarity):** Quiet dark charcoal canvas (`{colors.canvas-dark}`), generous flat matte cards (`{colors.surface-dark}`), nested secondary surfaces (`{colors.surface-nested-dark}`), high-contrast monochrome actions (`{colors.cta-monochrome-bg-dark}`), and restrained single-hue atmospheric backgrounds rather than competing neon colors.
2. **Apple Music (Translucent Floating Chrome):** Borderless `0.5px`-hairline floating glass bars (Top Header, Active Workout Pill, Bottom Dock) with true Gaussian backdrop blur (`{elevation.chrome-blur}`), smooth top/bottom gradient scrims, and bold compact page titles (`{typography.h1}`).
3. **Nothing OS (Monochrome Discipline):** Crisp white line-art icons, translucent smoky widget-glass icon containers (`{colors.launcher-glass-mid}`), zero decorative clutter, and precise numeric typography (`tabular-nums`).

**Core Principle — Fewer Accents, Stronger Hierarchy:**
- Let **spatial grouping, tonal surface contrast, and typography scale** create hierarchy first — never reach for extra accent colors to separate sections.
- At most **one active accent hue** (`--kora-accent`) plus semantic status colors (`{colors.semantic-positive}` for gains/PRs, `{colors.semantic-danger}` for destructive delete/swipe) may appear on any screen.
- Prefer a **single calm canvas background** (solid deep charcoal/OLED black or one subtle desaturated atmospheric wash at the top) across all views.

---

## 2. Color Palette & Roles

| Role | Dark Token / Value | Light Token / Value | Usage Rule |
| :--- | :--- | :--- | :--- |
| **Canvas** | `{colors.canvas-dark}` (`#0E0F10`) / `{colors.canvas-oled}` (`#000000`) | `{colors.canvas-light}` (`#F2F2F7`) | App shell background; never use harsh gradients or busy patterns behind dense lists. |
| **Card Surface** | `{colors.surface-dark}` (`#1C1D1F` / `rgba(28,28,32,0.78)`) | `{colors.surface-light}` (`#FFFFFF`) | Primary grouped containers (`.liquid-glass`). Always flat matte, never beveled or 3D. |
| **Nested Surface** | `{colors.surface-nested-dark}` (`#262729`) | `{colors.surface-nested-light}` (`#F6F6FA`) | Sub-cards or grouped rows inside a primary card (C24 "In den nächsten 5 Tagen" pattern). |
| **Floating Glass** | `{colors.glass-dark}` (`rgba(28,30,34,0.84)`) | `{colors.glass-light}` (`rgba(246,246,250,0.80)`) | Reserved exclusively for floating chrome (`.liquid-glass-elevated`): Top Header, Floating Workout Pill, Bottom Dock, Toasts. |
| **Interactive Fill** | `{colors.fill-dark}` / `{colors.fill-strong-dark}` | `{colors.fill-light}` / `{colors.fill-strong-light}` | Pills, filter chips, segmented control track & active thumb, neutral buttons. |
| **Primary Text** | `{colors.on-surface-dark}` (`#F5F5F7`) | `{colors.on-surface-light}` (`#1D1D1F`) | Headlines, exercise names, set values, primary labels (WCAG AAA ≥ 15:1 on dark canvas). |
| **Secondary Text** | `{colors.muted-dark}` (`#98989F`) | `{colors.muted-light}` (`#6E6E73`) | Metadata, timestamps, subtitles, inactive nav items (WCAG AA ≥ 5.5:1 on dark surface). |
| **Primary Accent** | `--kora-accent` (default `{colors.accent-default}`, neutral `{colors.accent-neutral}`) | `--kora-accent` | Active live state indicator, active focus ring, progress fill, and single primary highlight. **Never** use as a full-card background fill. |
| **Semantic Positive** | `{colors.semantic-positive}` (`#34D399`) | `#059669` | Completed progress, PR deltas, positive trends (like C24 `+30,00 €`). |
| **Semantic Danger** | `{colors.semantic-danger}` (`#EF4444`) | `#DC2626` | Destructive actions only (swipe-to-remove backdrop, delete confirmation). |

---

## 3. Typography Rules

- **Font Stack:** Native system geometric sans (`{typography.font-sans}` — SF Pro on Apple, Inter/Roboto on Android/Nothing OS). Never mix decorative or serif fonts into data views.
- **Tabular Numerals (`tabular-nums`):** Mandatory on **all** weights (`kg`), reps, timers (`01:30`), readiness percentages, volume totals, and dates so digits never jitter horizontally while ticking or stepping.
- **Type Hierarchy (strictly limited to these sizes):**
  - **Hero Metric (`{typography.display}`):** `32px`, Bold (`700`), `-0.03em` tracking — used for centerpiece numbers (Readiness %, total balance/volume, Rest Timer clock).
  - **Page Title (`{typography.h1}`):** `24px–27px`, Bold (`700`), `-0.025em` tracking — `PageHeader` at the top of every tab.
  - **Section Header (`{typography.h2}`):** `18px`, Semibold (`600`), `-0.015em` — date/group headers (like C24 `Heute`, `Anstehend`).
  - **Card Title (`{typography.card-title}`):** `15px`, Semibold (`600`) — exercise names, settings rows, transaction/session titles.
  - **Body (`{typography.body}` / `{typography.body-sm}`):** `14px` / `13px`, Regular (`400`) — notes, descriptions, coach messages.
  - **Eyebrow (`{typography.eyebrow}`):** `12px`, Semibold (`600`), uppercase, `+0.06em` tracking, `{colors.muted-dark}` (`.kora-eyebrow`).
  - **Dock & Micro Caption (`{typography.caption}`):** `11px`, Medium (`500`) — bottom dock labels and chart axis ticks only. Never use text smaller than `11px`.

---

## 4. Spacing, Touch Targets & Layout Grid

- **Base Grid:** Strict `4px` / `8px` spacing rhythm (`{spacing.xs}` through `{spacing.3xl}`).
- **Container Width & Outer Margin:** Single-column mobile-first container `max-w-xl` (`576px`) with consistent `16px` (`px-4`, `{spacing.lg}`) horizontal page gutters.
- **Vertical Stack Rhythm:**
  - Between major sections / cards: `12px–16px` (`gap-3` or `space-y-4`).
  - Inside cards: `16px` (`p-4`) standard padding; `12px` (`p-3`) for compact nested cards or rows.
  - Bottom clearance: Always reserve safe-area bottom clearance (`pb-44` on scrollable views) so the last card scrolls comfortably above the Floating Workout Pill and Bottom Dock.
- **Touch Targets (Gym Ergonomics):** Every interactive button, stepper (`-`, `+`, `Check`), chip, header icon, and dock tab must meet a minimum **`44×44px`** hit target (`min-h-[44px] min-w-[44px]`).
- **Mobile Scroll & Safe-Area Guardrails:**
  - Always use `overflow-x: clip` (never `overflow-x: hidden`) on `html`, `body`, and root containers so `position: sticky` and vertical touch scrolling stay intact.
  - Respect `--safe-top` (`max(env(safe-area-inset-top, 0px), 46px)` on Android / Nothing Phone 2a) and `--safe-bottom`.

---

## 5. Border Radii & Shape Language

Only use the **6 standardized corner radii** defined in YAML front matter — never invent arbitrary intermediate pixel values:

| Token | Value | Where to Use |
| :--- | :--- | :--- |
| `{rounded.sm}` | `12px` (`rounded-xl`) | Compact inline inputs, small thumbnails, nested metric tiles. |
| `{rounded.md}` | `16px` (`rounded-2xl`) | Nested cards inside a parent card, action icon tiles (C24 quick-action squares). |
| `{rounded.lg}` | `20px–22px` (`rounded-[20px]` / `rounded-[22px]`) | Standard top-level cards (exercise cards, dashboard cards, history cards). |
| `{rounded.xl}` | `24px` (`rounded-3xl`) | Large grouped hero containers and prominent summary panels. |
| `{rounded.sheet}` | `28px` (`rounded-[28px]`) | Bottom sheets and modal dialogs. |
| `{rounded.pill}` | `9999px` (`rounded-full`) | Buttons, filter chips, segmented controls, Top Header, Floating Workout Pill, Bottom Dock, circular avatars/badges. |

**Concentric Radius Rule:** Whenever a child surface sits inside a padded parent container, compute `innerRadius = max(12px, outerRadius - padding)` so corners align optically (e.g., `24px` outer card with `8px` inset → `16px` nested card).

---

## 6. Surfaces, Glass & Elevation

Kora strictly enforces a **two-surface architecture** (plus dense modal sheets):

1. **`.liquid-glass` (Content Cards):** Flat matte translucent/solid surface (`{colors.surface-dark}` / `{colors.surface-light}`), `0.5px` hairline border, zero blur (keeps scrolling at 120 Hz on Android), no drop shadow in Dark Mode.
2. **`.liquid-glass-elevated` (Floating Chrome):** Applied **only** to floating overlays (Top Header, Floating Workout Pill, Bottom Dock, Toasts). Uses `backdrop-filter: blur(32px) saturate(180%)` with `-webkit-backdrop-filter` declared **before** `backdrop-filter` so LightningCSS preserves both properties.
3. **`.kora-sheet` (Modals & Drawers):** Denser glass (`{colors.glass-solid-dark}`) so forms, inputs, and exercise catalogs maintain effortless legibility.

---

## 7. Brand Mark & Launcher Icon (Nothing OS Translucent)

- **Single Canonical Mark:** **Kora Orbit** (`src/components/KoraLogo.tsx` & `scripts/generate-brand-icons.mjs`) on a `40×40` coordinate grid — open orbit arc (`r = 14`, knockout gap around moon at `-35°`), center core (`r = 6.4`), and orbiting moon (`r = 2.4`).
- **Android / Nothing OS Launcher Icon:**
  - **Plate:** Translucent smoky widget-style frosted glass (`{colors.launcher-glass-top}` → `{colors.launcher-glass-mid}` → `{colors.launcher-glass-bottom}`, 48–60% alpha) calibrated directly against Nothing OS 5 translucent widgets (`6°` / `^7° v4°`) with soft radial inner diffusion and a delicate circular rim along the visible `72dp` adaptive mask edge (`r = 35.3dp`).
  - **Glyph:** Pure crisp monochrome white (`#FFFFFF`) in both `<foreground>` (`scale = 0.96`, ~40% of visible circle) and `<monochrome>` (`scale = 1.2`, rendering at ~37% under Nothing Launcher / Translucent Icon Packs).
- **In-App Badge (`.kora-badge`):** Flat circular container (`#1C1C1E` in dark mode) framing `KoraLogo`.

---

## 8. Component Rules

- **Primary CTA Buttons:** High-contrast pill (`{rounded.pill}`, `min-h-[46px]`). In professional/C24 style, prefer crisp monochrome primary CTAs (`{colors.cta-monochrome-bg-dark}` with `{colors.cta-monochrome-text-dark}`) for modal confirmations (`Anwenden`, `Speichern`) and reserve `.btn-accent` for the single active workout CTA on a screen.
- **Secondary & Filter Controls:** Use `.liquid-pill`, `.kora-chip`, and `Segmented` (`src/components/ui.tsx`) — flat matte fill when idle, elevated fill + hairline border when active.
- **Bottom Dock (`KoraDock`):** Floating full-pill glass container with a 5-column grid and smooth sliding neutral capsule (`.kora-dock-bubble`). Active tab uses crisp high-contrast icon + label; never stack competing glow effects.
- **Workout Set Rows:** Right-aligned numeric inputs (`tabular-nums`), direct decimal keyboard input (comma & dot support), `44×44px` check toggle, and collapsed/dimmed state once all sets of an exercise are complete.

---

## 9. Do's and Don'ts

- **DO** read and follow `DESIGN.md` before adding or refactoring any UI component, CSS class, or color token.
- **DO** rely on tonal surface layers (`canvas` → `surface` → `surface-nested`) and `0.5px` hairlines to separate content.
- **DO** apply `tabular-nums` to every number, timer, weight, rep count, percentage, and date.
- **DO** keep interactive touch targets ≥ `44×44px` and horizontal gutters at `16px`.
- **DO** declare `-webkit-backdrop-filter` before `backdrop-filter` on all blurred surfaces.
- **DON'T** introduce extra accent colors, rainbow icon badges, neon glow shadows, or 3D glass bevels.
- **DON'T** put `backdrop-filter` on scrolling list cards (causes GPU frame drops on Android WebView).
- **DON'T** invent arbitrary corner radii (`rounded-[17px]`, `rounded-[21px]`) or font sizes outside the documented scale.
- **DON'T** use `overflow-x: hidden` on `html`, `body`, or root wrappers (breaks sticky headers and scroll physics).
