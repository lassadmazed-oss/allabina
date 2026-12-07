import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Sheet, SheetOpen } from '@/components/espaces/Sheet'
import { DoorHead, Empty, Flash, Money, PhotoCard, Pill, TabLinks } from '@/components/espaces/kit'
import { createCatalogAction, deleteCatalogAction } from '@/lib/actions/portfolio'
import { requireSupplier } from '@/lib/auth'
import { coversOf, getChoiceCategories, getMyArticles } from '@/lib/choice-queries'
import { formatNumber } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getRunningPack } from '@/lib/partner-queries'
import { catalogAllowance, isUnlimited } from '@/lib/partners'
import { getSupplierCatalogs } from '@/lib/portfolio-queries'
import { quickItemAction } from '../../_lib/actions'
import { getPartnerState } from '../../_lib/state'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).v4espaces.catalogue.title }
}

const STATES = ['all', 'pending', 'published', 'refused', 'archived'] as const
type State = (typeof STATES)[number]
const TONE = { pending: 'hot', published: 'ok', refused: 'bad', archived: undefined } as const
/** items on one screen before «show more» (the DOM budget) */
const STEP = 48
const COLLECTIONS = 'collections-sheet'

/**
 * Partner space, door 3 «Catalogue» (supplier, V4). One job: keep my items up to date. One main action: add an item
 * in one line (photo, name, kind with its unit, price). The items in photo cards, 2 per row on a phone, 4 on a
 * computer, filtered by state with link tabs. Named catalogues are a side trip (sheet). Each item opens its own page.
 */
export default async function MyItemsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ etat?: string; n?: string; ok?: string; err?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const v = t.v4espaces
  const k = v.catalogue
  const session = await requireSupplier(locale)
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
  const quota = k.quota.replace('{n}', formatNumber(c.items)).replace('{max}', isUnlimited(c.itemsMax) ? '∞' : formatNumber(c.itemsMax))
  const href = (s: State) => (s === 'all' ? base : `${base}?etat=${s}`)

  return (
    <>
      <DoorHead kicker={v.partner.doors.catalogue} title={k.title} lead={k.lead}>
        <SheetOpen target={COLLECTIONS} className="es-btn es-btn-line es-btn-sm">
          {k.collections}
        </SheetOpen>
      </DoorHead>
      <Flash ok={sp.ok} err={sp.err} t={t} />
      <TabLinks
        label={v.partner.doors.catalogue}
        tabs={[
          { href: base, label: k.title, count: c.items, on: true },
          { href: `/${locale}/fournisseur/produits`, label: k.refPrices, on: false },
        ]}
      />

      {/* the one main action: an item in one line */}
      <section className="es-card es-card-quick" aria-labelledby="quick-title" id="quick-item">
        <div className="es-card-h">
          <h2 id="quick-title">{k.addTitle}</h2>
          <span className="es-words">{quota}</span>
        </div>
        {full ? (
          <p className="es-note is-warn">
            {k.full}{' '}
            <Link href={`/${locale}/fournisseur/abonnement`} className="font-semibold underline">
              {k.bigger}
            </Link>
          </p>
        ) : (
          <form action={quickItemAction} className="es-inline" style={{ ['--cols' as string]: 4 }} encType="multipart/form-data">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="back" value={base} />
            <label className="es-field">
              <span>{k.photo}</span>
              <input className="es-input" type="file" name="photo" accept="image/png,image/jpeg,image/webp" />
            </label>
            <label className="es-field">
              <span>{k.name}</span>
              <input className="es-input" name="name" required minLength={2} maxLength={120} />
            </label>
            <label className="es-field">
              <span>{k.kind}</span>
              <select className="es-input" name="category_code" required defaultValue="">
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
            <label className="es-field">
              <span>{k.price}</span>
              <input className="es-input" name="price" inputMode="decimal" dir="ltr" required placeholder="0,000" />
            </label>
            <button type="submit" className="es-btn es-btn-yellow">
              {k.add}
            </button>
          </form>
        )}
      </section>

      <div className="mt-4">
        <TabLinks label={k.title} id="items-states" tabs={STATES.map((s) => ({ href: href(s), label: k.states[s], count: counts[s], hot: s === 'refused' && counts.refused > 0, on: on === s }))} />
      </div>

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
                badge={<Pill tone={TONE[a.status as keyof typeof TONE]}>{t.choices.statuses[a.status]}</Pill>}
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

      {/* named catalogues: a side trip */}
      <Sheet id={COLLECTIONS} title={k.collections} kicker={k.collectionsHint} closeLabel={v.frame.close}>
        <p className="es-words mb-3">
          {formatNumber(catalogs.length)} / {formatNumber(maxCatalogs)}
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
