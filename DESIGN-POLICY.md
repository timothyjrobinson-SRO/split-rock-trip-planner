# Split Rock Outdoors design policy

Every Split Rock app follows these rules, so they all look and behave like one family.
**Layout logic and components follow Google's Material Design 3 (M3)**: its spacing grid, type roles,
shapes, elevation and component specs. **The look is Split Rock's**: white cards with a soft shadow
on a light grey page, pink as the primary colour, Lexend headings and Open Sans text.

In the Trip Planner the rules live in `src/design.css`. The building blocks live in
`src/components/m3.tsx` (dialog, menu, list, text field, progress) and `src/components/ui.tsx`
(section, "More options", loader, credit).

## 1. Principles

1. **Show the common path, hide the rest.** A page shows what most people need on most visits.
   Everything else is one tap away in a dialog, a ⋮ menu or a collapsed section. Nothing optional
   sits open on the page.
2. **One main action per screen.** At most one filled (pink) button in view. Other actions are
   tonal, outlined or text buttons, or live in the ⋮ menu.
3. **Edit in place of reading only when it's quick.** Reading is the default. Adding or editing a
   record (a receipt, a note, a profile section, a task) opens a dialog: full screen on phones,
   centred on bigger screens.
4. **Everything saves as you go.** Dialogs close with "Done". "Cancel" appears only where a
   dialog collects a new record that isn't saved until confirmed.
5. **Comfortable for wet hands.** 48 dp tap targets, 16 px body text, nothing wider than the phone.

## 2. Where things go (progressive disclosure)

| Content | Goes in |
|---|---|
| What most people need on most visits | The page |
| A secondary group of settings, an explanation, a power-user tool | "More options" text button → dialog |
| A list of related sections, each with a summary | Collapsible sections or list rows that open dialogs |
| Creating or editing a record | Dialog (full screen on phones) |
| Secondary actions for a page or header (share, export, print, edit mode) | ⋮ overflow menu |
| Choosing who you are, sorting, filtering | Menu or segmented button |
| Confirmation of something that just happened | Snackbar (bottom, 2 to 3 seconds) |
| Reminders and prompts | One place only (My Deckplate), never repeated on every page |

## 3. Colour roles

| Role | Value | Use |
|---|---|---|
| Primary | `#EA2088` | Filled buttons, active tab indicator, progress, selected radio, focus |
| Primary hover | `#d01a79` | Hover and pressed for filled; text-button and link colour |
| Primary container | `#fde8f3` | Tonal buttons, selected chips, "I am…" button |
| Secondary container | `#f3e6ee` | Selected segment of a segmented button, selected Yes/No |
| Surface | `#f4f4f8` | Page background (light grey) |
| Surface card | `#ffffff` | Cards, dialogs, menus, app bar, tabs |
| Surface variant | `#eceef3` | List-row icon circles, chips at rest, neutral pills |
| On surface / variant | `#1c1b1f` / `#5f5f6e` | Text / secondary text |
| Outline / variant | `#79747e` / `#d9d9e3` | Field borders / dividers and light borders |
| Error, warning, success | `#b3261e`, `#8a5300`, `#1e6b35` on their containers | Status pills and alerts |

Navy (`#0F1253`) appears only in the Split Rock logo and the paddler card.

## 4. Spacing and layout (M3)

- **4 dp base, 8 dp grid:** 4, 8, 12, 16, 20, 24, 32, 40, 48.
- **Window margins:** 16 dp on phones (compact, under 600 px), 24 dp on tablets and desktops.
- **Between cards:** 16 dp on phones, 24 dp from 840 px up.
- **Card padding:** 16 dp on phones, 24 dp from 600 px up. List cards have no side padding;
  their rows carry it.
- **Content width:** 720 px for forms and profiles, 960 px for most pages, 1240 px for tables
  (menu, gear, crew, costs, map).
- **Inside a form:** 16 dp between fields; related fields sit side by side on wide screens
  (at least 220 px each) and stack on phones.

## 5. Type roles

Lexend for headings and titles, Open Sans for everything else, JetBrains Mono for figures.

