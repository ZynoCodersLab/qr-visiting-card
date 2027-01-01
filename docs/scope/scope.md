# Scope: QR Code Visiting Card Generator

A free public web tool that lets anyone create, customize, save, and export print ready QR visiting cards directly in their browser, with zero backend, no sign up, and no monetization yet.

**Build approach:** Tracer Bullet (vertical slices built end to end through every layer, starting with one narrow working path before widening it).
**Workflow:** GA (after `/develop`, run `/check verify`, `/test`, a fresh model `/check review`, then `/document`, treating most features as needing a spec). The project default level of rigor. `/architect` is the recommended first stop for a feature with a real decision, and skippable when you already know the build. Any feature can carry its own tag (for example `· Beta` or `· Alpha`) to do more or less.

_These are recommendations to keep your build orderly, not requirements. Skip anything that does not fit: if you already know how to build a feature, use `/develop` and skip `/architect`. You decide when a feature is `done`._

## At a glance

| #   | Feature                                 | Phase      | Status      |
| --- | --------------------------------------- | ---------- | ----------- |
| 1   | Stack & architecture                    | Foundation | done        |
| 2   | Coding standards & tooling              | Foundation | done        |
| 3   | Data model & local storage contract     | Foundation | done        |
| 4   | Design system & UI foundation           | Foundation | done        |
| 5   | Core card generator loop                | Slice 1    | in-progress |
| 6   | Card templates & branding controls      | Slice 2    | planned     |
| 7   | Print geometry & PDF export             | Slice 3    | planned     |
| 8   | Vector SVG export                       | Slice 3    | planned     |
| 9   | Saved cards library                     | Slice 4    | planned     |
| 10  | JSON backup & restore                   | Slice 4    | planned     |
| 11  | Privacy page                            | Slice 5    | planned     |
| 12  | SEO, performance & accessibility polish | Slice 5    | planned     |

## Foundations

### 1. Stack & architecture · done

spec [0001](../specs/0001-client-static-web-stack/index.md) · code in src/
Decide the client side static web stack, validation, QR rendering, and export tools (reviewing your draft notes in `qr_code_visiting_card_generator_spec.md`), then scaffold a runnable project so every later slice stands on real structure.
**Done when:** the stack is recorded in a spec, the empty scaffold boots locally, and a production build outputs static files with zero backend dependencies.

- [x] Decide the stack (spec): `/architect stack & architecture`
- [x] Scaffold from the decision: `/develop stack & architecture`

### 2. Coding standards & tooling · done

code in package.json, lefthook.yml, vitest.config.mts, playwright.config.ts
Capture project conventions and tooling choices from the real scaffolded repository, then install lint, formatting, strict type checks, and commit hooks.
**Done when:** root `AGENTS.md` reflects the actual stack, and lint, format, type checks, and commit hooks run clean.

- [x] Capture conventions and tooling choices: `/audit`

### 3. Data model & local storage contract · done

spec [0002](../specs/0002-data-model-storage-contract/index.md) · code in src/lib/
Define the core card record, multi card library structure, schema version, local browser storage limits for embedded logos, and versioned JSON backup envelope so later slices never need a breaking migration.
**Done when:** card fields, multi card storage rules, logo size caps, and backup file structure are recorded in a spec supporting single drafting, multiple saved cards, and safe backup restores.

- [x] Design it (spec): `/architect data model & local storage contract`
- [x] Build it: `/develop data model & local storage contract`
  - [x] Install `zod` and `idb-keyval` and add pure ID, safe JSON, and PNG header helpers (AC-1, AC-2, AC-7, AC-12)
  - [x] Build Zod v4 schemas, website normalization, and JSON backup helpers (AC-1, AC-2, AC-3, AC-5, AC-6, AC-7, AC-9, AC-12)
  - [x] Build `card-store` and `logo-store` adapters with fallback, quarantine, and cross tab events (AC-4, AC-9, AC-10, AC-11, AC-12)
  - [x] Build `library-storage` coordinator with recovery, logo cloning, orphan sweeps, and rollback restores (AC-2, AC-4, AC-5, AC-6, AC-8, AC-9, AC-10, AC-11, AC-12)
- [x] Verify it: `/check verify data model & local storage contract`
- [x] Test it: `/test data model & local storage contract`
- [x] Review it (fresh model): `/check review data model & local storage contract`
- [x] Document it: `/document data model & local storage contract`

### 4. Design system & UI foundation · done

spec [0003](../specs/0003-design-system-ui-foundation/index.md)
Set the visual language, color tokens, typography, spacing, responsive split workspace layout (editor and live preview), accessible base controls, and shared card preset visual rules.
**Done when:** `design.md` covers type, color, spacing, layout, and card preset rules, and base components support keyboard focus, responsive screens, and WCAG AA contrast.

