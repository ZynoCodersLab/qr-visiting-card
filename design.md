---
name: modern-soft-tool-design-system
source: derived
character: "A calm, precise modern soft tool for making a private visiting card. Cool slate surfaces, one cobalt accent, gentle layered shadows, and generous rounded geometry keep the editor approachable while Inter and tabular JetBrains Mono keep technical readouts crisp. Light and dark modes are first class and share the same semantic tokens."
tokens: "Raw CSS variables live in `src/app/globals.css` on `:root` and `.dark`, mapped non-circularly through `@theme inline`; read tokens there, never hardcode values in components."
contrast: "All text pairs verified >= 4.5:1 and control borders/focus >= 3.0:1 in both themes. Worst text pairs: light subtle ink on canvas 4.55:1; dark muted ink on canvas 12.68:1 (dark subtle on elevated 5.71:1). Control borders: light on elevated 4.34:1; dark on elevated 3.07:1, dark on surface 3.73:1, dark on canvas 3.96:1. Card presets: 6.70:1 to 17.74:1."
---

# Modern Soft Tool Design System

This is the art direction and living reference for the QR Visiting Card product surface. It documents the real tokens and component contracts implemented in this repository. If this file and `src/app/globals.css` or `src/components/` ever disagree, the code is the source of truth and this file must be corrected.

## Build mandate

You are a senior product designer. Every page ships as a complete, professional product surface: brand, real product specific copy, a considered layout with hierarchy, all states (empty, loading, error), supporting content, and a footer where the page warrants one. Maximalist, never a lone form on an empty page. The UI guide's disqualifier list applies: no lone centered form on an empty page, no dead zones, no naked unstyled elements, no default-browser-only styling, no missing states, and no orphan controls.

## Character & direction

- **Mood**: modern soft tool: calm, private, and precise, with enough warmth from generous radii and soft elevation that a print card tool does not feel like a raw admin panel.
- **Polarity and accent**: light canvas `#F8FAFC` with a deep slate ink ladder, and a matching deep navy dark theme. One accent hue only, cobalt blue (`#1D4ED8` light, `#60A5FA` dark), reserved for primary actions, links, selection, focus outlines, and active tabs. Ink slate is the default primary button fill; cobalt is not decoration.
- **Signature moves**: a calm dot-grid preview stage that makes the visiting card the brightest object on screen, a slim sticky brand header with an icon-only theme switcher, and a single-mount workspace that feels like one tool on desktop and one focused column on mobile.
- **Materials**: hairline borders define structure; gentle shadows lift cards and popovers rather than heavy outlines. Radius is rounded but not bubbly: 10px controls, 14px cards, 16px dialogs, full pills for badges and switches. Technical values use JetBrains Mono with tabular numerals.

## Composition patterns

- **App shell**: every route uses a shared chrome: `SkipLink`, `AppHeader` (56px sticky, brand mark + `QR Visiting Card` title, optional `librarySlot`, optional `privacyHref`, icon-only `ThemeToggle`), `<main id="main-content" tabIndex={-1}>`, and `AppFooter` with the privacy promise copy. The 404 page uses the same chrome and a focused surface card.
- **Home workspace**: `WorkspaceShell` with a left editor rail and a right dot-grid preview stage on desktop. The editor renders the save status line and three `Card` sections labeled `Primary Contact`, `Optional details`, and `Card format`; the preview renders the `Live card preview` figure with the mono readout `US 3.5 x 2 in (88.9 x 50.8 mm)` above a `1.75:1` Minimal Light US card frame capped at 560px with a live QR canvas or clean empty state; the optional export bar holds `Download PNG` and `Reset`. No unreleased privacy links.
- **Section rhythm**: 4px base unit and 8px rhythm. Page gutters are 16px on mobile and 24px from `lg`; main grid gap is 24px; card padding is 20px (`p-5`) default and 16px (`p-4`) compact; dialog padding is 24px; footer padding is 16px vertical. Stacks use 4px to 12px gaps inside headings and 16px to 24px between sections.
- **Content width**: shell content is capped at 1440px. Desktop editor rail is 440px; preview card content is capped at 560px.

## Component & usage rules

- **Buttons**: use `primary` for the single main commit action, `secondary` for cancel/outline surfaces, `accent` for cobalt solid actions, `ghost` for tertiary icon and toolbar controls, `danger` only for destructive confirmation. Never place two primary buttons in one group. Icon-only buttons require an `aria-label`.
- **Elevation**: `--shadow-card` belongs to resting cards, `--shadow-popover` to menus, dialogs, and floating surfaces, and `--shadow-preview` to the visiting card itself. Do not mix multiple shadows on one element or invent ad hoc blur values.
- **Borders**: `--border` is decorative structural hairline only. Controls that need a perceivable boundary (inputs, textarea, switch off, slider track, secondary buttons) use `--border-control` at >= 3:1. Invalid controls use `--border-invalid`.
- **Color roles**: text on normal surfaces uses `--ink` or `--ink-muted`; `--ink-subtle` is only allowed on `--surface` or `--canvas`, never on `--surface-elevated` or `--stage`. `--accent-subtle` pairs with `--accent-subtle-ink`; status surfaces pair their background and ink tokens as defined below.
- **Forms and fields**: use `Field` around native `Input` and `Textarea` so labels, helper text, required markers, and `role="alert"` error text stay linked by generated IDs. Do not invent separate error styling. Settings toggles use `Switch`; mutually exclusive choices use `RadioGroup`; numeric ranges use `Slider`.
- **Overlays**: use `Dialog` for task content, `AlertDialog` for destructive confirmation (explicit action, cancelable Escape), `DropdownMenu` for compact menus, and `Tooltip` for supplementary hints only. All interactive primitives rely on native CSS `outline` focus rings and Radix focus management.
- **Cards, badges, alerts**: cards use `--surface`, `--border`, `--radius-card`, `--shadow-card`; badges use pill radius and `Badge` status variants; info/warning/success alerts announce with `role="status"` and danger alerts with `role="alert"`.
- **Direct imports only**: import each primitive from its exact file under `@/components/ui/`; there is no barrel `index.ts`.

## Responsive & accessibility direction

