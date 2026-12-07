# The admin kit (V4)

Agent 3 owns it. Ask for changes in your log under "Needs from other tracks".

## What it is

- **The frame**: `components/admin/AdminShell.tsx`, used by `app/[locale]/admin/layout.tsx`. You never render it yourself.
- **The building blocks**: `components/admin/kit/*`.
- **Styles**: `styles/v4/admin.css`, all with the `ak-` prefix. Use the kit's components rather than writing new `ak-` classes.
- **Texts**: `dict.v4admin.kit` (Arabic and French).

## The menu: 6 doors

| Door | Home | Sections (first word of the path) |
|---|---|---|
| Today | `/admin` | `''`, notifications |
| Clients | `/admin/projets` | suivi, demandes, citoyens, consultations, devis, metres, reponses, offres, projets |
| Worksites | `/admin/chantiers` | chantiers, missions |
| Partners & showcase | `/admin/fournisseurs` | fournisseurs, candidatures, prospection, abonnements, prestataires, choix, modeles, publications, montage |
| Catalogue & prices | `/admin/materiaux` | materiaux, categories, unites, prix, prix-marche, postes, tarifs, lots, simulateur, hasiba, lbina |
| Money | `/admin/finances` | finances, factures, depenses, achats, commandes, kashf, packs, publicite |
| (account sheet) | — | outils, utilisateurs, emails, sms, journal, corbeille, compte |

- The map lives in `components/admin/doors.ts`.
- The pages each account may open, with their counters, come from `lib/admin-nav.ts` (`adminNavItems`). A page that is not listed there never shows in the menu.
- **New page, or one that moves?** Ask agent 3 to add or change its line in both files.
- A door appears only if the account may open at least one page in it. Its counter is the sum of its pages' counters.
- **Desktop**: the open door's pages are listed under it in the rail.
- **Phone**: the same pages show as one row of chips above your page. So don't repeat a "section menu" inside your page.

## Rules

1. **One main action per screen.** Rare actions go in `PageHead`'s `more` (a sheet).
2. **Side trips (create, edit, details) open in the `Sheet`**, never as a new page.
3. **Lists use `Table`.** It becomes cards on a phone.
   - Filters are `Chips`, in one row.
   - Tabs are `Tabs` with `?tab=`. Render only the open tab. An item can take an `id` (a stable hook for tests and anchors).
     Keep the labels short enough for one row of a 375 phone (the project file has its own short names).
4. **Every dinar amount uses `Money`** (the amount in words goes under it). Stat tiles take `amount` + `locale`.
5. **Dense grids**: `Grid` gives 2 per row on a phone and 4 on a wide screen. `kind="wide"` gives 1 / 2.
6. **Icons**: `Ic3d name="…"` uses the 3D set in `public/ds/icons/ai`. Never draw an icon, never use emoji.
7. **Speed**:
   - Every admin click shows `app/[locale]/admin/loading.tsx` at once. A section may add its own `loading.tsx`: return a `PageSkeleton` or another kit skeleton, with no data and no `await`.
   - Read in parallel (`Promise.all`).
   - Select only the columns you use.
   - Paginate long lists with `Pager` and `?page=`.
8. **Server components by default.** The client parts are `Sheet`, `SheetButton`, `Submit` and `BulkForm`, already made.

## Pieces

```tsx
import { PageHead, MoreItem, Btn, Chips, Tabs, withParam, Stats, Stat, Table, Card, Grid, Section, Facts,
  Sheet, FormGrid, Field, Input, Select, Textarea, Choice, FormActions, Submit, Empty, Money, Pill, Steps,
  Notice, Pager, BulkForm, PageSkeleton } from '@/components/admin/kit'
```

### Page header

```tsx
<PageHead
  title="الشركاء"
  sub="من أوّل اتّصال للباك المدفوع."
  action={<Btn sheet="new-partner" kind="gold" ai="handshake">زيد شريك</Btn>}
  more={<><MoreItem href={`${base}/prospection/presentation`} ai="megaphone" label="العرض للشريك" hint="اللي تورّيه في الزيارة" /></>}
  moreLabel={v.more}
  closeLabel={v.close}
>
  <Chips label={v.kit.filters} items={[{ href: withParam(path, sp, 'f', null), label: v.kit.all, count: 40, on: !sp.f }, …]} />
</PageHead>
```

- `kicker`: only extra context the frame doesn't show (Today's date, a file's ref). **Never the door name**: the top bar
  (phone) and the rail (desktop) already show it, and the owner wants nothing twice. `tests/v4-admin-core.test.ts` checks it.
- `back={{ href, label }}`: on a detail screen, the list it came from.
- `Btn` takes one of three targets:
  - `href`: a link;
  - `sheet`: opens a sheet;
  - `type="submit"` / `formAction`: a form button.
