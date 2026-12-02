# Warm Kitchen UI Redesign Spec

## Summary

Redesign the Smart Cooking frontend from the default shadcn/ui blue admin-panel aesthetic to an appetizing, kitchen-appropriate atmosphere using an amber-caramel warm color palette and Material Design 3 component patterns. Covers both light and dark modes.

## Design Decisions

| Dimension            | Choice                                                                          |
| -------------------- | ------------------------------------------------------------------------------- |
| Scope                | Deep redesign (colors, typography, components, backgrounds, layout refinements) |
| Light palette        | Amber caramel — primary #E8A838, warm cream backgrounds                         |
| Dark palette         | Neutral dark gray (#1A1A1A) with high-contrast white text, amber accents        |
| Component style      | Material Design 3 — elevation system, 5-level buttons, chip-style badges        |
| Typography           | System rounded fonts with M3 type scale                                         |
| Background treatment | Subtle radial gradients + low-opacity food emoji watermarks                     |

## 1. Color System

### 1.1 Light Mode CSS Variables

Replace all HSL variables in `apps/web/src/index.css` `:root` block:

```css
:root {
  --background: 40 33% 98%;        /* #FFFDF7 炼乳白 */
  --foreground: 20 30% 12%;        /* #3E2723 深可可 */
  --card: 0 0% 100%;               /* #FFFFFF 纯白卡片 */
  --card-foreground: 20 30% 12%;   /* #3E2723 */
  --popover: 0 0% 100%;
  --popover-foreground: 20 30% 12%;
  --primary: 39 77% 56%;           /* #E8A838 琥珀金 */
  --primary-foreground: 20 30% 12%; /* #3E2723 */
  --secondary: 48 87% 93%;         /* #FFF8E1 暖奶油 */
  --secondary-foreground: 39 60% 28%; /* #8B6914 */
  --muted: 40 43% 95%;             /* #FDF5E6 杏仁白 */
  --muted-foreground: 35 25% 45%;  /* #96713F 驼色 */
  --accent: 36 90% 92%;            /* #FFF3E0 暖杏 */
  --accent-foreground: 20 30% 12%;
  --destructive: 0 65% 55%;
  --destructive-foreground: 0 0% 98%;
  --border: 40 55% 85%;            /* #F0D9A0 淡焦糖 */
  --input: 40 55% 85%;
  --ring: 39 77% 56%;              /* #E8A838 */
  --radius: 0.75rem;               /* Increased from 0.5rem */
}
```

### 1.2 Dark Mode CSS Variables

Replace the `.dark` block:

```css
.dark {
  --background: 0 0% 10%;          /* #1A1A1A 中性深灰 */
  --foreground: 0 0% 98%;          /* #FAFAFA 纯白正文 */
  --card: 0 0% 15%;                /* #252525 卡片表面 */
  --card-foreground: 0 0% 98%;
  --popover: 0 0% 15%;
  --popover-foreground: 0 0% 98%;
  --primary: 39 77% 56%;           /* #E8A838 琥珀金不变 */
  --primary-foreground: 30 25% 9%; /* #1E1810 深棕 */
  --secondary: 36 25% 14%;         /* #2C2418 暖暗色 */
  --secondary-foreground: 39 40% 78%; /* #E8C9A0 */
  --muted: 0 0% 18%;               /* #2A2A2A */
  --muted-foreground: 0 0% 63%;    /* #A0A0A0 */
  --accent: 36 25% 14%;
  --accent-foreground: 0 0% 98%;
  --destructive: 0 55% 40%;
  --destructive-foreground: 0 0% 98%;
  --border: 0 0% 20%;              /* #333333 */
  --input: 0 0% 20%;
  --ring: 39 77% 56%;
}
```

## 2. Typography

- Use system font stack (existing `-apple-system, BlinkMacSystemFont, "Segoe UI", ...`), which already provides rounded feel on modern OSes
- Apply Material Design 3 type scale:
  - Display (h1): text-2xl font-bold (24px/700)
  - Headline (card title): text-lg font-semibold (18px/600)
  - Title (section label): text-base font-semibold (16px/600)
  - Body: text-sm (14px)
  - Label (overline): text-xs font-semibold tracking-wide uppercase (12px/600)
- Existing heading elements already match the M3 scale — no size changes needed for any heading
- Existing Label component at `apps/web/src/components/ui/label.tsx` is reused as-is

## 3. Component Style — Material Design 3

### 3.1 Button

Five-level M3 button system:

- **Filled (Primary):** `rounded-full bg-primary text-primary-foreground font-semibold shadow-sm`
- **Tonal (Elevated):** `rounded-full bg-secondary text-secondary-foreground font-semibold border border-border shadow-sm`
- **Outlined:** `rounded-full bg-transparent text-secondary-foreground font-semibold border border-border`
- **Text:** `rounded-full bg-transparent text-muted-foreground font-semibold`
- **FAB (extended):** `rounded-2xl bg-primary text-primary-foreground font-semibold shadow-md`

Update `apps/web/src/components/ui/button.tsx` variants to match.

### 3.2 Card

Material elevated surface with subtle shadow:

- `rounded-xl` (12px) border-radius
- White surface in light, #252525 in dark
- Subtle box-shadow: `0 1px 3px rgba(0,0,0,0.06)` light / `0 1px 3px rgba(0,0,0,0.3)` dark
- CardHeader: overline label + title in foreground, no separated background
- CardContent: body text in muted-foreground

Update `apps/web/src/components/ui/card.tsx`.

### 3.3 Badge / Chip

Material chip style with smaller rounded corners:

- `rounded-md` (8px) — not pill/capsule
- `px-3 py-1` padding
- `text-xs font-semibold`
- Default variant: `bg-primary text-primary-foreground`
- Secondary variant: `bg-primary/15 text-secondary-foreground`
- Outline variant: `bg-transparent text-secondary-foreground border border-border`

Update `apps/web/src/components/ui/badge.tsx`.

### 3.4 Input

Material outlined text field:

- `rounded-lg` (8px)
- 1px border-border in resting, 2px border-primary + ring glow on focus
- Support label and supporting text via Label component

Update `apps/web/src/components/ui/input.tsx`.

### 3.5 Navigation (Layout)

Keep the current 224px (`md:w-56`) desktop sidebar width, updated with M3 styling:

- Sidebar background: `bg-card` (inherits from CSS vars, white in light / #252525 in dark)
- Sidebar border-right: `border-border`
- Active nav item: `bg-secondary text-secondary-foreground rounded-xl font-semibold`
- Inactive nav item: `text-muted-foreground hover:bg-accent hover:text-accent-foreground rounded-xl`
- Logo area (top): `border-b border-border`
- Bottom actions (theme toggle, logout): `border-t border-border`
- Nav items use `rounded-xl` (12px) matching card radius, with `px-3 py-2` spacing

Mobile bottom tab bar (existing, `md:hidden`):

- Same warm `bg-card` background and `border-t border-border`
- Active: `text-primary`, inactive: `text-muted-foreground`
- No layout changes — styling only

Update `apps/web/src/components/Layout.tsx`.

### 3.6 Elevation System

Apply M3 elevation levels via Tailwind shadow classes:

| Level | Usage            | Shadow      |
| ----- | ---------------- | ----------- |
| L1    | Cards, surfaces  | `shadow-sm` |
| L2    | Elevated buttons | `shadow-md` |
| L3    | Dialogs, FAB     | `shadow-lg` |

### 3.7 Dialog

M3 dialog with L3 elevation and rounded surface:

- `rounded-xl` (12px) matching card radius
- Background: `bg-card` (white in light, #252525 in dark)
- Box-shadow: `shadow-lg` (L3 elevation)
- Backdrop: existing semi-transparent overlay, no change needed
- DialogHeader title: `text-lg font-semibold` in foreground color
- DialogHeader description: `text-sm text-muted-foreground`
- DialogFooter: right-aligned action buttons, `gap-2`
- Confirmation dialogs (delete/archive): destructive button variant

Update `apps/web/src/components/ui/dialog.tsx`.

### 3.8 Component Inventory

All shadcn/ui components currently present in `apps/web/src/components/ui/`:

| Component | File         | Needs Update?                                                        |
| --------- | ------------ | -------------------------------------------------------------------- |
| `button`  | `button.tsx` | **Yes** — M3 five-level variants                                     |
| `card`    | `card.tsx`   | **Yes** — M3 elevated surface                                        |
| `badge`   | `badge.tsx`  | **Yes** — M3 chip style                                              |
| `input`   | `input.tsx`  | **Yes** — M3 outlined style                                          |
| `dialog`  | `dialog.tsx` | **Yes** — L3 elevation + rounded corners                             |
| `label`   | `label.tsx`  | No — inherits CSS vars, styling is fine                              |
| `select`  | `select.tsx` | No — native `<select>`, inherits border/radius/focus from input vars |
| `tabs`    | `tabs.tsx`   | No — uses CSS vars, already neutral                                  |

All components use Tailwind classes bound to CSS variables (`bg-card`, `text-foreground`, `border-border`, `bg-primary`, etc.). Updating the CSS variables alone will cascade through every component. Only components with explicit Tailwind classes for border-radius, shadow, padding, or variant-specific colors need direct edits.

## 4. Background & Decorative Elements

### 4.1 Gradient Overlay

Add to `index.css` body or main wrapper:

```css
body {
  background: linear-gradient(
    180deg,
    hsl(var(--secondary)) 0%,
    hsl(var(--background)) 40%,
    hsl(var(--accent)) 100%
  );
}
```

Dark mode: solid background, no gradient needed.

### 4.2 Food Emoji Watermark

Add a fixed, non-interactive decorative layer to the main content area via CSS pseudo-elements on `body` or a dedicated wrapper:

**Light mode radial glow (top-right corner):**

```css
.main-decoration::before {
  content: "";
  position: fixed;
  top: 0;
  right: 0;
  width: 300px;
  height: 300px;
  background: radial-gradient(
    circle,
    rgba(232, 168, 56, 0.06) 0%,
    transparent 70%
  );
  pointer-events: none;
  z-index: 0;
}
```

**Food emoji scatter (light mode only, fixed position, very low opacity):**

- Emojis: 🥬 (top-left 15%/10%), 🥩 (bottom-right 85%/80%), 🍳 (top-right 80%/15%), 🍅 (bottom-left 10%/85%)
- Implementation: CSS `::after` pseudo-elements or a `<div aria-hidden="true">` in the Layout component
- Opacity: 0.06 in light mode, hidden in dark mode
- `pointer-events: none; position: fixed; z-index: 0` — no interference with interactions
- Font size: ~120px for each emoji

This is a committed deliverable.

## 5. Page-Level Changes

### 5.1 Today (`pages/Today.tsx`)

- Phase badge: M3 chip style
- Input fields: M3 outlined
- Recipe cards: M3 elevated card with overline header
- Ingredient tags: M3 chips (filled for required, tinted for optional)
- Action buttons: Filled/Tonal/Outlined per M3 hierarchy
- Step list items: bordered rows with rounded corners

### 5.2 Recipes (`pages/Recipes.tsx`)

- Recipe list items: M3 elevated surface rows
- Selection state: `border-primary bg-primary/5`
- Batch delete: Destructive tonal button
- Detail dialog: M3 dialog (L3 elevation)

### 5.3 Ingredients (`pages/Ingredients.tsx`)

- Category filter: M3 chips
- Ingredient rows: bordered surfaces
- Add dialog: M3 outlined inputs + filled submit

### 5.4 History (`pages/History.tsx`)

- Session list items: M3 elevated surface rows (`rounded-lg border`)
- Status badges: M3 chips (default=done, secondary=cooking, outline=planning)
- "Read-only" badge: outline variant
- Batch delete button: destructive variant
- Detail dialog: M3 dialog (inherits from updated dialog.tsx)
- Empty state: centered icon + muted-foreground text

### 5.5 Resources (`pages/Resources.tsx`)

- Tabs component: inherits CSS vars, already neutral — no changes needed
- Resource cards grouped by type: M3 elevated cards
- Resource rows within cards: `rounded-md border` with edit/delete ghost buttons
- Add/Edit resource dialog: M3 outlined inputs + M3 select + filled submit button
- Device rows: same row style as resources
- Seed dialog (first-run): M3 dialog, no special treatment needed

### 5.6 Settings (`pages/Settings.tsx`)

- Section cards (LLM, Theme, Data, Health, About): M3 elevated cards
- Theme toggle buttons: M3 tonal/outlined buttons (already uses `variant={theme === "light" ? "default" : "outline"}`)
- Database import label: styled to match M3 tonal button
- Health status badge: M3 chip (default=online, destructive=offline)
- Select dropdowns: inherit CSS vars, no direct styling needed

### 5.7 Login (`pages/Login.tsx`)

- Centered card: M3 elevated card (already uses Card component, inherits updates)
- ChefHat icon circle: `bg-primary/15` (inherits new warm amber)
- Form inputs: M3 outlined (inherits from updated input.tsx)
- Submit button: M3 filled button, full-width (inherits from updated button.tsx)
- Error message: `text-destructive`, no style changes needed

## 6. Implementation Plan

### Phase 1: Foundation

1. Update `index.css` — replace `:root` and `.dark` CSS variables
2. Add gradient background + decoration layer CSS
3. Verify both light and dark modes render correctly

### Phase 2: Base Components

4. Update `button.tsx` — M3 five-level variants
5. Update `card.tsx` — M3 elevated surface
6. Update `badge.tsx` — M3 chip style
7. Update `input.tsx` — M3 outlined text field
8. Update `dialog.tsx` — L3 elevation

### Phase 3: Layout & Pages

9. Update `Layout.tsx` — M3 navigation rail styling
10. Verify all pages inherit new component styles
11. Add decoration elements to main content area
12. Fine-tune spacing and contrast across pages

### Phase 4: Polish

13. Review all pages in both light and dark modes
14. Fix any contrast or layout issues
15. Test responsive (mobile tab bar)

## 7. Verification

- [ ] Light mode: all pages render with warm amber palette, readable contrast
- [ ] Dark mode: neutral gray background, white text at ~12:1 contrast, amber accents visible
- [ ] All interactive states: hover, focus, active, disabled work correctly
- [ ] Mobile bottom tab bar inherits theme colors
- [ ] All existing functionality preserved (manual smoke test: generate recipe, save recipe, schedule, execute cooking)
- [ ] No hardcoded blue/gray colors remain in components
- [ ] All behavioral tests pass (no regressions in data flow or user interactions)
