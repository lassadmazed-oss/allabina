import Link from 'next/link'
import { Banner, Card, Empty, Field, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall, inputCls, tdCls, thCls } from '@/components/ui'
import { savePackAction, savePackSettingsAction } from '@/lib/actions/partners'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatMoney, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { getInvoices, getLaunchOffer, getPackSettings, getPacks } from '@/lib/partner-queries'
import { INVOICE_STATUSES, launchOpen } from '@/lib/partners'
import { sb } from '@/lib/supabase'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).partners.adminTitle }
}

const decimal = (n: number) => String(n).replace('.', ',')

/**
 * الباكات والفواتير — «3 مستويات … من 59 حتّى لـ200 دينار كلّ شهر» و«أوّل 100 شركة عندهم أوفر»
 * (صاحب المشروع، 18/11/2026). كلّ ثمن وكلّ حدّ يُكتب هنا، لا في البرنامج.
 */
export default async function PacksAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ok?: string; err?: string; statut?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const session = await requireStaff(locale, 'suppliers.read')
  const canManage = session.permissions.has('suppliers.manage')
  const p = t.partners
  const status = (INVOICE_STATUSES as readonly string[]).includes(sp.statut ?? '') ? sp.statut : undefined

  const [packs, settings, offer, invoices, { data: requestData }] = await Promise.all([
    getPacks(false),
    getPackSettings(),
    getLaunchOffer(),
    getInvoices({ status }),
    sb().from('suppliers').select('id, ref, company_name, requested_pack, pack_requested_at').not('requested_pack', 'is', null).order('pack_requested_at', { ascending: false }).limit(100),
  ])
  const requests = (requestData ?? []) as { id: string; ref: string; company_name: string; requested_pack: string; pack_requested_at: string }[]
  const packName = (code: string) => nameOf(locale, packs.find((x) => x.code === code)) || code
  const tone = { issued: 'amber', paid: 'green', cancelled: 'red' } as const

  return (
    <>
      <PageHeader
        title={p.adminTitle}
        lede={p.adminLede}
        action={
          <Link href={`/${locale}/packs`} className={btnGhost}>
            {p.packsTitle}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-3">
          {packs.map((pack) => (
            <form key={pack.code} action={savePackAction} className="grid content-start gap-3 rounded-xl border border-line bg-surface p-4">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="code" value={pack.code} />
              <h2 className="display text-base font-bold text-brand">{nameOf(locale, pack)}</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                <Field label={t.categories.nameAr}>
                  <input id={`pk-ar-${pack.code}`} name="name_ar" required defaultValue={pack.name_ar} disabled={!canManage} className={inputCls} />
                </Field>
                <Field label={t.categories.nameFr}>
                  <input id={`pk-fr-${pack.code}`} name="name_fr" dir="ltr" required defaultValue={pack.name_fr} disabled={!canManage} className={inputCls} />
                </Field>
              </div>
              <Field label={p.monthlyPrice}>
                <input id={`pk-price-${pack.code}`} name="monthly_price" inputMode="decimal" dir="ltr" required defaultValue={decimal(pack.monthly_price)} disabled={!canManage} className={inputCls} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={p.maxPhotos}>
                  <input id={`pk-photos-${pack.code}`} name="max_photos" inputMode="numeric" dir="ltr" required defaultValue={pack.max_photos} disabled={!canManage} className={inputCls} />
                </Field>
                <Field label={p.maxArticles}>
                  <input id={`pk-articles-${pack.code}`} name="max_articles" inputMode="numeric" dir="ltr" required defaultValue={pack.max_articles} disabled={!canManage} className={inputCls} />
                </Field>
              </div>
              {(
                [
                  ['shows_phone', p.showsPhone, pack.shows_phone],
                  ['featured', p.isFeatured, pack.featured],
                  ['is_active', t.common.active, pack.is_active],
                ] as const
              ).map(([name, label, on]) => (
                <label key={name} className="flex items-center gap-2 text-sm text-ink">
                  <input type="checkbox" name={name} defaultChecked={on} disabled={!canManage} className="accent-brand" />
                  {label}
                </label>
              ))}
              {canManage && (
                <button type="submit" className={btnPrimary}>
                  {t.common.save}
                </button>
              )}
            </form>
          ))}
        </div>

        <Card title={p.settingsTitle} hint={p.launchHint}>
          <div className="mb-4">
            <Banner tone={launchOpen(offer) ? 'ok' : 'info'}>
              {p.launchUsed}: <span className="num font-bold">{formatQuantity(offer.used)}</span> / <span className="num">{formatQuantity(offer.slots)}</span>
            </Banner>
          </div>
          <form action={savePackSettingsAction} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input type="hidden" name="locale" value={locale} />
            <Field label={p.launchSlots}>
              <input id="ps-slots" name="launch_slots" inputMode="numeric" dir="ltr" required defaultValue={settings.launch_slots} disabled={!canManage} className={inputCls} />
            </Field>
            <Field label={p.launchDiscount}>
              <input id="ps-discount" name="launch_discount_rate" inputMode="decimal" dir="ltr" required defaultValue={decimal(settings.launch_discount_rate)} disabled={!canManage} className={inputCls} />
            </Field>
            <Field label={p.launchDuration}>
              <input id="ps-months" name="launch_months" inputMode="numeric" dir="ltr" required defaultValue={settings.launch_months} disabled={!canManage} className={inputCls} />
            </Field>
            <Field label={p.vatRate}>
              <input id="ps-vat" name="vat_rate" inputMode="decimal" dir="ltr" required defaultValue={decimal(settings.vat_rate)} disabled={!canManage} className={inputCls} />
            </Field>
            <Field label={p.sellerName} optional={t.common.optional}>
              <input id="ps-seller" name="seller_name" maxLength={120} defaultValue={settings.seller_name ?? ''} disabled={!canManage} className={inputCls} />
            </Field>
            <Field label={p.sellerTaxId} optional={t.common.optional}>
              <input id="ps-taxid" name="seller_tax_id" dir="ltr" maxLength={40} defaultValue={settings.seller_tax_id ?? ''} disabled={!canManage} className={inputCls} />
            </Field>
            <div className="sm:col-span-2">
              <Field label={p.sellerAddress} optional={t.common.optional}>
                <input id="ps-address" name="seller_address" maxLength={200} defaultValue={settings.seller_address ?? ''} disabled={!canManage} className={inputCls} />
              </Field>
            </div>
            {canManage && (
              <div className="sm:col-span-2 lg:col-span-4">
                <button type="submit" className={btnPrimary}>
                  {t.common.save}
                </button>
              </div>
            )}
          </form>
        </Card>

        <Card title={p.requestsTitle}>
          {requests.length === 0 ? (
            <Empty>{p.noRequests}</Empty>
          ) : (
            <ul id="pack-requests" className="grid gap-2">
              {requests.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2 text-sm">
                  <span>
                    <span className="font-semibold text-ink">{r.company_name}</span> <span className="num text-xs text-muted">{ltr(r.ref)}</span>
                    <span className="ms-2 text-ink-soft">
                      {p.wantsPack} «{packName(r.requested_pack)}» · {formatDate(r.pack_requested_at)}
                    </span>
                  </span>
                  <Link href={`/${locale}/admin/fournisseurs/${r.id}#pack`} className={`${btnPrimary} ${btnSmall}`}>
                    {p.subscribeTitle}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={p.invoices}>
          <div className="mb-3 flex flex-wrap gap-2">
            <Link href={`/${locale}/admin/packs`} className={`${btnGhost} ${btnSmall}`}>
              {t.estimates.anyStatus}
            </Link>
            {INVOICE_STATUSES.map((s) => (
              <Link key={s} href={`/${locale}/admin/packs?statut=${s}`} className={`${s === status ? btnPrimary : btnGhost} ${btnSmall}`}>
                {p.statuses[s]}
              </Link>
            ))}
          </div>
          {invoices.length === 0 ? (
            <Empty>{p.noInvoices}</Empty>
          ) : (
            <div className="table-wrap">
              <table id="pack-invoices">
                <thead>
                  <tr>
                    <th className={thCls}>{p.invoice}</th>
                    <th className={thCls}>{p.client}</th>
                    <th className={thCls}>{p.pack}</th>
                    <th className={thCls}>{p.totalHT}</th>
                    <th className={thCls}>{p.totalTTC}</th>
                    <th className={thCls}>{t.common.status}</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((i) => (
                    <tr key={i.id}>
                      <td className={tdCls}>
                        <Link href={`/${locale}/admin/packs/factures/${i.id}`} className="num font-semibold text-brand underline-offset-4 hover:underline">
                          {ltr(i.ref)}
                        </Link>
                        <span className="block text-xs text-muted">{formatDate(i.issued_on)}</span>
                      </td>
                      <td className={tdCls}>{i.suppliers?.company_name ?? '—'}</td>
                      <td className={tdCls}>
                        {locale === 'ar' ? i.pack_name_ar : i.pack_name_fr}
                        <span className="num block text-xs text-muted">
                          {formatQuantity(i.months)} {p.monthsUnit}
                        </span>
                      </td>
                      <td className={`${tdCls} num`}>{formatMoney(i.amount_ht, locale)}</td>
                      <td className={`${tdCls} num font-semibold`}>{formatMoney(i.amount_ttc, locale)}</td>
                      <td className={tdCls}>
                        <Pill tone={tone[i.status]}>{p.statuses[i.status]}</Pill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
