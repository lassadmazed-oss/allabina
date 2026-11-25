import Link from 'next/link'
import { Card, Empty, Flash, PageHeader, Pill, btnGhost, btnPrimary, btnSmall, inputCls } from '@/components/ui'
import { setProApplicationStatusAction } from '@/lib/actions/pros'
import { requireStaff } from '@/lib/auth'
import { formatDate, formatQuantity, ltr } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { phoneLabel } from '@/lib/partners'
import { getProApplications } from '@/lib/pro-queries'
import { PRO_STATUSES, isCraft, isProStatus } from '@/lib/pros'
import { getGovernorates } from '@/lib/queries'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: getDict(toLocale((await params).locale)).pros.adminTitle }
}

/**
 * طلبات المهنيين — «يبعث لنا شنوّة يخدم وشنوّة خدم، للإدارة. كان شافت أنّو يستحقّ يخدم معانا،
 * نكلّموه» (صاحب المشروع، 19/11/2026). للفريق وحده: لا شيء من هذه الصفحة يُنشر.
 */
export default async function ProApplicationsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string; statut?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.pros
  const session = await requireStaff(locale, 'suppliers.read')
  const canManage = session.permissions.has('suppliers.followup')
  const status = sp.statut && isProStatus(sp.statut) ? sp.statut : undefined
  const [applications, governorates] = await Promise.all([getProApplications({ status }), getGovernorates()])
  const path = `/${locale}/admin/candidatures`
  const tone = { new: 'gold', contacted: 'blue', accepted: 'green', refused: 'gray' } as const

  return (
    <>
      <PageHeader
        title={p.adminTitle}
        lede={p.adminLede}
        action={
          <Link href={`/${locale}/professionnels`} className={btnGhost}>
            {p.title}
          </Link>
        }
      />
      <Flash ok={sp.ok} err={sp.err} t={t} />

      <nav className="mb-4 flex flex-wrap gap-2">
        <Link href={path} className={`${status ? btnGhost : btnPrimary} ${btnSmall}`}>
          {p.anyStatus}
        </Link>
        {PRO_STATUSES.map((s) => (
          <Link key={s} href={`${path}?statut=${s}`} className={`${s === status ? btnPrimary : btnGhost} ${btnSmall}`}>
            {p.statuses[s]}
          </Link>
        ))}
      </nav>

      {applications.length === 0 ? (
        <Card>
          <Empty>{p.empty}</Empty>
        </Card>
      ) : (
        <ul id="pro-applications" className="grid gap-4">
          {applications.map((a) => {
            const zone = nameOf(locale, governorates.find((g) => g.code === a.governorate_code))
            const craft = a.craft === 'autre' && a.craft_other ? a.craft_other : isCraft(a.craft) ? p.crafts[a.craft] : a.craft
            const state = isProStatus(a.status) ? a.status : 'new'
            return (
              <li key={a.id} className="rounded-xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="display text-lg font-bold text-brand">
                      {a.full_name} <span className="num text-xs font-normal text-muted">{ltr(a.ref)}</span>
                    </p>
                    <p className="mt-0.5 text-sm text-ink">
                      <span className="font-semibold">{craft}</span>
                      {zone !== '—' && <span className="text-ink-soft"> · {zone}</span>}
                      {a.experience_years !== null && (
                        <span className="text-ink-soft">
                          {' · '}
                          {p.years}: <span className="num font-semibold text-ink">{formatQuantity(a.experience_years)}</span>
                        </span>
                      )}
                    </p>
                    <p className="mt-1 text-sm">
                      <a href={`tel:${a.phone}`} className="num font-semibold text-brand underline underline-offset-4">
                        {ltr(phoneLabel(a.phone))}
                      </a>
                      {a.email && (
                        <a href={`mailto:${a.email}`} className="num ms-3 text-brand underline underline-offset-4">
                          {ltr(a.email)}
                        </a>
                      )}
                    </p>
                  </div>
                  <div className="text-end">
                    <Pill tone={tone[state]}>{p.statuses[state]}</Pill>
                    <p className="mt-1 text-xs text-muted">
                      {p.received} <span className="num">{formatDate(a.created_at)}</span>
                    </p>
                  </div>
                </div>

                <p className="mt-3 rounded-lg bg-canvas px-3 py-2 text-sm leading-7 whitespace-pre-line text-ink">{a.about}</p>

                <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                  {a.has_cv ? (
                    <a href={`/api/files/candidature/${a.id}`} target="_blank" rel="noopener" className={`${btnGhost} ${btnSmall}`}>
                      {p.openCv}
                    </a>
                  ) : (
                    <span className="text-xs text-muted">{p.noCv}</span>
                  )}
                  {canManage ? (
                    <form action={setProApplicationStatusAction} className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-1.5">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="id" value={a.id} />
                      <input name="note" maxLength={500} defaultValue={a.note ?? ''} aria-label={p.note} placeholder={p.note} className={`${inputCls} min-w-40 flex-1`} />
                      <select name="status" defaultValue={state} aria-label={t.common.status} className={`${inputCls} w-auto`}>
                        {PRO_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {p.statuses[s]}
                          </option>
                        ))}
                      </select>
                      <button type="submit" className={`${btnPrimary} ${btnSmall}`}>
                        {p.setStatus}
                      </button>
                    </form>
                  ) : (
                    a.note && <p className="text-sm text-ink-soft">{a.note}</p>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
