# MyFit AI — Design System (v4)

Every screen uses only the tokens below. If a value is not in this file, it does not go into a screen.

## 1. Colour

Light theme only. One brand colour, neutrals for almost everything, and semantic colours used sparingly.

| Token | Hex | Use |
|---|---|---|
| `--brand-600` | `#1E7F4F` | Primary buttons, active tab, progress fill (calories) |
| `--brand-700` | `#17663F` | Pressed / hover state of primary |
| `--brand-50` | `#EAF5EE` | Selected backgrounds, soft badges |
| `--protein` | `#B5652A` | Protein progress and value |
| `--water` | `#2563A6` | Water progress and value |
| `--ink-900` | `#1A1F1C` | Headings, primary text |
| `--ink-600` | `#56605A` | Body text, labels |
| `--ink-400` | `#8A948E` | Helper text, placeholders, inactive icons |
| `--line` | `#E2E7E4` | Borders and dividers |
| `--surface` | `#FFFFFF` | Cards, sheets, inputs |
| `--canvas` | `#F5F7F6` | App background |
| `--warning-fg / bg` | `#8A5A00` / `#FFF3DC` | Warnings (unsafe plan pace) |
| `--danger-fg / bg` | `#B3361F` / `#FCEBE7` | Errors, delete, high-calorie alert |
| `--info-fg / bg` | `#2563A6` / `#E8F0FA` | Neutral notices |

Contrast: all text pairs meet WCAG AA (4.5:1 for body text).

## 2. Typography

Font: **Inter** (Latin), with **Noto Sans Sinhala** and **Noto Sans Tamil** as fallbacks so every script renders with the same weight.

| Role | Size / line height | Weight |
|---|---|---|
| Display (big numbers) | 32 / 40 | 700 |
| Title (screen title) | 20 / 28 | 600 |
| Section heading | 16 / 24 | 600 |
| Body | 15 / 22 | 400 |
| Label / button | 14 / 20 | 500–600 |
| Caption (helper, units) | 12 / 16 | 400 |

Numbers use tabular figures (`font-variant-numeric: tabular-nums`) so values do not jump.

## 3. Spacing and layout

4 px base grid: `4, 8, 12, 16, 24, 32, 48`.

- Screen gutter: 16 px on phones, 24 px from 768 px wide.
- Card padding: 16 px. Gap between cards: 16 px. Gap inside a card: 12 px.
- Maximum content width: 640 px, centred.

## 4. Shape and elevation

- Radius: 6 px (inputs, chips), 8 px (buttons), 12 px (cards, sheets). Circles only for avatars and icon buttons on photos.
- Cards: 1 px `--line` border, no shadow.
- Elevation: one shadow only, for dialogs and the toast: `0 8px 24px rgba(20, 30, 24, 0.14)`.
- No gradients. No glow. No decorative shapes.

## 5. Buttons

| Variant | Height | Style | Use |
|---|---|---|---|
| Primary | 44 px | Filled `--brand-600`, white text | The one main action on a screen |
| Secondary | 44 px | 1 px `--line` border, `--ink-900` text | Other actions |
| Ghost / text | 36 px | Brand-coloured text, no border | Inline links such as "See all" |
| Icon | 40 px square | Transparent, 24 px icon | Toolbar actions |
| Destructive | 44 px | Text `--danger-fg`, border `--danger-fg` | Delete, reset |

States: hover darkens by one step; focus shows a 2 px `--brand-600` outline offset 2 px; disabled uses 40% opacity. Minimum touch target 44 px on mobile.

## 6. Icons

One set: outline icons on a 24 px grid, 1.75 px stroke, round caps and joins. Inline SVG from `js/icons.js` (never emoji for UI controls). Emoji are allowed only inside food names and Miko's speech.

## 7. Inputs and forms

- Label above the input, 14 px, `--ink-600`.
- Input: 44 px high, 1 px `--line` border, 8 px radius, 15 px text.
- Focus: border `--brand-600` plus 3 px `--brand-50` ring.
- Error: border `--danger-fg`, helper text in `--danger-fg` below.
- Helper text: 12 px `--ink-400`.

## 8. Navigation

- **Top app bar**: 56 px. Title on the left, up to two icon actions on the right. Background white, 1 px bottom border.
- **Bottom tab bar** (phones and tablets): five tabs, 64 px high, icon 24 px over a 12 px label. Active tab uses `--brand-600` for icon and label, with a 2 px top indicator. No floating or raised buttons.
- **Tabs**: Home, Statistics, Scan, Miko (AI chat), Profile.
- On wide screens (768 px and up) the tab bar moves to a left rail, 72 px wide, with the same five items.

## 9. Components

| Component | Spec |
|---|---|
| Card | Surface, 1 px `--line` border, 12 px radius, 16 px padding |
| List row | 56 px minimum, 16 px horizontal padding, chevron or action on the right |
| Stat | Label 12 px `--ink-400` above a 32 px tabular number |
| Progress bar | 6 px high, 3 px radius, track `--line`, fill in the metric colour |
| Segmented control | 40 px, 2 segments, selected segment white on `--brand-50` with brand text |
| Chip | 32 px, 6 px radius, `--canvas` fill, selected uses `--brand-50` and brand text |
| Dialog / sheet | Surface, 12 px radius, shadow from section 4, 20 px padding |
| Toast | Ink-900 background, white 14 px text, bottom centre, 4 s |
| Empty state | Icon 32 px `--ink-400`, one line of text, one primary button |
| Badge | 20 px high, 4 px radius, semantic colours |

## 10. Motion

Only functional motion: progress bars animate in 300 ms, sheets slide in 200 ms ease-out, tab changes do not animate. Honour `prefers-reduced-motion`.

## 11. Accessibility

Every icon-only button has an `aria-label`. Focus is always visible. Tap targets are at least 44 px. Text scales up to 200% without clipping. All three languages use the same layout rules.