- `Btn` kinds:
  - `primary`: ink;
  - `gold`: the one action that matters most on the screen;
  - `line`;
  - `quiet`;
  - `danger`.

### Lists

```tsx
<Table
  cols={[
    { key: 'name', label: 'الاسم', phone: 'title' },
    { key: 'city', label: 'المدينة', phone: 'sub' },
    { key: 'pack', label: 'الباك', phone: 'meta' },
    { key: 'amount', label: 'المبلغ', align: 'end', num: true, phone: 'meta' },
  ]}
  rows={rows.map((r) => ({
    key: r.id,
    href: `${base}/fournisseurs/${r.id}`,
    tone: r.late ? 'warn' : undefined,
    cells: { name: r.name, city: r.city, pack: <Pill tone="gold">{r.pack}</Pill>, amount: <Money value={r.amount} locale={locale} /> },
    actions: <Btn size="sm" kind="line" sheet={`edit-${r.id}`}>{v.kit.edit}</Btn>,
  }))}
  empty={<Empty ai="handshake" title="ما ثمّة حتّى شريك" action={<Btn sheet="new-partner">زيد شريك</Btn>} />}
/>
```

- The whole row opens `href`.
- `actions` stay clickable above it. Keep it to one or two buttons.
- Bulk actions: give rows `select: r.id` and wrap the table:

  ```tsx
  <BulkForm words={{ selected: v.kit.selected, clear: v.kit.clear, selectAll: v.kit.selectAll }}
    bar={<Submit formAction={assignOwnerAction} size="sm" kind="gold">عيّن مسؤول</Submit>}>
    <Table … />
  </BulkForm>
  ```

  The action receives `formData.getAll('ids')`.
  - Inside a `BulkForm`, row actions are links or buttons with `formAction`, never nested forms.

### The sheet

```tsx
<Sheet id="new-partner" title="شريك جديد" closeLabel={v.close}
  footer={<Submit form="new-partner-form" kind="gold" pending={v.kit.saving}>{v.kit.save}</Submit>}>
  <form id="new-partner-form" action={addPartnerAction}>
    <FormGrid>
      <Field label="الاسم" required={v.kit.required}><Input name="name" required data-ak-autofocus /></Field>
      <Field label="الهاتف"><Input name="phone" inputMode="tel" dir="ltr" /></Field>
      <Field label="ملاحظة" wide optional={v.kit.optional}><Textarea name="note" /></Field>
    </FormGrid>
  </form>
</Sheet>
```

- **Opening it**:
  - `<Btn sheet="id">` or `<SheetButton target="id">`;
  - from client code, `openSheet('id')` and `closeSheet('id')`.
- **When it closes by itself**: on any URL change. An action that ends with `redirect(…?ok=…)` closes the sheet, then shows `<Notice ok={sp.ok} err={sp.err} t={t} />`.
- **Actions that return a state** (`useActionState`): call `closeSheet(id)` on success.
- **Open from the URL** (notification links): `defaultOpen={sp.open === 'x'}` plus `closeHref={withParam(path, sp, 'open', null)}`. Closing it drops the param.
- **Lazy by default**: the content is mounted on first open, so hidden forms cost no DOM.
- **Edit sheets for many rows**: give each row its own sheet id (`edit-${id}`), or open one sheet driven by `?open=edit&id=…`.
- `size="wide"` for tables or previews.

### Tiles, cards, steps

```tsx
<Stats label="الأرقام">
  <Stat value={12} label="يستنّاو ردّك" tone="gold" href={…} ai="handshake" />
  <Stat value={formatMoney(total, locale)} amount={total} locale={locale} label="مداخيل الشهر" ai="coins" />
</Stats>
{/* `bars`: on a narrow screen only the bars (6+ steps); say the current step elsewhere, e.g. the project file's band */}
<Steps label="مراحل الشريك" words={v.kit}
  steps={[{ label: 'مرشّح', state: 'done' }, { label: 'اتّصلنا', state: 'done' }, { label: 'الباك تعرض', state: 'now' },
          { label: 'يخلّص', state: 'next' }, { label: 'منشور', state: 'next' }]} />
<Grid kind="tiles"><Card photo={{ src, alt }} title="…" sub="…" href="…" /></Grid>
<Card title="المعطيات" action={<Btn size="sm" kind="line" sheet="edit">{v.kit.edit}</Btn>}><Facts items={[{ label: 'الهاتف', value: <bdi dir="ltr">…</bdi> }]} /></Card>
```

### Skeleton for a section's own `loading.tsx`

```tsx
import { PageSkeleton } from '@/components/admin/kit/Skeleton'
export default function Loading() { return <PageSkeleton label="…" tiles={false} /> }
```

## Checks before you commit a screen

- Check it at 1366 and 375 px, in ar and fr.
- At most 1500 DOM elements and 120 KB of data.
- `npx tsc --noEmit` and the related tests.