- **Breakpoints**: `lg` is 1024px. Below 1024px the workspace is one column with a segmented `Edit` / `Preview` tab switcher (segmented track, 40px fine-pointer control height, 44px coarse). Desktop is window scroll (no nested clipping scroll containers): `lg:grid-cols-[440px_minmax(0,1fr)]`, left editor rail, sticky right preview wrapper at `top: 80px`, dot-grid stage filling the remaining viewport height, and an optional export bar below the stage. On mobile the active panel begins directly below the tab switcher (no empty grid row from the hidden panel).
- **Single mount**: `WorkspaceShell` renders both `Tabs.Content` panels with `forceMount` and toggles mobile visibility with CSS (`data-[state=inactive]:hidden lg:data-[state=inactive]:block`), so editor and preview slots mount exactly once across resize and tab switching.
- **Touch targets**: `--control-height` is 40px on fine pointers and 44px under `@media (pointer: coarse)` for buttons, inputs, tabs, menu items, and dialog close. `Switch` keeps a 24px visual pill inside a `min-h-11` wrapper. `Slider` has a 20px visual thumb and a 44px hit target via its `::before` inset area.
- **Safe areas and viewport**: root layout exports `viewport` with media scoped `themeColor` entries (`#F8FAFC` for `(prefers-color-scheme: light)` and `#0B1120` for `(prefers-color-scheme: dark)`), `viewportFit: "cover"`, and `colorScheme: "light dark"`. The mobile export bar wrapper, when `exportBarSlot` is provided, is sticky bottom with `pb-[max(0.75rem,env(safe-area-inset-bottom))]`; it is omitted entirely when the slot is undefined.
- **Keyboard and focus**: every interactive component is keyboard operable through Radix primitives, supports Escape and focus restoration where applicable, and uses native CSS `outline: 2px solid var(--accent); outline-offset: 2px` on `:focus-visible`. This stays visible in `forced-colors: active`. Skip link targets `#main-content` (`tabIndex={-1}`).
- **ARIA**: icon-only theme toggle has `aria-label="Color theme"`; dialog close has `aria-label="Close"`; tabs have `aria-label="Workspace view"` in the shell; fields wire `aria-invalid`, `aria-describedby`, and `required`; errors use `role="alert"`.
- **Reduced motion**: all transitions use `--duration-fast` 120ms or `--duration-normal` 180ms with `--ease-standard`. Under `prefers-reduced-motion: reduce`, animation and transition durations become `0.01ms !important`, delays are 0ms, and smooth scroll is disabled.
- **Routes**: `/` has exactly one `<h1>` named `QR Visiting Card` via `WorkspaceShell headingAs="h1"`; `not-found.tsx` has its own single `<h1>` named `Page not found` and keeps the header title as a `<span>`. Every internal `<Link>` uses `prefetch={false}`. The Privacy link stays absent until Feature 11 passes `privacyHref` (planned `/privacy/`).
- **Zero runtime external requests**: self-hosted fonts, inline SVG icons, CSS radial-gradient dot grid, and no remote images, analytics, or APIs. `scripts/serve-out.mjs` serves `.woff2` as `font/woff2`.

## Token reference

Single source of truth: `src/app/globals.css`. Raw variables are defined on `:root` and `.dark`; `@theme inline` maps them to Tailwind utilities without self-referencing cycles. The dark variant is `@custom-variant dark (&:where(.dark, .dark *));`.

### Semantic color tokens

`--color-*` maps to the raw `--*` name (for example `bg-canvas` uses `--color-canvas: var(--canvas)`).

| Raw CSS variable (`--color-*` maps here) | Light value              | Dark value             | Role                                                         |
| ---------------------------------------- | ------------------------ | ---------------------- | ------------------------------------------------------------ |
| `--canvas`                               | `#F8FAFC`                | `#0B1120`              | App page backdrop                                            |
| `--surface`                              | `#FFFFFF`                | `#111827`              | Header, editor cards, dialogs, inputs                        |
| `--surface-elevated`                     | `#F1F5F9`                | `#1E293B`              | Segmented tracks, hover fills, tooltips                      |
| `--stage`                                | `#EEF2F6`                | `#162033`              | Live card preview canvas backdrop                            |
| `--stage-dot`                            | `#CBD5E1`                | `#2A3852`              | CSS radial-gradient dot (1px dot, 16px pitch)                |
| `--scrim`                                | `rgba(15, 23, 42, 0.48)` | `rgba(2, 6, 23, 0.72)` | Modal backdrop overlay                                       |
| `--ink`                                  | `#0F172A`                | `#F1F5F9`              | Primary text and headings                                    |
| `--ink-muted`                            | `#475569`                | `#CBD5E1`              | Secondary labels, stage captions, elevated surface text      |
| `--ink-subtle`                           | `#64748B`                | `#94A3B8`              | Helper and placeholder ink on `--surface` or `--canvas` only |
| `--primary`                              | `#0F172A`                | `#F8FAFC`              | Primary button fill                                          |
| `--primary-hover`                        | `#1E293B`                | `#E2E8F0`              | Primary button hover fill                                    |
| `--primary-ink`                          | `#FFFFFF`                | `#0F172A`              | Text on primary button                                       |
| `--accent`                               | `#1D4ED8`                | `#60A5FA`              | Active tabs, links, selected states, focus outline           |
| `--accent-hover`                         | `#1E40AF`                | `#93C5FD`              | Solid accent hover fill                                      |
| `--accent-ink`                           | `#FFFFFF`                | `#0F172A`              | Text on solid accent fill                                    |
| `--accent-subtle`                        | `#EFF6FF`                | `#172554`              | Soft selected/info badge fill                                |
| `--accent-subtle-ink`                    | `#1E40AF`                | `#93C5FD`              | Text on soft accent fill                                     |
| `--border`                               | `#E2E8F0`                | `#1E293B`              | Decorative structural dividers only                          |
| `--border-control`                       | `#64748B`                | `#64748B`              | Resting control borders and slider track                     |
| `--border-invalid`                       | `#B91C1C`                | `#F87171`              | Invalid input and textarea border                            |
| `--card-ring`                            | `rgba(15, 23, 42, 0.14)` | `#64748B`              | Hairline ring around the preview card                        |
| `--danger`                               | `#B91C1C`                | `#B91C1C`              | Destructive solid button fill                                |
| `--danger-hover`                         | `#991B1B`                | `#991B1B`              | Destructive solid button hover fill                          |
| `--danger-bg`                            | `#FEF2F2`                | `#450A0A`              | Error alert background                                       |
| `--danger-ink`                           | `#991B1B`                | `#FCA5A5`              | Error alert text                                             |
| `--danger-text`                          | `#B91C1C`                | `#FCA5A5`              | Inline field error text on canvas/surface                    |
| `--warning-bg`                           | `#FFFBEB`                | `#451A03`              | Warning alert background                                     |
| `--warning-ink`                          | `#92400E`                | `#FCD34D`              | Warning alert text                                           |
| `--success-bg`                           | `#ECFDF5`                | `#022C22`              | Success alert background                                     |
| `--success-ink`                          | `#065F46`                | `#6EE7B7`              | Success alert text                                           |