- [x] Design it (spec): `/architect design system & UI foundation`
- [x] Build it: `/develop design system & UI foundation`
  - [x] Install UI packages and add pure `cn`, `theme`, and `templates` helpers with unit tests (AC-4, AC-5, AC-6)
  - [x] Bundle self hosted fonts, `icon.svg`, `.woff2` MIME type, Tailwind v4 tokens, and theme bootstrap in `layout.tsx` (AC-2, AC-3, AC-4, AC-7, AC-10)
  - [x] Add `jsdom` polyfills, `ThemeProvider`, `ThemeToggle`, and all 16 direct import `ui/` primitives with component tests (AC-4, AC-6, AC-10)
  - [x] Build single mount `WorkspaceShell`, update `/` and `not-found.tsx`, and verify responsive, theme, reduced motion, and subpath checks on `out/` (AC-7, AC-8, AC-9, AC-10)
  - [x] Write root `design.md` documenting tokens, contrast ratios, font sizes, theme script hash, components, and card presets (AC-1)
- [x] Verify it: `/check verify design system & UI foundation`
- [x] Test it: `/test design system & UI foundation`
- [x] Review it (fresh model): `/check review design system & UI foundation`
- [x] Document it: `/document design system & UI foundation`

## Slice 1: Core card generator loop

### 5. Core card generator loop · in-progress

spec [0004](../specs/0004-core-card-generator-loop/index.md) · code in src/
The first working thread end to end (and walking skeleton): enter contact details with vCard 3.0 default and a 4.0 toggle, validate inputs, view a live QR preview on the default minimal light preset at US size, auto save and reset locally, and export a 300 DPI single card PNG through a shared rendering module.
**Done when:** a visitor can enter contact details, preview a scannable QR card, reload without losing the draft, reset cleanly, and download a 300 DPI PNG that opens native phone Contacts with name and phone populated.

- [x] Design it (spec): `/architect core card generator loop`
- [x] Build it: `/develop core card generator loop`
  - [x] Install form, store, QR, and test decoder packages and add pure `vcard`, `qr-layout`, and `filename` helpers with unit tests (AC-2, AC-3, AC-7, AC-12)
  - [x] Add client only dynamic `qr-renderer` and offscreen 300 DPI `export-png` modules (AC-6, AC-7)
  - [x] Wire `library-store`, controlled `WorkspaceShell` tabs, `ContactForm`, `CardPreview`, `ExportBar`, and `CardWorkspace` on `/` (AC-1, AC-4, AC-5, AC-6, AC-7, AC-8, AC-9)
  - [x] Add `Reset` confirmation dialog, `StorageNotices` banners, and cross tab change handling (AC-10, AC-11)
  - [x] Add `jsdom` component tests and update `src/app/page.test.tsx` and `e2e/home.spec.ts` with `jsqr` PNG decode checks (AC-12)
- [x] Verify it: `/check verify core card generator loop`
- [x] Test it: `/test core card generator loop`
- [x] Review it (fresh model): `/check review core card generator loop`
- [ ] Document it: `/document core card generator loop`

## Slice 2: Styling, templates & safe branding

### 6. Card templates & branding controls · planned · needs a decision

Widen the card loop with all 5 visual presets (`minimal-light`, `midnight-dark`, `rounded-modern`, `framed-border`, `soft-accent`), accent and background color pickers, corner radius tuning, a non blocking WCAG 4.5:1 contrast warning, and local center logo upload that shrinks the image to fit storage and locks QR error correction to high.
**Done when:** all 5 presets match between live preview and PNG export, low contrast color pairs show a clear non blocking warning, and adding a logo switches error correction to high while remaining scannable on mobile cameras.

- [ ] Design it (spec): `/architect card templates & branding controls`

## Slice 3: Print ready formats & exports

### 7. Print geometry & PDF export · planned · needs a decision

Add physical US (`3.5 x 2 in`) and EU (`85 x 55 mm`) card sizing, bleed and crop mark toggles with preview overlays, and client side PDF export for single cards plus centered A4 and Letter `2 x 5` print sheets with hairline cut marks.
**Done when:** preview overlays track trim, bleed, and crop settings accurately, and A4 and Letter PDF sheets printed at 100% scale measure within `±0.5 mm` of true US or EU card dimensions.

- [ ] Design it (spec): `/architect print geometry & PDF export`

### 8. Vector SVG export · planned · needs a decision

Add standalone vector SVG download alongside PNG and PDF so print shops and designers receive crisp artwork at any scale, matching physical dimensions, quiet zone, bleed, crop marks, and optional embedded logo.
**Done when:** exported SVG files open cleanly in vector editors, preserve physical millimeter dimensions and scan safely, and include bleed, crop marks, and any center logo when enabled.

- [ ] Design it (spec): `/architect vector SVG export`

## Slice 4: Multi card library & backup

### 9. Saved cards library · planned · needs a decision

Let returning visitors create, name, switch, duplicate, and delete multiple visiting cards stored locally in their browser, while keeping the active card auto saved and warning clearly if storage runs low.
**Done when:** multiple named cards persist across reloads, switching, duplicating, and deleting work without data loss, resetting one card leaves others intact, and storage quota errors show a clear recoverable message.