| M3 role | Size / line | Weight | Used for |
|---|---|---|---|
| Headline small | 24 / 32 | 500 | Page title (h1), dialog title on desktop |
| Title large | 20 / 28 | 500 | Card and section headings (h2), app-bar title |
| Title medium | 16 / 24 | 500 | Sub-headings (h3), question labels |
| Title small | 14 / 20 | 500 | Small headings (h4), list-group labels |
| Body large | 16 / 24 | 400 | Body text, list-row headlines, field text |
| Body medium | 14 / 20 | 400 | Supporting text, help, summaries |
| Label large | 14 / 20 | 500 | Buttons, tabs, chips |
| Label medium | 12 / 16 | 500 | Field labels, pills, overlines, table headers |

Sentence case everywhere. Labels are a few words. Help text says why we ask, in one line.

## 6. Shape and elevation

- **Shape:** 4 dp fields and menus, 8 dp chips and pills, 12 dp cards, 16 dp the floating
  conditions button, 28 dp dialogs, full (pill) for buttons.
- **Elevation:** level 1 for cards, level 2 for menus and the paddler card, level 3 for dialogs,
  snackbars and floating buttons. Hover on a filled or tonal button lifts it to level 1.
- **State layers:** hover 8%, pressed 12% of the content colour; keyboard focus shows a 3 dp
  pink ring.

## 7. Components

**Top app bar** (64 dp). Back, title with a one-line status, then at most three actions:
an icon action, the "I am…" avatar menu, and the ⋮ overflow menu.

**Tabs.** Primary tabs (icon + label, 64 dp, 56 on phones) under the app bar for the main areas,
with a 3 dp pink indicator. Secondary tabs (48 dp, label only, 2 dp indicator) for sub-pages.

**Buttons** (40 dp tall, 24 dp side padding, pill shape):
filled (the one main action), tonal (important, not main), outlined (secondary), text
(lowest emphasis, "More options", "Cancel"), icon (40 dp circle).

**Text fields.** Outlined, 56 dp, label floats into the border, supporting text underneath,
`*` for required, the error replaces the supporting text. Always set `autocomplete` and
`inputmode` for names, emails, phones and addresses.

**Choices.** Filter chips (32 dp, 8 dp shape) for pick-many; radio cards for pick-one with
long answers; a Yes/No segmented button for yes/no; a switch for on/off settings.

**Lists.** Rows of 72 dp: 40 dp leading icon, headline (body large), up to two lines of
supporting text, trailing status pill, chevron when the row opens something. Group labels in
pink title-small.

**Cards.** White, 12 dp corners, level 1 shadow, no border. A card holds one topic.

**Collapsible sections.** 56 to 64 dp header with icon, title, one-line summary and a chevron.

**Dialogs.** Desktop: centred, 560 px (760 wide), 28 dp corners, title, supporting line,
scrolling body, actions bottom right. Phones: full screen with ✕, title and the action in the
top bar.

**Menus.** 4 dp corners, 48 dp items with a leading icon, arrow keys move between items,
Escape closes.

**Stepper** (multi-step forms). Overline "Step 2 of 4", title, one-line intro, linear progress,
numbered steps (✓ when done), and a sticky bottom bar: Back (text), status in the middle,
Next (filled).

**Snackbar.** Dark, 4 dp corners, bottom centre, short past-tense message ("Link copied").

**Loading** uses the Split Rock three-wave loader. Every public tool ends with the "How was this
made?" credit.

## 8. Forms (web best practice)

1. One topic per screen in long forms, with step count and progress visible.
2. Labels above or floating, never placeholder-only. Mark required with `*`, optional with
   "Optional" in the supporting text.
3. Save on blur and keep answers when people go back; never lose input.
4. Validate when a field is left, show the fix next to the field ("Enter a 10-digit phone
   number"), format for people (phone numbers become 613-555-0100).
5. Before moving on, list what's still missing on the step, and offer "Continue anyway".
6. End with a review screen: each part with its summary and an Edit link.
7. Use the right keyboard and autofill: `type`, `inputmode`, `autocomplete`.
8. Follow-up questions appear only after the answer that needs them, indented under it.
9. Explain privacy where sensitive information is asked for, right next to the question.

## 9. Checklist for any screen

- [ ] One filled button in view at most
- [ ] Optional fields and power-user tools are in a dialog, menu or collapsed section
- [ ] Spacing on the 8 dp grid; 16 dp margins on phones
- [ ] Headings use the type roles above, left aligned
- [ ] Every control is at least 40 dp (44 on touch screens)
- [ ] Works at 390 px wide with nothing cut off or scrolling sideways
- [ ] Adding or editing a record opens a dialog
- [ ] Loading shows the wave loader; empty states say what goes here
