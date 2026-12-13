# Maison Éco Rapide — design system v3 ("Showroom")

Owner, 14/12/2026, about v2: «the design is still not good… so bad, SMALL TEXT, not good design at all».
v2 got the layout right (one screen, the big render as the stage, a side panel) but got the type and the feel wrong:
- most text was 11–13px, so everything looked like fine print;
- the white panel with hairlines and grey chips felt like a generic admin form, not a product you want;
- the controls were small (32–40px), the price did not stand out, the thumbnails were tiny.

v3 keeps the v2 layout and flow, and changes the skin: **a dark showroom, big bold type, big touch targets, and
yellow for the action.** Compact means "one screen, no wasted space", NOT small text.

## 1. Hard rules
1. **No text under 14px.** Anywhere, on phone and desktop. Body text is 16px. Arabic is never smaller than French.
2. **Strong hierarchy:** one huge title per step, one huge price, everything else clearly secondary.
3. **Big targets:** every button, chip, tab, tile and row is ≥ 48px tall (primary button 56px).
4. **One screen, no page scroll** at 1440×900, 1366×768 and 390×844. Only the panel list may scroll inside.
5. **The image stays the hero**, edge to edge, never boxed.
6. **Dark + yellow:** near-black UI, white text, brand yellow `#F6C324` for the primary action and the selection.
7. RTL-first logical CSS. No hand-drawn icons (only chevrons, check, close).

## 2. Tokens (on `.me2`)
```
--bg:#0B0B0D;        /* page + panel */
--surface:#151518;   /* cards, rows, chips */
--surface-2:#1E1E22; /* hover, inputs */
--line:#2A2A30;      /* borders */
--text:#FAFAFA; --text-2:#D4D4D8; --muted:#A1A1AA;
--accent:#F6C324; --accent-ink:#0B0B0D; --accent-soft:rgb(246 195 36 / .14);
--ok:#22C55E; --err:#F87171;
--r:12px; --r-l:16px; --r-pill:999px;
--fs-14:14px; --fs-16:16px; --fs-18:18px; --fs-20:20px; --fs-24:24px; --fs-32:32px; --fs-40:40px; --fs-56:56px;
--ease:cubic-bezier(.2,.7,.2,1);
```
- **Font:** the app's Arabic font (IBM Plex Sans Arabic / Readex Pro). Numbers: `tabular-nums`.
- **Weights:** body 400, labels 600, titles 800. Line-height 1.5 for body, 1.15 for titles, 1 for big numbers.

## 3. Type scale (desktop / phone)
| Role | Desktop | Phone | Weight |
|---|---|---|---|
| Intro hero title | 56px | 36px | 800 |
| Step title («قدّاش تحبّ تكون دارك؟», design name) | 40px | 30px | 800 |
| Big price (price bar, totals) | 40px | 32px | 800 |
| Sub-title / tagline | 18px | 16px | 400, `--text-2` |
| Body, rows, spec tables | 16px | 16px | 400 |
| Labels, chips, tabs, stepper, tile names | 16px | 15px | 600 |
| Secondary info (tile sub-line, monthly, eyebrow) | 14px | 14px | 400–600, `--muted` |
| Buttons | 18px | 18px | 700 |

## 4. Layout
- **Desktop:** grid `[stage 1fr | panel 480px]`, full height.
  - Top bar 64px, dark, on `--bg`: logo + «المنزل الاقتصادي السريع» (18px 700), the stepper (16px), FR/AR switch.
  - Panel padding 28px; a 96px price bar at its bottom.
- **Phone:** top bar 56px; stage 38vh; panel padding 20px; sticky price bar 88px (price + full-width button).

## 5. Components
- **Stage tabs:** dark glass pill (`rgb(11 11 13 / .62)`, blur 14px), each tab 44px tall, 16px 600 white; the active
  tab is a yellow pill with black text. On phones the pill scrolls horizontally.
- **Size selector:** big buttons, 64px tall, the number at 24px 800 and «م²» at 14px under it.
  - The selected one is yellow with black text; the others are `--surface` with a `--line` border.
  - Desktop: 7 in one row. Phone: a horizontal strip of 76px-wide buttons.
- **Thumb tile:** **2 per row** in the panel (desktop and phone), image 4:3 with `--r` radius.
  - Name in 16px 700, sub-line («مكعّب · S+3») in 14px muted.
  - Selected: a 3px yellow ring + a yellow check badge in the corner.
  - Hover: the image scales to 1.03.
- **Fact chips** (m², S+3, أرضي, 60–90 يوم): 40px tall pills, `--surface`, 15px 600.
- **Option row (payment):** 72px card on `--surface`, radius `--r-l`. The plan name is 18px 700 with the badge
  («الأكثر طلباً», «تربح 4%») as a yellow-soft pill; the condition line is 14px muted; the monthly amount is
  24px 800 on the end side. Selected: 2px yellow border + yellow radio.
- **Spec tables (DesignFacts):** 16px rows, 52px tall, `--line` dividers, the group headers 18px 700. «على حسابك» is
  in `--muted`.
- **Price bar:** the price at 40px 800 white, the tag «HT · بلا لوجستيك» as a 14px chip (`--surface-2`, `--line`
  border), the monthly line at 15px muted, and the primary button: 56px tall, yellow, 18px 700 black text,
  min-width 220px.
- **Tax/logistics note:** 15px `--text-2` on `--surface`, a 3px yellow inline-start border, padding 12px 16px.
- **Fields:** 56px tall, `--surface-2`, 16px text, 14px label above, focus ring 2px yellow.
- **Stepper:** 4 steps, 16px; the current one is white 700 with a yellow 28px number disc; done ones show a check.

## 6. Plan modes on the dark stage
The plan, the load-bearing walls and the section keep their light paper (`#F4F4F5`), shown as a large sheet on the
dark stage with 24px margin and a 16px radius. The drawing labels stay as agent 2 sized them.

## 7. Flow (unchanged from v2)
0 intro → 1 size → 2 design (12 tiles, the stage updates at once) → 3 payment → 4 request → done.
The address carries `?size=&d=&plan=&step=`, and back/forward walk the steps.