Constraint: never render `--ink-subtle` on `--surface-elevated` (light `4.34:1` fail) or `--stage` (light `4.23:1` fail); use `--ink-muted` there (`6.92:1` and `6.74:1`). Set `::placeholder` to `--ink-subtle` on `--surface` inputs only. Disabled controls use `opacity-50` and `cursor-not-allowed`.

### Typography scale

Mapped in `@theme inline`; font stacks are `--font-sans: var(--font-inter), ui-sans-serif, system-ui, sans-serif` and `--font-mono: var(--font-jetbrains-mono), ui-monospace, SFMono-Regular, monospace`.

| Token / role                          | Font | Size / line height          | Weight    | Tracking   | Use                                                                |
| ------------------------------------- | ---- | --------------------------- | --------- | ---------- | ------------------------------------------------------------------ |
| `--text-page-title` (page title `h1`) | Sans | `1.125rem` (18px) / `1.4`   | 600       | `-0.015em` | Header brand title on `/`                                          |
| `--text-page-title-lg`                | Sans | `1.5rem` (24px) / `1.3`     | 600       | `-0.015em` | 404 page `<h1>`                                                    |
| `--text-section-title` (section `h2`) | Sans | `1rem` (16px) / `1.4`       | 600       | `-0.01em`  | Editor card headings, dialog/alert-dialog titles, preview caption  |
| `--text-body`                         | Sans | `0.9375rem` (15px) / `1.5`  | 400       | 0          | Descriptions, alerts, footer, inputs                               |
| `--text-label`                        | Sans | `0.875rem` (14px) / `1.4`   | 500       | 0          | Form labels, buttons, tabs, menu items, badges                     |
| `--text-helper`                       | Sans | `0.8125rem` (13px) / `1.4`  | 400       | 0          | Field help/error text, footer, tooltip copy                        |
| `--text-mono`                         | Mono | `0.8125rem` (13px) / `1.45` | 400 / 500 | 0          | Hex colors, dimensions (`mm`/`px`), `tabular-nums`, vCard snippets |
| `--text-badge`                        | Sans | `0.75rem` (12px) / `1.35`   | 500       | 0          | Pill badges, including the 404 badge                               |

### Spacing, radius, elevation, density, motion

- **Spacing**: Tailwind's 4px base unit (0.25rem increments) with an 8px rhythm is used throughout; no custom spacing scale is overridden. Key fixed values: header `56px`, editor rail `440px`, preview card max `560px`, shell max `1440px`, preview sticky top `80px`, card padding 20px / 16px compact, dialog padding 24px, footer vertical padding 16px, grid gap 24px, page gutters 16px / 24px at `lg`.
- **Radius tokens**: `--radius-control: 0.625rem` (10px), `--radius-card: 0.875rem` (14px), `--radius-dialog: 1rem` (16px), `--radius-pill: 9999px`. Segmented inner controls use `calc(var(--radius-control) - 0.25rem)` (6px). The Minimal Light preview card frame uses `rounded-none`.
- **Shadow tokens**: mapped via `--shadow-card`, `--shadow-popover`, `--shadow-preview` from mode-specific raw values:
  - Light: card `0 1px 2px rgba(15, 23, 42, 0.05), 0 4px 12px -4px rgba(15, 23, 42, 0.06)`; popover `0 10px 28px -8px rgba(15, 23, 42, 0.16), 0 2px 6px rgba(15, 23, 42, 0.06)`; preview `0 20px 44px -18px rgba(15, 23, 42, 0.24), 0 2px 8px rgba(15, 23, 42, 0.08)`.
  - Dark: card `0 0 0 1px rgba(148, 163, 184, 0.10)`; popover `0 14px 32px -8px rgba(2, 6, 23, 0.72), 0 0 0 1px rgba(148, 163, 184, 0.16)`; preview `0 24px 48px -18px rgba(2, 6, 23, 0.80)`.
- **Dot grid utility**: `.bg-dot-grid` paints `--stage` and a pure CSS `radial-gradient(var(--stage-dot) 1px, transparent 1px)` at `background-size: 16px 16px`. No image asset is requested.
- **Control density**: `--control-height: 2.5rem` (40px), switching to `2.75rem` (44px) inside `@media (pointer: coarse)`.
- **Motion tokens**: `--duration-fast: 120ms`, `--duration-normal: 180ms`, `--ease-standard: cubic-bezier(0.2, 0, 0, 1)`. Reduced motion sets animation/transition durations to `0.01ms !important`, iteration count 1, delay 0ms, and disables smooth scroll.
- **Base element rules**: html uses `--canvas` and `--font-sans`; body uses `--canvas`, `--ink`, 15px/1.5 with antialiased font smoothing; all `:focus-visible` uses `2px solid var(--accent)` with `outline-offset: 2px`; cursor is pointer for enabled buttons and not-allowed for disabled buttons/inputs/textareas.

## Fonts and licensing

Fonts are checked into `src/app/fonts/` and loaded by `next/font/local` in `src/app/layout.tsx`; the `.variable` classes are attached to `<html>`. Both use `display: "swap"`; JetBrains Mono sets `adjustFontFallback: false`.

| File                                    | Bytes         | Detail                                                                                                                                     |
| --------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `InterVariable-latin-ext.woff2`         | `139,200`     | Inter variable, `wght` 100..900, `opsz` instanced at 14, union Latin + Latin-ext subset (includes `ł`, `ą`, `ž`, `š` etc.), upright normal |
| `JetBrainsMono-Regular-latin-ext.woff2` | `42,960`      | JetBrains Mono static weight 400, normal upright, Latin + Latin-ext subset                                                                 |
| `JetBrainsMono-Medium-latin-ext.woff2`  | `43,844`      | JetBrains Mono static weight 500, normal upright, Latin + Latin-ext subset                                                                 |
| **Total font payload**                  | **`226,004`** | About 220.7 KiB, within the 250 KB budget; Latin-ext included so EU diacritics do not jump to fallback                                     |

