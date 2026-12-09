import Link from 'next/link'
import { Banner, Card, Empty, Flash, PageHeader, btnDanger, btnGhost } from '@/components/ui'
import { purgePartnersAction } from '@/lib/actions/corbeille'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatNumber, ltr } from '@/lib/format'
import { getDict, toLocale } from '@/lib/i18n'
import { FOOTPRINT_COUNTS, getFootprints, getPartnersByIds, idsOf, isBlocked, type PartnerRow } from '@/lib/partner-trash'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).trash.partners.purgeTitle }
}

/**
 * «امسح الشركاء نهائيًا» (09/12/2026): شاشة فيها كلّ شريك مختار من السلّة، شنوّة يتمسح معاه، وحساب الدخول متاعو شنوّة
 * يصيرلو، قبل الزرّ. المربوط بديفي ولّا بمشروع حريف مبعوث ولّا بشراءات مشروع ما يتمسحش (القاعدة ترفض): يتقال شكون ماسكو.
 */
export default async function PurgePartnersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ ids?: string | string[]; err?: string }>
}) {
  const { locale: rawLocale } = await params
  const locale = toLocale(rawLocale)
  const sp = await searchParams
  const t = getDict(locale)
  const x = t.trash.partners
  await requireStaff(locale, 'suppliers.delete')
  const chosen = (await getPartnersByIds(idsOf(sp.ids))).filter((p) => p.deleted_at)
  const prints = await getFootprints(chosen.map((p) => p.id))
  const ready = chosen.filter((p) => !isBlocked(prints.get(p.id)))
  const accountLine = (p: PartnerRow) => (p.account === 'none' ? x.accountNone : p.account === 'supplier' ? x.accountClosed : x.accountKept)

  return (
    <>
      <PageHeader title={x.purgeTitle} lede={x.purgeLede} />
      <Flash err={sp.err} t={t} />
      {chosen.length === 0 ? (
        <Card>
          <Empty>{x.none}</Empty>
        </Card>
      ) : (
        <div className="grid gap-4">
          {chosen.map((p) => {
            const f = prints.get(p.id)
            const blocked = isBlocked(f)
            const counts = FOOTPRINT_COUNTS.filter((k) => (f?.counts[k] ?? 0) > 0)
            return (
              <Card key={p.id}>
                <div id={`purge-${p.ref}`}>
                  <p className="flex flex-wrap items-center gap-2 text-base">
                    <span className="font-bold text-ink">{p.company_name}</span>
                    <span className="num text-xs text-muted">{ltr(p.ref)}</span>
                    <span className="text-xs text-muted">
                      {t.trash.since} <span className="num">{formatDate(p.deleted_at as string)}</span>
                    </span>
                  </p>
                  {blocked ? (
                    <div className="mt-3">
                      <Banner tone="warn">
                        <span className="block font-semibold">{x.blocked}</span>
                        <span className="block text-sm">{x.blockedWhy}</span>
                        <span className="num block text-sm">{ltr((f?.ties ?? []).join(' · '))}</span>
                      </Banner>
                    </div>
                  ) : (
                    <>
                      {counts.length > 0 ? (
                        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                          {counts.map((k) => (
                            <li key={k}>
                              {x.counts[k]} <span className="num font-semibold">{formatNumber(f?.counts[k] ?? 0)}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      <p className="mt-2 text-xs text-muted">{accountLine(p)}</p>
                    </>
                  )}
                </div>
              </Card>
            )
          })}
          <Card>
            <ul className="list-disc ps-5 text-xs leading-6 text-muted">
              <li>{x.stays}</li>
              <li>{t.trash.purgeAudit}</li>
            </ul>
            <div className="mt-4">
              <Banner tone="bad">{ready.length > 0 ? t.trash.purgeWarning : x.blockedAll}</Banner>
            </div>
            <form action={purgePartnersAction} className="mt-5 flex flex-wrap gap-2">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="confirm" value="yes" />
              {ready.map((p) => (
                <input key={p.id} type="hidden" name="ids" value={p.id} />
              ))}
              {ready.length > 0 ? (
                <button id="purge-partners-confirm" type="submit" className={btnDanger}>
                  {x.purgeConfirm} · <span className="num">{formatNumber(ready.length)}</span>
                </button>
              ) : null}
              <Link href={`/${locale}/admin/corbeille`} className={btnGhost}>
                {t.trash.cancel}
              </Link>
            </form>
          </Card>
        </div>
      )}
    </>
  )
}
