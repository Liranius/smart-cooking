# Warm Kitchen UI Redesign Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the Smart Cooking frontend from blue shadcn/ui admin-panel aesthetic to an appetizing amber-caramel Material Design 3 kitchen app.

**Architecture:** Pure CSS/system update — replace root CSS variables in `index.css`, then cascade M3 styling through individual shadcn/ui component files (button, card, badge, input, dialog). All existing page logic is untouched; only visual presentation changes.

**Tech Stack:** React, TypeScript, Tailwind CSS, shadcn/ui (CSS-variable-driven), Vite

---

## Chunk 1: Foundation — CSS Variables & Background

### Task 1: Update CSS Variables and Background

**Files:**

- Modify: `apps/web/src/index.css`

- [ ] **Step 1: Replace `:root` CSS variables with amber-caramel palette**

In `apps/web/src/index.css`, replace lines 6-27 (the entire `:root` block):

```css
:root {
  --background: 40 33% 98%;
  --foreground: 20 30% 12%;
  --card: 0 0% 100%;
  --card-foreground: 20 30% 12%;
  --popover: 0 0% 100%;
  --popover-foreground: 20 30% 12%;
  --primary: 39 77% 56%;
  --primary-foreground: 20 30% 12%;
  --secondary: 48 87% 93%;
  --secondary-foreground: 39 60% 28%;
  --muted: 40 43% 95%;
  --muted-foreground: 35 25% 45%;
  --accent: 36 90% 92%;
  --accent-foreground: 20 30% 12%;
  --destructive: 0 65% 55%;
  --destructive-foreground: 0 0% 98%;
  --border: 40 55% 85%;
  --input: 40 55% 85%;
  --ring: 39 77% 56%;
  --radius: 0.75rem;
}
```

- [ ] **Step 2: Replace `.dark` CSS variables with high-contrast dark mode**

Replace lines 29-49 (the entire `.dark` block):

```css
.dark {
  --background: 0 0% 10%;
  --foreground: 0 0% 98%;
  --card: 0 0% 15%;
  --card-foreground: 0 0% 98%;
  --popover: 0 0% 15%;
  --popover-foreground: 0 0% 98%;
  --primary: 39 77% 56%;
  --primary-foreground: 30 25% 9%;
  --secondary: 36 25% 14%;
  --secondary-foreground: 39 40% 78%;
  --muted: 0 0% 18%;
  --muted-foreground: 0 0% 63%;
  --accent: 36 25% 14%;
  --accent-foreground: 0 0% 98%;
  --destructive: 0 55% 40%;
  --destructive-foreground: 0 0% 98%;
  --border: 0 0% 20%;
  --input: 0 0% 20%;
  --ring: 39 77% 56%;
}
```

- [ ] **Step 3: Add warm gradient background and body styling**

Replace the body styling in the `@layer base` block (lines 56-58). Change:

```css
body {
  @apply bg-background text-foreground;
}
```

To:

```css
body {
  @apply bg-background text-foreground;
  background-image: linear-gradient(
    180deg,
    hsl(var(--secondary)) 0%,
    hsl(var(--background)) 40%,
    hsl(var(--accent)) 100%
  );
  background-attachment: fixed;
}

.dark body {
  background-image: none;
}
```

- [ ] **Step 4: Add emoji watermark decorations**

Add at the end of `index.css`:

```css
/* Decorative food emoji watermarks — light mode only */
body::before,
body::after {
  position: fixed;
  pointer-events: none;
  z-index: 0;
  font-size: 120px;
  line-height: 1;
}

body::before {
  content: "🥬";
  top: 10%;
  left: 5%;
  opacity: 0.06;
}

body::after {
  content: "🥩";
  bottom: 15%;
  right: 5%;
  opacity: 0.06;
}

.dark body::before,
.dark body::after {
  opacity: 0;
}

/* Additional emoji: scoped to main content wrapper */
.main-content {
  position: relative;
}

.main-content::before,
.main-content::after {
  position: fixed;
  pointer-events: none;
  z-index: 0;
  font-size: 120px;
  line-height: 1;
}

.main-content::before {
  content: "🍳";
  top: 20%;
  right: 8%;
  opacity: 0.06;
}

.main-content::after {
  content: "🍅";
  bottom: 20%;
  left: 8%;
  opacity: 0.06;
}

.dark .main-content::before,
.dark .main-content::after {
  opacity: 0;
}
```

- [ ] **Step 5: Start dev server and verify light mode renders warm colors**

Run: `cd apps/web && npx vite --port 5173`
Open: `http://localhost:5173/smart-cooking/login`
Expected: Login page has warm cream background, amber-gold primary buttons, warm brown text

- [ ] **Step 6: Switch to dark mode and verify contrast**