Sources: official Inter 4.1 (`InterVariable.woff2`) and JetBrains Mono 2.304 (`Regular`, `Medium`) webfonts, subset to the union of Fontsource `latin` and `latin-ext` unicode ranges. License files: `src/app/fonts/INTER-LICENSE.txt` (Inter Project Authors, SIL OFL 1.1) and `src/app/fonts/JETBRAINS-MONO-OFL.txt` (JetBrains Mono Project Authors, SIL OFL 1.1); packaging and subsetting notes are in `src/app/fonts/LICENSES.md`. Neither font declares a Reserved Font Name; subsetting is permitted under OFL 1.1.

`src/app/icon.svg` is the app favicon: an opaque rounded light square with the inverse card/QR mark in `#0F172A` and `#1D4ED8`, emitted by Next.js as a local SVG icon with zero external requests.

## Theme lifecycle and prepaint bootstrap

- **Storage key**: `qr-visiting-card:theme:v1` (`${STORAGE_KEY_PREFIX}theme:v1`), stored value `'system' | 'light' | 'dark'`, default `'system'`; never shares keys with card library keys.
- **Meta colors**: light `#F8FAFC`, dark `#0B1120`. Root layout statically exports `viewport` with `themeColor` media entries (`(prefers-color-scheme: light)` `#F8FAFC` and `(prefers-color-scheme: dark)` `#0B1120`), `viewportFit: "cover"`, `colorScheme: "light dark"`, and `<html suppressHydrationWarning>`. Both static metas let the browser pick the right color before JavaScript runs, including when JavaScript is disabled.
- **Pre-hydration script** (`THEME_INIT_SCRIPT` in `src/lib/theme.ts`, injected in `<head>` via `dangerouslySetInnerHTML`, static compile-time string, 602 characters, zero interpolation or untrusted input):

```js
(function () {
  var s = null;
  try {
    s = localStorage.getItem("qr-visiting-card:theme:v1");
  } catch (e) {}
  var d =
    s === "light" || s === "dark"
      ? s
      : typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
  var r = document.documentElement;
  r.classList.toggle("dark", d === "dark");
  r.style.colorScheme = d;
  var a = document.querySelectorAll('meta[name="theme-color"]');
  if (!a.length) {
    var m = document.createElement("meta");
    m.setAttribute("name", "theme-color");
    document.head.appendChild(m);
    a = [m];
  }
  for (var i = 0; i < a.length; i++) {
    a[i].setAttribute("content", d === "dark" ? "#0B1120" : "#F8FAFC");
  }
})();
```

- **SHA-256 of the inline script** (verified against the script text emitted in `out/index.html`): `3887946e2f0dd9061961c780ef4ad5bae1f3f1148d7b33b5241bc82c6a3bb4ba` (base64 `OIeUbi8N2QYZYceA70rVuuHz8RSNezO1JBvILGo7tLo=`). Use this hash for a strict static-host CSP that omits `'unsafe-inline'` for scripts, alongside `font-src 'self'` from the Spec 0001 baseline.
- **Behavior**: reads the stored key inside `try/catch`; if `'light'`/`'dark'` uses it, otherwise evaluates `matchMedia('(prefers-color-scheme: dark)')` with a feature check; toggles `.dark` using an explicit boolean (`d === "dark"`) so light always removes the class; sets `document.documentElement.style.colorScheme = d`; updates every `<meta name="theme-color">` (the two static media scoped tags, or a created one if absent) to the resolved color before first paint, so an explicit user choice overrides the operating system preference. Blocked storage fails silently into system preference.
- **Client provider**: `ThemeProvider` starts with deterministic SSR/hydration values (`preference = 'system'`, `systemPrefersDark = false`) to avoid hydration mismatches, then uses `useSyncExternalStore` subscriptions to sync stored preference and the media query on the client. It subscribes to `storage` events after checking `event.storageArea === window.localStorage` inside `try/catch`; ignores unrelated keys; handles `event.key === null` (cleared storage) by resetting to `'system'`; handles matching keys using `event.newValue`; tracks `matchMedia('(prefers-color-scheme: dark)')` changes.
- **Selection**: `setPreference` writes to `localStorage` inside `try/catch`, falling back to an in-memory preference when storage is blocked or full (silently, no errors), updates React state, DOM class, `colorScheme`, and meta color immediately.
- **ThemeToggle**: icon-only secondary `Button size="icon"` with `aria-label="Color theme"`; icon reflects current preference (`Monitor` System, `Sun` Light, `Moon` Dark); opens a `DropdownMenu` radio group with `System`, `Light`, `Dark`; Escape closes and restores focus to the trigger via Radix.

## Layout and shell copy

- **Header** (`AppHeader`): sticky top, `z-30`, height 56px (`h-14`), bottom hairline `--border`, translucent `--surface` with backdrop blur, inner max width 1440px with 16px / 24px horizontal gutters. Brand link `/` (`prefetch={false}`) contains the 28px `BrandMark` (inline SVG, `aria-hidden="true"`, `currentColor` filled with `--accent` by the header link) and `QR Visiting Card` title; `headingAs` defaults to `"span"`, `/` passes `"h1"`. Right side holds optional `librarySlot`, optional Privacy link (`privacyHref`), and `ThemeToggle`.
- **Footer** (`AppFooter`): top border `--border`, inner max width 1440px, 16px vertical padding, helper text `--ink-muted`. Exact copy: `Runs in your browser with zero external requests after page load. Your details stay on this device.` Optional `Privacy` link rendered only when `privacyHref` is supplied.
- **Skip link**: `Skip to main content`, visually hidden until focused, targets `#main-content` on `<main tabIndex={-1}>`.
- **Workspace shell**: `WorkspaceShell` renders `SkipLink`, `AppHeader`, `<main>` wrapping `Tabs` (`defaultValue="edit"`, `activationMode="automatic"`), and `AppFooter`.
  - Mobile (`< 1024px`): segmented tab switcher `Edit` / `Preview` with `aria-label="Workspace view"`, full width 2-column track, `lg:hidden`; both panels `forceMount` with CSS visibility. Grid has `contents` wrappers on mobile so the hidden panel never creates an empty grid row; the active panel starts directly under the switcher. Optional export bar is sticky bottom with safe-area padding.
  - Desktop (`>= 1024px`): window scroll, two-column grid `lg:grid-cols-[440px_minmax(0,1fr)]`, gap 24px, padding 24px. Left rail stacks editor cards; right rail is a sticky wrapper `lg:sticky lg:top-[80px] lg:self-start` holding the preview panel. Preview stage is `.bg-dot-grid`, `min-h-[320px]` on mobile and `lg:min-h-[calc(100dvh-128px)]`, rounded-card, bordered, centered content capped at 560px. Optional `exportBarSlot` sits below the stage on desktop and becomes a static transparent row.
