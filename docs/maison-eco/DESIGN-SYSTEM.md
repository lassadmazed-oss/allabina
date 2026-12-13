# Maison Éco Rapide — design system v2 ("Configurator")

Owner, 14/12/2026, about v1: «the design looks super ugly in all the pages; a full redesign system, modern as hell,
super compact». What v1 got wrong:
- beige background and bubbly 20px+ cards;
- giant headings and padding, so one idea took a whole screen;
- black squares used as a "size" visual;
- a pile of boxed stats;
- the house photos were small next to the UI.

v2 is ONE configurator screen, built like the best car and home configurators but entirely our own: the render is
the stage, and a slim, precise panel holds the choices.

## 1. Principles
1. **One screen, no page scroll.** Every step fits 1366×768 and 375×740. Only a list inside the panel may scroll.
2. **The image is the hero.** The stage always shows the chosen house, big. The UI never covers more than a thin pill
   on top of it.
3. **Dense and precise.** Small type, hairlines, tight 4/8 spacing. Information sits in rows, not in boxes.
4. **Monochrome + one accent.** Ink, white and zinc greys. Brand yellow `#F6C324` is used ONLY for the primary button,
   the selected marker (a 2px ring or underline) and the price highlight.
   - No beige, no coloured panels, no gradients (except image scrims).
5. **Calm motion.** 160–220 ms ease-out on opacity and transform only. Images cross-fade in 300 ms. Nothing bounces.
6. **RTL first.** Use logical CSS (`margin-inline`, `inset-inline-start`). Arabic and French share one layout.
7. **No hand-drawn icons** (owner rule). Only tiny UI glyphs may stay vector: chevron, close, check, arrows.
   Everything else is text.

## 2. Tokens (CSS custom properties on `.me2`)
```
--ink:#0A0A0B; --ink-2:#27272A; --muted:#71717A; --faint:#A1A1AA;
--line:#E4E4E7; --line-2:#F0F0F1; --bg:#FFFFFF; --bg-2:#F6F6F7; --stage:#0E0E10;
--accent:#F6C324; --accent-ink:#0A0A0B; --ok:#15803D;
--r-s:6px; --r:10px; --r-l:14px;
--s1:4px; --s2:8px; --s3:12px; --s4:16px; --s5:24px; --s6:32px;
--fs-11:11px; --fs-12:12px; --fs-13:13px; --fs-14:14px; --fs-16:16px; --fs-20:20px; --fs-28:28px; --fs-36:36px;
--shadow: 0 1px 2px rgb(0 0 0 / .06), 0 8px 24px rgb(0 0 0 / .08);
--ease: cubic-bezier(.2,.7,.2,1);
```
- **Type:** the app's Arabic font (IBM Plex Sans Arabic / Readex Pro, already loaded). Numbers use
  `font-variant-numeric: tabular-nums`.
- **Weights:** 400 for body, 500 for labels, 600 for headings. Line-height 1.25 for UI text, 1.1 for numbers.
- **Sizes:**
  - body: 13px on phones, 14px on desktop;
  - labels: 11–12px, muted, uppercase only in FR;
  - panel title: 20px;
  - price: 28px (36px for the final total).

## 3. Layout
- **Desktop (≥ 1024):** a CSS grid `[stage 1fr | panel 420px]`, full viewport height.
  - Top bar, 52px: logo mark + «المنزل الاقتصادي السريع» on one side, the stepper in the middle, the language switch
    on the other.
  - The stage fills the rest, edge to edge.
  - The panel is a white column. Its content scrolls inside it, and a 72px price bar sits at its bottom.
- **Phone:**
  - top bar 48px;
  - stage 40vh, with the toolbar pill on the image;
  - panel below, with the step content in compact rows;
  - sticky price bar 64px at the bottom (total + monthly + primary button).
- **Stage toolbar:** a floating glass pill (`backdrop-filter: blur(12px)`, `rgb(10 10 11 / .55)`, white 12px text) with
  a segmented control: «برّا / داخل / البلان / الحيوط الحاملة / القطعة» | «Extérieur / Intérieur / Plan / Murs porteurs /
  Coupe». Photo modes also get small prev/next buttons and a «2/5» counter. Plan modes put the drawing on `--bg-2`.

## 4. Components
- **Segmented control:**
  - 32px tall (40px on touch);
  - a 1px `--line` frame, and the selected segment filled with `--ink` and white text;
  - used for the sizes, the 70 → 250 row, which carries a tiny bar under each size proportional to m² instead of
    the black squares.
- **Option row:**
  - a 44px row with the label + a muted sub-line on one side and the value right-aligned on the other;
  - a 1px divider between rows;
  - selected = 2px accent ring + check glyph. Used for payment plans and filters.
- **Thumb tile:** a 16:9 image with `--r` radius, plus 2 lines of 12px text (name · S+N · m²). 3 per row in the
  panel, 2 per row on phones; the selected tile gets a 2px accent ring.
- **Spec table:** 2-column rows of muted label + value, 12–13px, hairline dividers.
  - Used for the rooms (name … m²), the structure (walls 25 cm, slab 16+4…) and what's included.
  - Collapsible groups («البيوت», «الهيكل», «شنوّة داخل في السوم», «المراحل»).
- **Price bar:** the total (28px tabular) + «أو 2 875 د.ت/شهر × 12» muted + a primary button
  (accent bg, ink text, 40px, `--r`).
- **Stepper:** 4 small dots/labels, 12px. The current one is ink, the done ones carry a check, and each is a button.
- **Field:** 40px tall, 1px `--line` border, `--r-s` radius, focus = 2px ink ring, errors in 12px red under the field.

## 5. Flow inside the one screen
0. **Intro:** the stage shows the hero render (house on the far side, title over the sky).
   - The panel: an eyebrow, a 28px title, a 1-line promise, 3 inline facts (من 48 300 · 690/م² · 60 يوم), the size
     segmented control and «ابدا».
1. **Size:** the size control + a 3-row spec («بيوت النوم», «المدة», «من … د.ت»). The stage shows the size's first
   design.
2. **Design:** 12 thumb tiles + small filter chips. Selecting a tile updates the stage AT ONCE: no modal, no page.
   - Under the tiles, the selected house's name, tagline and spec tables (collapsible).
   - Plan, murs porteurs and coupe are stage modes, not tabs in a sheet.
3. **Payment:** 4 option rows + a compact schedule (upfront, monthly × N, total, keys at day N) + a thin payment
   timeline.
4. **Request:** name + phone + a summary list. When sent, the panel shows the reference in large tabular type, and
   the stage keeps the house.

The address still carries `?size=&d=&plan=&step=`, and back/forward still walk the steps.