Toggle theme to dark mode (Sun/Moon button after login).
Expected: Dark mode has neutral gray (#1A1A1A) background, white text, amber-gold buttons. No contrast issues.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/index.css
git commit -m "feat(web): apply amber-caramel CSS variables and warm kitchen background"
```

---

## Chunk 2: Base Components — Material Design 3 Styling

### Task 2: Update Button Component

**Files:**

- Read: `apps/web/src/components/ui/button.tsx`

- [ ] **Step 1: Read current button component**

Read the file to understand current variant definitions.

- [ ] **Step 2: Update button variants to M3 style**

Change the base button style from `rounded-md` to `rounded-full` (or keep `rounded-md` and adjust variants):

```tsx
// Update the cva base:
const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-full text-sm font-semibold ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-sm hover:bg-primary/90",
        destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        outline: "border border-input bg-transparent text-secondary-foreground hover:bg-accent hover:text-accent-foreground",
        secondary: "bg-secondary text-secondary-foreground shadow-sm border border-border hover:bg-secondary/80",
        ghost: "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-6 py-2",
        sm: "h-9 rounded-full px-4",
        lg: "h-11 rounded-full px-8",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);
```

- [ ] **Step 3: Verify button styling in the app**

Run: `cd apps/web && npx vite --port 5173`
Check: All button variants on Today page (generate, save, regenerate, add ingredient, start cooking)
Expected: Pill-shaped buttons, amber primary filled, cream tonal outlined

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/ui/button.tsx
git commit -m "feat(web): update button to M3 pill-shaped style"
```

### Task 3: Update Card Component

**Files:**

- Read: `apps/web/src/components/ui/card.tsx`

- [ ] **Step 1: Read current card component**

- [ ] **Step 2: Update card to M3 elevated surface style**

Change `rounded-lg` to `rounded-xl` and adjust CardHeader:

```tsx
// Card root:
const Card = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("rounded-xl border bg-card text-card-foreground shadow-sm", className)} {...props} />
  ),
);

// CardHeader:
const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn("flex flex-col space-y-1.5 p-6", className)} {...props} />
  ),
);
```

- [ ] **Step 3: Verify card styling**

Check: Recipe cards on Today page, input card, settings cards.
Expected: 12px rounded corners, subtle warm shadow, white surface on warm background

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/ui/card.tsx
git commit -m "feat(web): update card to M3 elevated surface style"
```

### Task 4: Update Badge Component

**Files:**

- Read: `apps/web/src/components/ui/badge.tsx`

- [ ] **Step 1: Read current badge component**

- [ ] **Step 2: Update badge to M3 chip style**

Change `rounded-full` to `rounded-md` (8px):

```tsx
const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-3 py-1 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground shadow-sm",
        secondary: "border-transparent bg-primary/15 text-secondary-foreground",
        destructive: "border-transparent bg-destructive text-destructive-foreground shadow-sm",
        outline: "text-secondary-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);
```

- [ ] **Step 3: Verify badge styling**

Check: Phase badge on Today page, category chips on Ingredients page, status badges on History page.
Expected: 8px rounded rectangles, not pill-shaped capsules

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/ui/badge.tsx
git commit -m "feat(web): update badge to M3 chip style"
```

### Task 5: Update Input Component

**Files:**

- Read: `apps/web/src/components/ui/input.tsx`

- [ ] **Step 1: Read current input component**

- [ ] **Step 2: Update input to M3 outlined style**

Change `rounded-md` to `rounded-lg`:

```tsx
const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
```

Key changes: `rounded-md` → `rounded-lg`, border already uses `border-input` which inherits warm borders from CSS vars.

- [ ] **Step 3: Verify input styling**

Check: Dish name inputs on Today page, search input on Recipes page, settings inputs.
Expected: 8px rounded corners, warm border color, amber focus ring glow

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/ui/input.tsx
git commit -m "feat(web): update input to M3 outlined style"
```

### Task 6: Update Dialog Component

**Files:**

- Read: `apps/web/src/components/ui/dialog.tsx`

- [ ] **Step 1: Read current dialog component**

- [ ] **Step 2: Update dialog to M3 elevated dialog style**

The dialog is a custom implementation (not Radix). Change line 20: `rounded-lg` → `rounded-xl`, `bg-background` → `bg-card`:

```tsx
// In the Dialog component, line 20, change:
// FROM:
<div className="relative z-50 w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-lg border bg-background p-6 shadow-lg mx-4">
// TO:
<div className="relative z-50 w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-xl border bg-card p-6 shadow-lg mx-4">
```

DialogHeader (title `text-lg font-semibold`), DialogDescription (`text-sm text-muted-foreground`), and DialogFooter (right-aligned with gap) already match the M3 spec — no additional changes needed.

- [ ] **Step 3: Verify dialog styling**

Check: Save recipe dialog on Today page, delete confirmation dialogs, add ingredient dialog.
Expected: 12px rounded corners, white card surface on dark overlay, L3 shadow depth

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/ui/dialog.tsx
git commit -m "feat(web): update dialog to M3 elevated style"
```

---

## Chunk 3: Layout, Pages & Polish

### Task 7: Update Layout Component

**Files:**

- Modify: `apps/web/src/components/Layout.tsx`

- [ ] **Step 1: Add main-content class wrapper to the main area**

Change line 92 from:

```tsx
<main className="flex-1 overflow-auto">
```

To:

```tsx
<main className="main-content flex-1 overflow-auto">
```