- [ ] Design it (spec): `/architect saved cards library`

### 10. JSON backup & restore · planned · needs a decision

Let visitors export a card or their full saved library to a private JSON file and import it on another device, keeping contact details and logos out of URLs and browser history.
**Done when:** valid JSON backups restore every field, template choice, and logo cleanly with predictable replace or merge behavior, and corrupt, oversized, or unsupported files show a clear error without touching existing drafts.

- [ ] Design it (spec): `/architect json backup & restore`

## Slice 5: Public launch & polish

### 11. Privacy page · planned

Add a simple static privacy route linked from the editor that clearly explains contact details and uploaded logos stay solely on the visitor's device and shows how to clear stored data.
**Done when:** the privacy route is reachable from the app, matches the design system across desktop and mobile, and accurately reflects zero server transmission and local reset behavior.

- [ ] Build it: `/develop privacy page`

### 12. SEO, performance & accessibility polish · planned

Complete public launch readiness across metadata, social preview image, crawl files, semantic landmarks, full keyboard operation, screen reader labeling, WCAG AA contrast, and fast static delivery.
**Done when:** public routes ship complete metadata and a social preview card, core editor and export flows work fully by keyboard with WCAG AA compliance, and the static build passes load and console checks cleanly.

- [ ] Build it: `/develop seo, performance & accessibility polish`

## Deferred

Out of scope for the current build pass, kept so the plan stays honest.

- **Shareable URL link transfer**: encode small text only drafts into a URL fragment without a backend (deferred in favor of private JSON files) · needs a decision
- **Printed contact text on card**: optional visible name, title, and phone laid out alongside the QR code (current MVP stays QR dominant) · needs a decision
- **Offline installable web app**: cache assets after first visit so card generation works without internet · needs a decision
- **Multiple languages & RTL**: translate the editor and support right to left layouts · needs a decision
- **Product analytics & error monitoring**: measure exports and track client errors after launch · needs a decision
- **CSV batch card generation**: generate multi page PDF sheets from a team spreadsheet · needs a decision

## Legend

**The decision box.** Every feature carries at most one decision box, the sub task whose label ends with `(spec)`. Its wording varies (`Design it (spec)` normally, `Decide the stack (spec)` on Stack & architecture), so skills locate it by that `(spec)` suffix, never by an exact label. Every other box is an execution box and `/architect` never ticks one.

**Feature lifecycle**: the scope updates as a feature moves; each row shows what appears and who sets it:

| State                        | Set by                                                                                 | The feature shows                                                                                                                                                                                                                                                   |
| ---------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `planned` · needs a decision | `/scope`                                                                               | one box: `Design it (spec): /architect <feature>`                                                                                                                                                                                                                   |
| `in-progress` (designed)     | **`/architect` at spec capture**                                                       | `Design it` ticked; spec linked; `Build it: /develop <feature>` + **2 to 5 milestones**; the tier's closing boxes (`Verify it` Alpha+, `Test it` Beta+, `Review it` + `Document it` GA); any surfaced follow up enrolled                                            |
| `in-progress` (building)     | `/develop`                                                                             | milestone sub boxes tick one by one; code pointer filled                                                                                                                                                                                                            |
| `in-progress` (verified)     | `/check verify`                                                                        | `Build it` + milestones ticked; `Verify it` ticked                                                                                                                                                                                                                  |
| `done`                       | **you, when you decide it is** (any skill sets it when you say so); `/sync` reconciles | boxes you ran ticked, skipped ones marked skipped; the tier's last stage (`Prototype` → after `/develop`; `Alpha` → after `/check verify`; `Beta`/`GA` → after `/test`, with `Review it` and `Document it` also recommended for `GA`); `/sync` captures conventions |

- **Next step** = the first unticked box (always a command or a tracked milestone).
- **needs a decision** = run `/architect` first; otherwise straight to `/develop` (or `/audit` for standards & tooling). The tag drops once the spec is captured.
- **Atomic build tasks live in the spec's `## Build plan`, not here**: the scope carries only the milestone rollup.
- **Status** `planned` → `in-progress` → `done`, plus `existing` (pre workflow) and `dropped` (removed from scope, kept for history).
- **Approach tag** beside a heading (for example `· Facade`) overrides the project default for that feature; no tag inherits it.
- **Workflow tier tag** beside a heading (for example `· GA`, `· Prototype`) sets that one feature's rigor above or below the project default; no tag inherits the default. It decides the feature's check boxes and each skill's next suggestion.
- **Workflow** (header line) is the project default, what runs after `/develop`: **Prototype** = nothing (trust develop's own build time self check); **Alpha** = `/check verify`; **Beta** = `/check verify` then `/test`; **GA** = adds a fresh model `/check review` then `/document`. A feature built on an unratified decision (an `Assumed` spec) stays flagged, but that never blocks `done`.
- **Pointer line** (`spec <n> · code in <path>`): the spec link added by `/architect`, the code path by `/develop`.
