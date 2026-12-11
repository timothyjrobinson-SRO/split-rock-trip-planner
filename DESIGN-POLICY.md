# Split Rock Outdoors design policy

Based on the SRO Content Hopper, the cleanest of the Split Rock tools. Every Split Rock app
(the Trip Planner first) follows it, so they all look and feel like one family.
In the Trip Planner, the rules live in `src/design.css` and the shared pieces in `src/components/ui.tsx`.

## 1. Principles

1. **Quiet surfaces, one loud colour.** White pages, very light grey panels, hairline borders.
   Pink is the only action colour: buttons, focus, selection, the thing that's "on".
2. **Content first, chrome last.** Headers, tabs and frames stay light and thin so the trip
   information carries the page. No heavy gradients, dark bands or large drop shadows.
3. **Show the common path; fold the rest.** Each area opens on what most people need. Optional
   fields and power-user tools sit under a collapsible section or a "More options" link.
4. **One primary action per area.** At most one pink button in a card. Everything else is a
   white outline button, a ghost button or a link.
5. **Dense on desktop, comfortable on phones.** Tight spacing for scanning on a laptop; on a phone,
   16 px form text (so iPhones don't zoom) and 40 to 44 px tap targets for wet or cold hands.
6. **Numbers look like numbers.** Counts, money, distances and times use the mono face.

## 2. Colour

| Token | Value | Use |
|---|---|---|
| `--pink` | `#EA2088` | Primary buttons, focus rings, selected tabs and options, active underline, badges |
| `--pink-dark` | `#c4116e` | Pink hover, links, pink text on pale pink |
| `--pink-soft` | `#fde8f3` | Selected-option fill, focus halo, highlighted rows |
| `--pink-line` | `#f7c3de` | Border of pale-pink pills and boxes |
| `--ink` | `#1c1c24` | Body text and headings |
| `--muted` | `#6c6c7a` | Secondary text, labels, table headers |
| `--faint` | `#9a9aa8` | Placeholders, empty states, timestamps |
| `--line` | `#e8e8ef` | All borders and dividers |
| `--panel` | `#f8f8fb` | Panels, table headers, tab tracks, hover fills |
| `--bg` | `#ffffff` | Page background |
| `--danger` / `--danger-soft` | `#c62828` / `#fdecec` | Errors, overdue, destructive actions |
| `--warn` / `--warn-soft` | `#b45309` / `#fff4e0` | Warnings, demo mode, "still to do" |
| `--ok` / `--ok-soft` | `#15803d` / `#e9f6ee` | Done, covered, paid |

Navy (`#0F1253`) appears only inside the Split Rock logo and the paddler card. It is not a button
or header colour.

## 3. Type

- **Headings:** Lexend 600, ink colour, letter-spacing -0.01em, left aligned. Never centred.
- **Body:** Open Sans 400; 600 for emphasis.
- **Numbers:** JetBrains Mono 600 for stats, money, counts, km, times.

| Role | Size | Notes |
|---|---|---|
| Page title (h1) | 24 px (22 on phones) | One per page |
| Section heading (h2) | 17 px | Top of each card or section |
| Sub-heading (h3) | 15 px | Inside a section |
| Small heading (h4) | 14 px | Lists inside a section |
| Body | 15 px (14 on desktop data views) | Line height 1.5 |
| Field label | 12.5 px, 600, muted | Above the field, sentence case |
| Help text and meta | 12.5 px, muted | Under the label or the item |
| Pill | 11.5 px, 600 | Statuses and types |
| Form fields | 16 px on phones, 14 px on desktop | 16 px stops iPhone zoom |

Write in sentence case ("Add a receipt", not "Add A Receipt"). Keep labels to a few words.

## 4. Spacing and shape

- Spacing steps: **4, 8, 12, 16, 20, 24, 32 px**. Gaps between cards: 12 px (phone) and 16 px (desktop).
  Card padding: 16 px (phone) and 20 px (desktop).
- Corners: **12 px** cards and panels, **8 px** fields and small boxes, **999 px** buttons, pills and tabs,
  **16 px** modals.
- Shadows: only for things that float (menus, modals, drawers, the conditions pill):
  `0 12px 40px rgba(20,20,40,.18)`. Cards get a border, not a shadow.
- Page width: 920 px for reading and form pages, 1280 px for tables and boards.

## 5. Components

**Top bar.** White at 94% with a blur, sticky, hairline bottom border. Logo (34 px), trip name in
Lexend 600 with a muted sub-line, actions on the right. No dark bar.

**Tabs.** Main sections: plain tabs, muted text, ink when active with a 2 px pink underline.
Views inside a section: a segmented control (grey track, the active option white and raised).

**Buttons.**
- Primary: pink fill, white text. One per area.
- Secondary: white, hairline border, ink text; the border darkens on hover.
- Ghost: no border; panel fill on hover.
- Danger: red text with a pale red border.
- Small: 32 px tall (36 on phones). Default: 38 px (44 on phones).

**Fields.** White, 1 px `--line` border, 8 px corners, 8 × 10 px padding. On focus: pink border
plus a 3 px pale pink halo. The label sits above, help text under the label, "(optional)" in
faint text when it is optional.

**Choices.** Option chips and radio cards are white with a hairline border; when chosen: pink border,
pale pink fill and a 3 px pink-soft halo. Checkboxes and radios use pink as their accent colour.

**Pills.** Rounded, 11.5 px, 600. Neutral: panel fill, muted text. Type: pale pink. Warning,
danger and done use their soft fills. Use pills for status ("3 to answer", "✓ Done",
"Owes $39"), not for actions.

**Cards and sections.** White, hairline border, 12 px corners, no shadow. A section's heading row
holds the title, an optional pill or summary, and at most one small action on the right.
Collapsible sections show a one-line summary while closed and a chevron on the right.

**"More options".** A pink-chevron text link at the bottom of a card. It opens optional fields,
explanations and power-user tools. Use it whenever a card would otherwise show fields that most
people skip.

**Tables.** No outer card inside a card; hairline rows; headers on the panel colour in 12 px
Lexend 600 muted; 9 × 12 px cells; numbers right-aligned in mono. On phones, wide tables become
stacked cards, one per row, with each value labelled.

**Stats.** A white tile with a hairline border: a big mono number and a small muted label. Clickable
stats filter the view and show a pink border with a halo when on.

**Banners and notes.** Small rounded boxes: info on the panel colour, warning on warn-soft,
error on danger-soft. Never full-width coloured bands inside the page.

**Empty states.** A centred line in faint text inside a dashed panel, with one short sentence on
what will show here and, if there is one, the button that adds the first item.

**Floating things.** Menus, the conditions pill, modals and drawers are white with the float shadow.
The page dims behind modals and drawers to `rgba(20,20,35,.32)`.

**Loading.** The Split Rock three-wave pink loader, always.

**Credit.** "How was this made?" as a small grey underlined link at the end of the content.

## 6. Layout rules

- Nothing may be wider than the screen. Grids use `minmax(0, 1fr)` columns; long text wraps.
- Every page starts with what the person most likely came to do.
- Reminders and prompts show on one page (My Deckplate), not on every page.
- Help paragraphs longer than two lines go under "More options" or "How this works".
- Keep each repeated control in the same place on every page (search top left, actions top right).

## 7. Accessibility

- Text contrast at least 4.5:1 (ink and muted on white both pass; never use faint for real content).
- Every interactive element shows the pink focus ring when reached by keyboard.
- Colour is never the only signal: pills carry words, chosen options carry a tick or bold text.
- Motion stays under 0.25 s and switches off when the device asks for reduced motion.

## 8. Checklist for a new screen

- [ ] White page, bordered cards, no shadows on cards
- [ ] One pink button per area at most
- [ ] Headings Lexend, left aligned, in the size scale above
- [ ] Labels above fields, 12.5 px muted; optional fields marked or folded under "More options"
- [ ] Numbers in mono
- [ ] Works at 390 px wide with nothing cut off or scrolling sideways
- [ ] Loading uses the wave loader; empty states say what goes here