This connects the emoji watermark CSS pseudo-elements defined in Task 1 Step 4.

- [ ] **Step 2: Apply M3 sidebar border styling**

Read the sidebar `<aside>` element (line 47). Add `border-border` to the existing border classes:

```tsx
// From:
<aside className="hidden md:flex md:w-56 md:flex-col md:border-r md:bg-card">
// To:
<aside className="hidden md:flex md:w-56 md:flex-col md:border-r md:bg-card border-border">
```

- [ ] **Step 3: Apply M3 nav item styling (rounded-xl, semibold)**

Read the NavLink className (lines 57-64). Update active/inactive styles:

```tsx
// From:
className={({ isActive }) =>
  cn(
    "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
    isActive
      ? "bg-primary/10 text-primary"
      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
  )
}
// To:
className={({ isActive }) =>
  cn(
    "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition-colors",
    isActive
      ? "bg-secondary text-secondary-foreground"
      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
  )
}
```

Key changes:

- `rounded-md` → `rounded-xl`
- `font-medium` → `font-semibold`
- Active: `bg-primary/10 text-primary` → `bg-secondary text-secondary-foreground`

- [ ] **Step 4: Apply border-border to logo and bottom action areas**

Read the logo `<div>` (line 48). Add `border-border`:

```tsx
// From:
<div className="flex h-14 items-center gap-2 border-b px-4">
// To:
<div className="flex h-14 items-center gap-2 border-b border-border px-4">
```

Read the bottom actions `<div>` (line 71). Add `border-border`:

```tsx
// From:
<div className="border-t p-2 space-y-1">
// To:
<div className="border-t border-border p-2 space-y-1">
```

- [ ] **Step 5: Update mobile bottom tab bar styling**

On the mobile tab bar (line ~99), ensure border-border is added:

```tsx
<nav className="fixed bottom-0 left-0 right-0 z-50 flex items-center justify-around border-t border-border bg-card md:hidden">
```

(Remove `safe-area-inset-bottom` if it wasn't there originally — verify against current code.)

- [ ] **Step 6: Verify layout styling**

Check: Desktop sidebar with warm background, active item has cream background with amber-brown text, logo/bottom areas have warm borders, mobile bottom tabs styled correctly.
Switch to dark mode — all styles adapt.

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/components/Layout.tsx
git commit -m "feat(web): apply M3 navigation styling to sidebar and layout"
```

### Task 8: Page-Level Verification & Fine-Tuning

**Files:**

- Review (no changes expected): All pages in `apps/web/src/pages/`

- [ ] **Step 1: Verify Today page**

Open `http://localhost:5173/smart-cooking/today`
Check: Warm gradient background, white elevated cards, amber buttons, M3 chip badges, ingredient tags in warm tones, step list with warm borders. All interactive elements functional.

- [ ] **Step 2: Verify Recipes page**

Open `/smart-cooking/recipes`
Check: Recipe list rows use warm borders, selection highlight is warm amber tint, search input has amber focus ring.

- [ ] **Step 3: Verify Ingredients page**

Open `/smart-cooking/ingredients`
Check: Category filter chips use M3 style, ingredient rows use warm borders, filter active state uses warm amber.

- [ ] **Step 4: Verify History page**

Open `/smart-cooking/history`
Check: Session list rows warm-styled, status badges show correctly.

- [ ] **Step 5: Verify Resources page**

Open `/smart-cooking/resources`
Check: Tabs remain functional and neutral, resource cards use M3 elevated style.

- [ ] **Step 6: Verify Settings page**

Open `/smart-cooking/settings`
Check: All section cards M3-styled, theme buttons correct, health badge styled.

- [ ] **Step 7: Verify Login page**

Open `/smart-cooking/login`
Check: Centered card with warm styling, ChefHat icon has warm amber circle, inputs and button styled correctly.

- [ ] **Step 8: Test dark mode across all pages**

Toggle dark mode on each page.
Check: Neutral dark gray (#1A1A1A), white text, amber accents, readable contrast everywhere.

- [ ] **Step 9: Test mobile responsive**

Resize browser to mobile width.
Check: Bottom tab bar uses warm colors, all pages responsive.

- [ ] **Step 10: Smoke test core flows**

1. Generate a recipe → verify cards render correctly
2. Toggle ingredient optional/required → verify chip colors
3. Edit ingredient amount → verify input styling
4. Save a recipe → verify dialog styling
5. Generate schedule → verify Gantt chart + step list

- [ ] **Step 11: Commit any final adjustments**

```bash
git add apps/web/src/
git commit -m "feat(web): final warm kitchen UI polish across all pages"
```

---

## Verification Checklist

Before marking complete, verify:

- [ ] Light mode: warm amber palette renders correctly on all 7 pages
- [ ] Dark mode: neutral gray (#1A1A1A) background, white text, high contrast
- [ ] All interactive states: hover, focus, active, disabled
- [ ] Mobile bottom tab bar styled correctly
- [ ] All core flows functional (generate, save, schedule, execute)
- [ ] No hardcoded blue/gray colors remain
- [ ] Emoji watermarks visible (light mode) and hidden (dark mode)
