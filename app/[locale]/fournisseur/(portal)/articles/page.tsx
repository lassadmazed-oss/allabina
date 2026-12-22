import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead, Empty, Flash, Money, PhotoCard, Pill, TabLinks } from '@/components/espaces/kit'
import { quickDraftItemAction, quickItemAction } from '@/lib/actions/esp-partenaire'
import { createCatalogAction, deleteCatalogAction } from '@/lib/actions/portfolio'
import { requireSupplier } from '@/lib/auth'
import { coversOf, getChoiceCategories, getMyArticles } from '@/lib/choice-queries'
import { fillText, formatNumber } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ep, withEspMessages } from '@/lib/i18n/esp-partenaire'
import { getRunningPack } from '@/lib/partner-queries'
import { catalogAllowance, isUnlimited } from '@/lib/partners'
import { getSupplierCatalogs } from '@/lib/portfolio-queries'
import { getPartnerState } from '../../_lib/state'
import { limitText } from '@/lib/pack-limits'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).v4espaces.catalogue.title }
}

// live P3 (07/12): an item can stay a draft (only its owner sees it); it counts in the pack's quota
const STATES = ['all', 'draft', 'pending', 'published', 'refused', 'archived'] as const
type State = (typeof STATES)[number]
const TONE = { draft: undefined, pending: 'hot', published: 'ok', refused: 'bad', archived: undefined } as const
/** items on one screen before «show more» (the DOM budget) */
const STEP = 48
const COLLECTIONS = 'collections-sheet'
const ADD = 'add-item-sheet'

/**
 * Partner space, door 3 «Catalogue» (supplier, V4, compact). One job: keep my items up to date. One main action:
 * «add an item», a sheet with one short form (name, kind with its unit, price, photo). The items in photo cards,
 * 2 per row on a phone, 4 on a computer, filtered by state in one row of tabs (the reference prices at its end).
 * The x/y quota is the head's one line (the door carries no number: nothing waits there). Named catalogues are a side trip (sheet). Each item
 * opens its own page (its price, «publish» / «back to draft», out of the catalogue).
 * Live P3 (07/12, carried into V4): the add sheet sends to the team («publish») or keeps a draft; the full form
 * (supply, stock, delivery…) is its own screen (`articles/nouvelle`).
 */