- **Home workspace preview**: as described in Composition patterns. The preview figure caption uses `text-section-title text-ink-muted` for the label and `font-mono text-mono tabular-nums text-ink-muted` for the readout. The frame uses `aspect-7/4 w-full max-w-140` (560px), `rounded-none border border-card-ring shadow-preview`, and the Minimal Light template background (`#FFFFFF`), with either a centered QR canvas at `84%` height or a centered `BrandMark` colored with the template accent (`#111827`) for the empty placeholder.
- **404 page**: shared `SkipLink`, `AppHeader` (span heading), `AppFooter`, centered max-w-md `Card`-like surface (`rounded-card border border-border bg-surface p-6 shadow-card sm:p-8`) with `Badge` `404`, single `<h1>` `Page not found` at `text-page-title-lg`, body `The page you are looking for does not exist.`, and `Button asChild` link `Go to the home page` to `/` with `prefetch={false}`. Its `<main>` uses `id="main-content" tabIndex={-1}`.

## Component inventory

### Shared UI primitives (`src/components/ui/`, direct imports only, no barrel)

| File                | Exports                                                                                                                                                                                                               | Variants / sizes / props                                                                            | Key defaults and behavior                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `button.tsx`        | `Button`, types `ButtonVariant`, `ButtonSize`                                                                                                                                                                         | `variant`: primary, secondary, accent, ghost, danger. `size`: sm, md, lg, icon. `asChild?: boolean` | Defaults `type="button"`, `variant="primary"`, `size="md"`. `asChild` renders Radix `Slot.Root` and omits `type`. Heights: sm `calc(var(--control-height) - 0.25rem)`, md `var(--control-height)`, lg `calc(var(--control-height) + 0.25rem)`, icon `size-[var(--control-height)]`. Transitions `--duration-fast`. Native outline focus ring.                                                                                              |
| `field.tsx`         | `Field`, `useFieldContext`, `FieldProps`                                                                                                                                                                              | `label`, `htmlFor`, `description?`, `error?`, `required?`, `className?`, `children`                 | Generates `descriptionId`/`errorId` with `useId`; provides context (`describedBy`, `invalid`, `required`) consumed by `Input`, `Textarea`, `Switch`, `Slider`, and `RadioGroupItem`; error has `role="alert"` and `--danger-text`; required asterisk is `aria-hidden`.                                                                                                                                                                     |
| `input.tsx`         | `Input`, `InputProps`                                                                                                                                                                                                 | `invalid?: boolean`                                                                                 | Full width, `h-[var(--control-height)]`, `--border-control` or `--border-invalid`; consumes `Field` context for `aria-invalid`, `aria-describedby`, and `required`; placeholder uses `--ink-subtle`; disabled opacity 50.                                                                                                                                                                                                                  |
| `textarea.tsx`      | `Textarea`, `TextareaProps`                                                                                                                                                                                           | `invalid?: boolean`                                                                                 | Min height 96px, `resize-y`; same border, invalid, placeholder, and Field context wiring as `Input`.                                                                                                                                                                                                                                                                                                                                       |
| `switch.tsx`        | `Switch`                                                                                                                                                                                                              | Standard Radix Switch Root props; `className` merges onto the switch root                           | Fixed outer wrapper `inline-flex min-h-11 items-center`; track 44px x 24px pill, off `--surface` with `--border-control`, on `--accent`; 18px thumb; transitions `--duration-normal`; consumes `Field` context for `aria-invalid`, `aria-describedby`, and `required`.                                                                                                                                                                     |
| `tabs.tsx`          | `Tabs`, `TabsList`, `TabsTrigger`, `TabsContent`                                                                                                                                                                      | `TabsList` `variant`: segmented (default) or underline                                              | Segmented track `--surface-elevated`, active trigger `--surface` + `shadow-card`, inactive `--ink-muted`; underline active uses accent border/text; trigger height `--control-height`; `TabsContent` adds `mt-4`; keyboard/roving focus via Radix.                                                                                                                                                                                         |
| `radio-group.tsx`   | `RadioGroup`, `RadioGroupItem`, `RadioGroupVariant`                                                                                                                                                                   | `variant`: default or segmented                                                                     | Default: vertical flex gap 8px with 20px circular items, `--border-control` off, `--accent` checked ring/dot. Segmented: inline grid track with `--surface-elevated` fill and active surface + `shadow-card`; item children act as labels; `RadioGroupItem` consumes `Field` context for `aria-invalid`, `aria-describedby`, and `aria-required`.                                                                                          |
| `slider.tsx`        | `Slider`, `SliderProps`                                                                                                                                                                                               | Standard Radix Slider props plus `thumbLabel?: string`                                              | Renders Track `--border-control`, Range `--accent`, one Thumb per value (default `[0]`), 20px thumb with `--accent` border/`--surface` fill, `aria-label` from `thumbLabel ?? aria-label`, 44px hit area via `::before` `-inset-3`; thumb consumes `Field` context for `aria-invalid` and `aria-describedby`; disabled opacity 50.                                                                                                         |
| `dialog.tsx`        | `Dialog`, `DialogTrigger`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter`, `DialogClose`, `DialogContentProps`                                                                   | `DialogContent` `size`: sm (`max-w-sm`), md (default, `max-w-md`), lg (`max-w-lg`)                  | Portaled overlay `z-40 bg-scrim` with opacity transition `--duration-normal`; content centered fixed `z-50`, `max-h-[85dvh] w-[calc(100%-2rem)] overflow-y-auto`, `rounded-dialog border --border bg-surface p-6 shadow-popover`; `DialogContent` owns the built-in top-right close button with X icon, `aria-label="Close"`, height `--control-height`, so consumers should not add another `Close` control; focus trap/Escape via Radix. |
| `alert-dialog.tsx`  | `AlertDialog`, `AlertDialogTrigger`, `AlertDialogContent`, `AlertDialogHeader`, `AlertDialogTitle`, `AlertDialogDescription`, `AlertDialogFooter`, `AlertDialogAction`, `AlertDialogCancel`, `AlertDialogActionProps` | `AlertDialogAction` accepts `variant?: ButtonVariant` (default primary); cancel is secondary        | Portaled overlay and centered max-w-md `rounded-dialog` surface, no implicit X close; `AlertDialogAction`/`Cancel` wrap `Button` through Radix Action/Cancel `asChild`; focus trap, Escape closes cancelable prompts, explicit action required for destructive flows.                                                                                                                                                                      |
| `dropdown-menu.tsx` | `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`, `DropdownMenuRadioGroup`, `DropdownMenuRadioItem`, `DropdownMenuSeparator`, `DropdownMenuLabel`                                     | Standard Radix DropdownMenu props; content defaults `sideOffset={6}`, `align="end"`                 | Portaled menu `z-50 min-w-44 rounded-control border --border bg-surface p-1.5 shadow-popover`; items height `--control-height`, highlight `--surface-elevated`; radio items reserve left space for a `Check` indicator; separators and labels styled; Escape restores focus to trigger via Radix.                                                                                                                                          |
| `tooltip.tsx`       | `TooltipProvider`, `Tooltip`, `TooltipTrigger`, `TooltipContent`                                                                                                                                                      | Provider `delayDuration` default 300; content `sideOffset` default 6                                | Provider wraps app root inside `ThemeProvider`; content portaled `z-50 rounded-control border --border bg-surface-elevated px-2.5 py-1.5 text-helper text-ink shadow-card`.                                                                                                                                                                                                                                                                |
| `alert.tsx`         | `Alert`, `AlertTitle`, `AlertDescription`, `AlertVariant`                                                                                                                                                             | `variant`: info (default), warning, danger, success                                                 | `role` defaults to `alert` for danger and `status` for info/warning/success (overridable); rounded-card bordered row with variant bg/ink; title `<h3>` label semibold; description helper lead-relaxed.                                                                                                                                                                                                                                    |
| `badge.tsx`         | `Badge`, `BadgeVariant`                                                                                                                                                                                               | `variant`: neutral (default), accent, warning, danger, success                                      | Pill (`rounded-pill px-2 py-0.5 text-badge`); neutral `--surface-elevated`/`--ink-muted`, accent `--accent-subtle`/`--accent-subtle-ink`, status variants use matching bg/ink pairs.                                                                                                                                                                                                                                                       |
| `card.tsx`          | `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`, `CardProps`                                                                                                                        | `padding`: default (`p-5`) or compact (`p-4`)                                                       | `rounded-card border --border bg-surface shadow-card`; header flex column gap 4px; title `<h2>` section-title; description body `--ink-muted`; content and footer `mt-4`; footer flex gap 8px.                                                                                                                                                                                                                                             |
| `separator.tsx`     | `Separator`                                                                                                                                                                                                           | `orientation`: horizontal (default) or vertical; `decorative` default true                          | Uses Radix Separator with `bg-border`; 1px horizontal or vertical hairline.                                                                                                                                                                                                                                                                                                                                                                |

### Layout and theme components

| File                                        | Exports / props                                     | Behavior                                                                                                                                                                                                                                                                   |
| ------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/components/layout/skip-link.tsx`       | `SkipLink` (no props)                               | Visually hidden `a[href="#main-content"]` reading `Skip to main content`, visible on focus.                                                                                                                                                                                |
| `src/components/layout/brand-mark.tsx`      | `BrandMark` (`className?`)                          | 28px inline geometric SVG card + QR finder motif, `aria-hidden="true"`, `currentColor`, no external assets.                                                                                                                                                                |
| `src/components/layout/app-header.tsx`      | `AppHeader`, `AppHeaderProps`                       | Props `headingAs?: "h1" \| "span"` (default `"span"`), `librarySlot?`, `privacyHref?`. Sticky 56px translucent header, brand link `/` `prefetch={false}`, right-aligned optional library slot, optional Privacy link, `ThemeToggle`.                                       |
| `src/components/layout/app-footer.tsx`      | `AppFooter`, `AppFooterProps`                       | Prop `privacyHref?`. Shared privacy promise copy and optional Privacy link, both styled with tokens.                                                                                                                                                                       |
| `src/components/layout/workspace-shell.tsx` | `WorkspaceShell`, `WorkspaceShellProps`             | Props `editorSlot`, `previewSlot`, `exportBarSlot?`, `headingAs?: "h1" \| "span"` (default `"span"`), `librarySlot?`, `privacyHref?`. Single-mount responsive tabs, desktop split grid, dot-grid sticky stage, conditional export bar, skip link and shared header/footer. |
| `src/components/theme/theme-provider.tsx`   | `ThemeProvider`, `useTheme`, `applyThemeToDocument` | Context `{ preference, resolvedTheme, setPreference }`; wraps children in `TooltipProvider`; deterministic SSR defaults and external-store sync as described above; `useTheme` throws `useTheme must be used within ThemeProvider` outside provider.                       |
| `src/components/theme/theme-toggle.tsx`     | `ThemeToggle` (no props)                            | Icon-only secondary `Button size="icon"` with `aria-label="Color theme"` and `DropdownMenu` radio items System/Light/Dark; uses `parseThemePreference` and `useTheme`; Lucide icons `Monitor`, `Sun`, `Moon`.                                                              |