export default async function MyItemsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ etat?: string; n?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const v = t.v4espaces
  const k = v.catalogue
  const e = ep(locale).items
  const session = await requireSupplier(locale, { house: true })
  const base = `/${locale}/fournisseur/articles`

  const [state, articles, categories, pack, catalogs] = await Promise.all([
    getPartnerState(session.supplierId, session.supplierStatus),
    getMyArticles(session.supplierId),
    getChoiceCategories(false),
    getRunningPack(session.supplierId),
    getSupplierCatalogs(session.supplierId),
  ])
  if (state.kind !== 'supplier') notFound()

  const on: State = (STATES as readonly string[]).includes(sp.etat ?? '') ? (sp.etat as State) : 'all'
  const counts = Object.fromEntries(STATES.map((s) => [s, s === 'all' ? articles.length : articles.filter((a) => a.status === s).length])) as Record<State, number>
  const list = on === 'all' ? articles : articles.filter((a) => a.status === on)
  const shownMax = Math.min(list.length, Math.max(STEP, Number.parseInt(sp.n ?? '', 10) || STEP))
  const visible = list.slice(0, shownMax)
  const covers = await coversOf(visible.map((a) => a.id))
  const c = state.counts
  const full = c.items >= c.itemsMax
  const category = (code: string) => categories.find((x) => x.code === code)
  const maxCatalogs = catalogAllowance(pack)
  // كونت منتوجات الإدارة (22/12/2026): بلا باقة وبلا حدّ
  const quota = session.house ? (locale === 'fr' ? `${formatNumber(c.items)} produits, sans limite` : `${formatNumber(c.items)} منتوج، بلا حدّ`) : fillText(k.quota, { n: formatNumber(c.items), max: isUnlimited(c.itemsMax) ? '∞' : formatNumber(c.itemsMax) })
  const href = (s: State) => (s === 'all' ? base : `${base}?etat=${s}`)

  return (
    <>
      <DoorHead title={k.title} lead={quota}>
        {full ? (
          <Link id="items-upgrade" href={`/${locale}/fournisseur/abonnement/packs`} className="es-btn es-btn-line es-btn-sm">
            {k.bigger}
          </Link>
        ) : (
          <SheetOpen target={ADD} className="es-btn es-btn-yellow es-btn-sm">
            {k.add}
          </SheetOpen>
        )}
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={withEspMessages(t, locale)} />
      {!state.pack && <p className="es-note">{t.partners.notVisible}</p>}
      {/* one row: the items by state, then the reference prices (another page of the door) */}
      <TabLinks
        label={k.title}
        id="items-states"
        tabs={[
          ...STATES.map((s) => ({ href: href(s), label: s === 'draft' ? e.states.draft : k.states[s], count: s === 'all' ? undefined : counts[s] || undefined, hot: s === 'refused' && counts.refused > 0, on: on === s })),
          // the management's product accounts (22/12/2026) have the items only
          ...(session.house
            ? []
            : [
                { href: `/${locale}/fournisseur/produits`, label: k.refPrices, on: false },
                // order F: items and page share one door; the page is the last tab
                { href: `/${locale}/fournisseur/vitrine`, label: t.v4espaces.home.doors.page, on: false },
              ]),
        ]}
      />

      <div id="list" className="scroll-mt-28" />
      {articles.length === 0 ? (
        <Empty icon="pricetag" title={k.empty} />
      ) : visible.length === 0 ? (
        <Empty icon="pricetag" title={k.emptyState} />
      ) : (
        <div className="es-grid" id="my-articles">
          {visible.map((a) => {
            const cat = category(a.category_code)
            const cover = covers.get(a.id)
            return (
              <PhotoCard
                key={a.id}
                href={`${base}/${a.id}`}
                src={cover ? `/api/files/partner/${cover}` : null}
                fallback="pricetag"
                title={locale === 'fr' && a.name_fr ? a.name_fr : a.name}
                badge={<Pill tone={TONE[a.status as keyof typeof TONE]}>{e.states[a.status]}</Pill>}
                sub={cat ? `${nameOf(locale, cat)} · ${t.choices.unit[cat.quantity_mode]}` : undefined}
              >
                <Money amount={a.price} locale={locale} />
                {a.status === 'refused' && a.refuse_reason && (
                  <small>
                    {k.refused}: {a.refuse_reason}
                  </small>
                )}
              </PhotoCard>
            )
          })}
        </div>
      )}
      {list.length > shownMax && (
        <div className="mt-4 grid justify-items-center">
          <Link href={`${href(on)}${on === 'all' ? '?' : '&'}n=${shownMax + STEP}`} scroll={false} className="es-btn es-btn-line">
            {k.more}
          </Link>
        </div>
      )}

      {!session.house && (
        <div className="mt-3 flex justify-center">
          <SheetOpen target={COLLECTIONS} className="es-btn es-btn-ghost es-btn-sm">
            {k.collections}
          </SheetOpen>
        </div>
      )}

      {/* the one main action: an item in one line (photo, name, kind with its unit, price); it goes to the team, or
          stays a draft (live P3) */}
      {!full && (
        <Sheet id={ADD} title={k.addTitle} kicker={quota} closeLabel={v.frame.close}>
          <form action={quickItemAction} className="es-form" id="quick-item">
            <input type="hidden" name="locale" value={locale} />
            <label className="es-field">
              <span>{k.name}</span>
              <input id="q-name" className="es-input" name="name" required minLength={2} maxLength={120} />
            </label>
            <label className="es-field">
              <span>{k.kind}</span>
              <select id="q-category" className="es-input" name="category_code" required defaultValue="">
                <option value="" disabled>
                  {v.form.pick}
                </option>
                {categories
                  .filter((x) => x.is_active)
                  .map((x) => (
                    <option key={x.code} value={x.code}>
                      {`${nameOf(locale, x)} · ${t.choices.unit[x.quantity_mode]}`}
                    </option>
                  ))}
              </select>
            </label>
            <div className="es-form-row">
              <label className="es-field">
                <span>{k.price}</span>
                <input id="q-price" className="es-input" name="price" inputMode="decimal" dir="ltr" required placeholder="0,000" />
              </label>
              <label className="es-field">
                <span>{k.photo}</span>
                <input className="es-input" type="file" name="photo" accept="image/png,image/jpeg,image/webp" />
              </label>
            </div>
            <p className="es-words">{e.reviewNote}</p>
            <button type="submit" id="q-publish" className="es-btn es-btn-yellow es-btn-block">
              {e.publish}
            </button>
            <button type="submit" id="q-draft" data-do="item_draft" formAction={quickDraftItemAction} className="es-btn es-btn-line es-btn-block">
              {e.draft}
            </button>
          </form>
          {/* the full form (supply, stock, delivery, French text) is its own screen */}
          <Link id="to-detailed" href={`${base}/nouvelle`} className="es-btn es-btn-ghost es-btn-sm mt-3">
            {e.detailed}
          </Link>
        </Sheet>
      )}

      {/* named catalogues: a side trip */}
      <Sheet id={COLLECTIONS} title={k.collections} kicker={k.collectionsHint} closeLabel={v.frame.close}>
        <p className="es-words mb-3">
          {formatNumber(catalogs.length)} / {limitText(maxCatalogs, '∞', formatNumber)}
        </p>
        {catalogs.length > 0 && (
          <ul id="supplier-catalogs" className="es-rows mb-4">
            {catalogs.map((cat) => (
              <li key={cat.id} className="es-row" style={{ gridTemplateColumns: '1fr auto' }}>
                <b className="text-sm">{locale === 'fr' && cat.name_fr ? cat.name_fr : cat.name}</b>
                <form action={deleteCatalogAction}>
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="id" value={cat.id} />
                  <button type="submit" className="es-btn es-btn-ghost es-btn-sm">
                    {t.common.remove}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
        {catalogs.length < maxCatalogs && (
          <form action={createCatalogAction} className="es-form">
            <input type="hidden" name="locale" value={locale} />
            <label className="es-field">
              <span>{t.nav.catalogName}</span>
              <input name="name" required minLength={2} maxLength={80} className="es-input" />
            </label>
            <label className="es-field">
              <span>{t.nav.catalogNameFr}</span>
              <input name="name_fr" dir="ltr" lang="fr" maxLength={80} className="es-input" />
            </label>
            <label className="es-field">
              <span>{t.nav.catalogDesc}</span>
              <input name="description" maxLength={400} className="es-input" />
            </label>
            <button type="submit" className="es-btn es-btn-ink">
              {t.nav.catalogAdd}
            </button>
          </form>
        )}
      </Sheet>
    </>
  )
}