Additional helpers: `src/lib/cn.ts` merges classes with `clsx` and `tailwind-merge`, extending the text-size group so custom text tokens (`page-title`, `page-title-lg`, `section-title`, `body`, `label`, `helper`, `mono`, `badge`) survive merges with text color utilities. `src/lib/theme.ts` exports `ThemePreference`, `ResolvedTheme`, `THEME_STORAGE_KEY`, `THEME_META_COLOR`, `THEME_INIT_SCRIPT`, `parseThemePreference`, `resolveTheme`. `src/lib/templates.ts` is pure TypeScript with zero React/DOM imports and is tested in Vitest's `node` project.

## Card presets

`src/lib/templates.ts` defines all five presets in `TEMPLATE_IDS` order (`TEMPLATE_LIST` preserves that order). Every preset uses a minimum quiet zone of 4 modules (`quietZoneMinModules: 4`). `minimal-light` reads `accentColor`, `backgroundColor`, and `cornerRadius` directly from `DEFAULT_CARD_VALUES` in `src/lib/schema.ts`. `getTemplate(id)` is a strict lookup that throws `RangeError("Unknown card template")` on an unknown id; validate untrusted IDs with `CardRecordSchema` first.

| Template ID      | Name           | Description                                              | Card background | QR/accent | `cornerRadius` | QR dot / corner square / corner dot | Frame style      | Logo cutout | Scales QR dots | Default contrast |
| ---------------- | -------------- | -------------------------------------------------------- | --------------- | --------- | -------------- | ----------------------------------- | ---------------- | ----------- | -------------- | ---------------- |
| `minimal-light`  | Minimal Light  | Crisp white card with sharp black square modules         | `#FFFFFF`       | `#111827` | `0`            | `square` / `square` / `square`      | `clean`          | `square`    | `false`        | `17.74:1`        |
| `midnight-dark`  | Midnight Dark  | Deep slate card with bright modules and soft eyes        | `#0F172A`       | `#F8FAFC` | `8`            | `square` / `extra-rounded` / `dot`  | `clean`          | `rounded`   | `false`        | `17.06:1`        |
| `rounded-modern` | Rounded Modern | Off white card with dotted modules and rounded eyes      | `#F8FAFC`       | `#1E293B` | `16`           | `dots` / `extra-rounded` / `dot`    | `soft-card`      | `rounded`   | `true`         | `13.98:1`        |
| `framed-border`  | Framed Border  | White card with a thin inset cobalt hairline border      | `#FFFFFF`       | `#1D4ED8` | `8`            | `square` / `square` / `square`      | `inset-hairline` | `square`    | `false`        | `6.70:1`         |
| `soft-accent`    | Soft Accent    | Pale blue tint with rounded navy modules and pill cutout | `#EFF6FF`       | `#1E3A8A` | `16`           | `rounded` / `extra-rounded` / `dot` | `soft-card`      | `pill`      | `true`         | `9.52:1`         |

Frame, cutout, and radius rules matching code:

- `inset-hairline` uses `FRAME_INSET = { insetPercent: 6, strokeWidthPxAt300Dpi: 4 }`: draw the frame 6% inside the trim area with a 4px stroke at 300 dpi, scaled proportionally in preview, colored with the preset's `accentColor`. Only `framed-border` defines `frameInset`; the other presets use `clean` or `soft-card`.
- Logo cutout radii: `square` = 0% of logo box width, `rounded` = 20% of logo box width, `pill` = 9999px capsule. `midnight-dark`/`rounded-modern` use rounded; `soft-accent` uses pill; `minimal-light`/`framed-border` use square.
- `cornerRadiusScalesQrDots`: `true` for `rounded-modern` and `soft-accent`, `false` for the other three.
- `getCardFrameRadiusPx(cornerRadius, includeBleed)`: returns `0` when `includeBleed` is `true` or when `cornerRadius` is non-finite; otherwise returns the clamped integer `Math.min(24, Math.max(0, Math.round(cornerRadius)))` in CSS px for display preview.
- Type unions: `QrDotType = 'square' | 'dots' | 'rounded'`, `QrCornerSquareType = 'square' | 'extra-rounded'`, `QrCornerDotType = 'square' | 'dot'`, `CardFrameStyle = 'clean' | 'inset-hairline' | 'soft-card'`, `LogoCutoutShape = 'square' | 'rounded' | 'pill'`.

## Verified WCAG 2.1 contrast audit

All ratios below were computed with the WCAG 2.1 relative luminance formula `(L1 + 0.05) / (L2 + 0.05)`. Token values are kept in sync with `src/app/globals.css`; preset values with `src/lib/templates.ts`.

### Light mode token pairs

| Pair                                        | Foreground | Background | Ratio     | Threshold | Result |
| ------------------------------------------- | ---------- | ---------- | --------- | --------- | ------ |
| Primary text on canvas                      | `#0F172A`  | `#F8FAFC`  | `17.06:1` | `4.5:1`   | Pass   |
| Primary text on surface                     | `#0F172A`  | `#FFFFFF`  | `17.85:1` | `4.5:1`   | Pass   |
| Muted text on canvas                        | `#475569`  | `#F8FAFC`  | `7.24:1`  | `4.5:1`   | Pass   |
| Muted text on surface                       | `#475569`  | `#FFFFFF`  | `7.58:1`  | `4.5:1`   | Pass   |
| Muted text on preview stage                 | `#475569`  | `#EEF2F6`  | `6.74:1`  | `4.5:1`   | Pass   |
| Subtle text on surface                      | `#64748B`  | `#FFFFFF`  | `4.76:1`  | `4.5:1`   | Pass   |
| Subtle text on canvas                       | `#64748B`  | `#F8FAFC`  | `4.55:1`  | `4.5:1`   | Pass   |
| Subtle text on elevated surface (forbidden) | `#64748B`  | `#F1F5F9`  | `4.34:1`  | `4.5:1`   | Fail   |
| Subtle text on preview stage (forbidden)    | `#64748B`  | `#EEF2F6`  | `4.23:1`  | `4.5:1`   | Fail   |
| Muted text on elevated surface              | `#475569`  | `#F1F5F9`  | `6.92:1`  | `4.5:1`   | Pass   |
| Primary button ink on fill                  | `#FFFFFF`  | `#0F172A`  | `17.85:1` | `4.5:1`   | Pass   |
| Primary button hover ink on fill            | `#FFFFFF`  | `#1E293B`  | `14.63:1` | `4.5:1`   | Pass   |
| Accent link on surface                      | `#1D4ED8`  | `#FFFFFF`  | `6.70:1`  | `4.5:1`   | Pass   |
| Accent link on canvas                       | `#1D4ED8`  | `#F8FAFC`  | `6.41:1`  | `4.5:1`   | Pass   |
| Accent subtle text on fill                  | `#1E40AF`  | `#EFF6FF`  | `8.01:1`  | `4.5:1`   | Pass   |
| Solid accent button ink on fill             | `#FFFFFF`  | `#1D4ED8`  | `6.70:1`  | `4.5:1`   | Pass   |
| Accent hover fill with white ink            | `#FFFFFF`  | `#1E40AF`  | `8.72:1`  | `4.5:1`   | Pass   |
| Danger alert text on background             | `#991B1B`  | `#FEF2F2`  | `7.60:1`  | `4.5:1`   | Pass   |
| Danger solid button ink on fill             | `#FFFFFF`  | `#B91C1C`  | `6.47:1`  | `4.5:1`   | Pass   |
| Danger hover fill with white ink            | `#FFFFFF`  | `#991B1B`  | `8.31:1`  | `4.5:1`   | Pass   |
| Warning alert text on background            | `#92400E`  | `#FFFBEB`  | `6.84:1`  | `4.5:1`   | Pass   |
| Success alert text on background            | `#065F46`  | `#ECFDF5`  | `7.29:1`  | `4.5:1`   | Pass   |
| Invalid border on surface                   | `#B91C1C`  | `#FFFFFF`  | `6.47:1`  | `3.0:1`   | Pass   |
| Invalid helper text on canvas               | `#B91C1C`  | `#F8FAFC`  | `6.18:1`  | `4.5:1`   | Pass   |
| Control border on surface                   | `#64748B`  | `#FFFFFF`  | `4.76:1`  | `3.0:1`   | Pass   |
| Control border on canvas                    | `#64748B`  | `#F8FAFC`  | `4.55:1`  | `3.0:1`   | Pass   |
| Control border on elevated surface          | `#64748B`  | `#F1F5F9`  | `4.34:1`  | `3.0:1`   | Pass   |

### Dark mode token pairs

| Pair                               | Foreground | Background | Ratio     | Threshold | Result |
| ---------------------------------- | ---------- | ---------- | --------- | --------- | ------ |
| Primary text on canvas             | `#F1F5F9`  | `#0B1120`  | `17.19:1` | `4.5:1`   | Pass   |
| Primary text on surface            | `#F1F5F9`  | `#111827`  | `16.19:1` | `4.5:1`   | Pass   |
| Muted text on canvas               | `#CBD5E1`  | `#0B1120`  | `12.68:1` | `4.5:1`   | Pass   |
| Muted text on preview stage        | `#CBD5E1`  | `#162033`  | `10.98:1` | `4.5:1`   | Pass   |
| Subtle text on canvas              | `#94A3B8`  | `#0B1120`  | `7.34:1`  | `4.5:1`   | Pass   |
| Subtle text on surface             | `#94A3B8`  | `#111827`  | `6.92:1`  | `4.5:1`   | Pass   |
| Subtle text on elevated surface    | `#94A3B8`  | `#1E293B`  | `5.71:1`  | `4.5:1`   | Pass   |
| Subtle text on preview stage       | `#94A3B8`  | `#162033`  | `6.36:1`  | `4.5:1`   | Pass   |
| Primary button ink on fill         | `#0F172A`  | `#F8FAFC`  | `17.06:1` | `4.5:1`   | Pass   |
| Primary button hover ink on fill   | `#0F172A`  | `#E2E8F0`  | `14.48:1` | `4.5:1`   | Pass   |
| Accent link and focus on surface   | `#60A5FA`  | `#111827`  | `6.98:1`  | `4.5:1`   | Pass   |
| Accent link and focus on canvas    | `#60A5FA`  | `#0B1120`  | `7.41:1`  | `4.5:1`   | Pass   |
| Accent link on elevated surface    | `#60A5FA`  | `#1E293B`  | `5.75:1`  | `4.5:1`   | Pass   |
| Accent subtle text on fill         | `#93C5FD`  | `#172554`  | `8.15:1`  | `4.5:1`   | Pass   |
| Solid accent button ink on fill    | `#0F172A`  | `#60A5FA`  | `7.02:1`  | `4.5:1`   | Pass   |
| Accent hover fill with dark ink    | `#0F172A`  | `#93C5FD`  | `9.90:1`  | `4.5:1`   | Pass   |
| Danger alert text on background    | `#FCA5A5`  | `#450A0A`  | `8.51:1`  | `4.5:1`   | Pass   |
| Danger solid button ink on fill    | `#FFFFFF`  | `#B91C1C`  | `6.47:1`  | `4.5:1`   | Pass   |
| Danger hover fill with white ink   | `#FFFFFF`  | `#991B1B`  | `8.31:1`  | `4.5:1`   | Pass   |
| Warning alert text on background   | `#FCD34D`  | `#451A03`  | `10.39:1` | `4.5:1`   | Pass   |
| Success alert text on background   | `#6EE7B7`  | `#022C22`  | `9.94:1`  | `4.5:1`   | Pass   |
| Invalid border on surface          | `#F87171`  | `#111827`  | `6.41:1`  | `3.0:1`   | Pass   |
| Invalid helper text on canvas      | `#FCA5A5`  | `#0B1120`  | `9.92:1`  | `4.5:1`   | Pass   |
| Control border on canvas           | `#64748B`  | `#0B1120`  | `3.96:1`  | `3.0:1`   | Pass   |
| Control border on surface          | `#64748B`  | `#111827`  | `3.73:1`  | `3.0:1`   | Pass   |
| Control border on elevated surface | `#64748B`  | `#1E293B`  | `3.07:1`  | `3.0:1`   | Pass   |
| Card ring on dark preview stage    | `#64748B`  | `#162033`  | `3.42:1`  | `3.0:1`   | Pass   |

### Card preset default pairs

| Preset ID        | QR foreground | Card background | Contrast  | Threshold | Result |
| ---------------- | ------------- | --------------- | --------- | --------- | ------ |
| `minimal-light`  | `#111827`     | `#FFFFFF`       | `17.74:1` | `4.5:1`   | Pass   |
| `midnight-dark`  | `#F8FAFC`     | `#0F172A`       | `17.06:1` | `4.5:1`   | Pass   |
| `rounded-modern` | `#1E293B`     | `#F8FAFC`       | `13.98:1` | `4.5:1`   | Pass   |
| `framed-border`  | `#1D4ED8`     | `#FFFFFF`       | `6.70:1`  | `4.5:1`   | Pass   |
| `soft-accent`    | `#1E3A8A`     | `#EFF6FF`       | `9.52:1`  | `4.5:1`   | Pass   |

Tonal separation between card edge and preview stage is `1.12:1` for `minimal-light` on `#EEF2F6` and `1.10:1` for `midnight-dark` on `#162033`; the dot grid and `--card-ring` make white cards crisp in light mode and dark cards clearly bounded in dark mode.

## Open follow-ups (not part of Feature 4)

- Feature 6 implements interactive contrast checks in `src/lib/contrast.ts` using these token and preset pairs.
- Feature 11 supplies `privacyHref="/privacy/"` to `WorkspaceShell` (and header/footer) once the privacy route exists; Feature 4 deliberately omits the link.
- `AGENTS.md` is updated during `/sync` after this feature lands.
