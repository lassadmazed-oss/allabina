import Link from 'next/link'
import PartnerLogo from '@/components/PartnerLogo'
import PublicHeader from '@/components/PublicHeader'
import { Empty, Pill, btnGhost, btnGold, inputCls } from '@/components/ui'
import { getSession } from '@/lib/auth'
import { formatNumber } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ARCHITECT_TRADES, SPECIALTIES, isSpecialty, partnerSlug } from '@/lib/partners'
import { publicDesignCounts, publicDirectory, publicGovernorates } from '@/lib/public-cache'
import { partnerIn } from '@/lib/french-text'
import { fileImage } from '@/lib/file-image'
import { pageSeo } from '@/lib/seo'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/architectes', t), title: t.archi.title }
}

const chip = 'tap rounded-full border px-3.5 py-1.5 text-sm font-semibold transition'

/**
 * «اختر معماريك» — طلب صاحب المشروع (19/11/2026): «نحبّو نركّزو على المهنة هذه ونفالوريزيوها
 * برشا … اللي باش يعمّر يبدا عندو يختار شكون المهندس اللي باش يخدملو».
 *
 * دليلٌ للمعماريين وحدهم: كلّ واحد باختصاصاته («مصحّات، عمارات، فيلات»)، خبرته وتصاميمه.
 * يظهر من حسابه مفعَّل وله باك جارٍ — نفس شرط الدليل (النظرة partner_directory).
 */
export default async function ArchitectsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ specialite?: string; zone?: string; type?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const a = t.archi
  // «عندنا المهندس المعماري، وعندنا الأرشيتاكت انتيريور: زادة يظهّر أعماله» — نوعان في نفس الصفحة
  const kind = sp.type === 'interieur' ? 'architecteinterieur' : 'architecte'
  // الاختصاصات (فيلات، عمارات، مصحّات…) تخصّ المعماري وحده
  const specialty = kind === 'architecte' && sp.specialite && isSpecialty(sp.specialite) ? sp.specialite : ''
  const [session, governorates] = await Promise.all([getSession(), publicGovernorates()])
  const zone = governorates.some((g) => g.code === sp.zone) ? (sp.zone as string) : ''
  // النصوص بالفرنسية (04/12/2026): اسم المكتب وسطره بالفرنسية كي يكونو
  const architects = (await publicDirectory(kind, zone, specialty)).map((x) => partnerIn(locale, x))
  const designs = await publicDesignCounts(architects.map((x) => x.supplier_id))
  const path = `/${locale}/architectes`
  const href = (k: string, s: string) => {
    const q = new URLSearchParams()
    if (k === 'architecteinterieur') q.set('type', 'interieur')
    if (s) q.set('specialite', s)
    if (zone) q.set('zone', zone)
    const text = q.toString()
    return text ? `${path}?${text}` : path
  }
  const link = (s: string) => href(kind, s)

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/architectes" />

      <main>
        <section className="border-b border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-5 sm:py-10">
            <h1 className="display text-2xl font-extrabold text-brand sm:text-4xl">{a.title}</h1>
            <p className="mt-1 max-w-3xl text-sm leading-7 text-ink-soft sm:mt-2 sm:text-base sm:leading-8">{a.lede}</p>
            {/* الهاتف: الأدوار الثلاثة في سطر واحد لكلٍّ (رقم وعنوان)؛ شرحها للشاشات الأوسع */}
            <ol className="mt-4 grid gap-2 sm:mt-6 sm:grid-cols-3 sm:gap-3">
              {(
                [
                  [a.role1Title, a.role1Body],
                  [a.role2Title, a.role2Body],
                  [a.role3Title, a.role3Body],
                ] as const
              ).map(([title, body], i) => (
                <li key={title} className="flex items-center gap-2.5 rounded-2xl border border-line bg-canvas px-3 py-2 sm:block sm:p-4">
                  <span className="num display grid size-8 shrink-0 place-items-center rounded-full bg-gold-soft text-sm font-extrabold text-gold">{i + 1}</span>
                  <h2 className="display text-sm font-bold text-brand sm:mt-2 sm:text-base">{title}</h2>
                  <p className="mt-1 hidden text-sm leading-6 text-ink-soft sm:block">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <div className="mx-auto max-w-6xl px-4 py-5 sm:py-8">
          <nav id="architect-kinds" className="chips mb-3 sm:mb-4" aria-label={a.kindsLabel}>
            {ARCHITECT_TRADES.map((k) => (
              <Link key={k} href={href(k, '')} aria-current={k === kind ? 'true' : undefined} className={`${k === kind ? btnGold : btnGhost} min-h-11 px-5`}>
                {a.kinds[k]}
              </Link>
            ))}
          </nav>

          <nav className={kind === 'architecte' ? 'chips' : 'hidden'} aria-label={a.specialtiesLabel}>
            <Link href={link('')} className={`${chip} ${specialty === '' ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:border-brand'}`}>
              {a.anySpecialty}
            </Link>
            {SPECIALTIES.map((x) => (
              <Link key={x} href={link(x)} className={`${chip} ${specialty === x ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface text-ink hover:border-brand'}`}>
                {a.specialties[x]}
              </Link>
            ))}
          </nav>

          <form method="get" action={path} className="mt-3 flex flex-wrap items-center gap-2">
            {kind === 'architecteinterieur' && <input type="hidden" name="type" value="interieur" />}
            {specialty && <input type="hidden" name="specialite" value={specialty} />}
            <select name="zone" defaultValue={zone} aria-label={t.suppliers.governorate} className={`${inputCls} w-auto`}>
              <option value="">{t.partners.anyZone}</option>
              {governorates.map((g) => (
                <option key={g.code} value={g.code}>
                  {nameOf(locale, g)}
                </option>
              ))}
            </select>
            <button type="submit" className={btnGhost}>
              {t.common.filter}
            </button>
          </form>

          {architects.length === 0 ? (
            <div className="mt-6">
              <Empty>{kind === 'architecte' ? a.empty : a.emptyInterior}</Empty>
            </div>
          ) : (
            <ul id="architects" className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {architects.map((x) => {
                const summary = designs.get(x.supplier_id)
                const count = summary?.count ?? 0
                const zoneName = nameOf(locale, governorates.find((g) => g.code === x.governorate_code))
                return (
                  <li key={x.supplier_id} className={`flex flex-col overflow-hidden rounded-2xl border bg-surface ${x.featured ? 'border-gold' : 'border-line'}`}>
                    <Link href={`/${locale}/partenaires/${partnerSlug(x.ref)}`} className="block aspect-[3/2] bg-brand-soft">
                      {x.cover ? (
                        // eslint-disable-next-line @next/next/no-img-element -- الصورة تُقرأ من /api/files بعد فحص الظهور
                        <img {...fileImage(`/api/files/partner/${x.cover}`, 'card')} alt={x.company_name} loading="lazy" className="size-full object-cover" />
                      ) : (
                        summary?.cover && (
                          // eslint-disable-next-line @next/next/no-img-element -- صورة تصميم منشور له
                          <img {...fileImage(`/api/files/model/${summary.cover}`, 'card')} alt={x.company_name} loading="lazy" className="size-full object-cover" />
                        )
                      )}
                    </Link>
                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <div className="flex items-center gap-3">
                        <PartnerLogo id={x.logo_media_id} name={x.company_name} />
                        <div className="min-w-0">
                          <h2 className="display text-lg font-bold text-brand">
                            <Link href={`/${locale}/partenaires/${partnerSlug(x.ref)}`} className="tap inline-block underline-offset-4 hover:underline">
                              {x.company_name}
                            </Link>
                          </h2>
                          <p className="text-xs text-muted">
                            {zoneName !== '—' && <span>{zoneName}</span>}
                            {x.experience_years !== null && (
                              <span>
                                {zoneName !== '—' ? ' · ' : ''}
                                <span className="num font-semibold text-ink">{formatNumber(x.experience_years)}</span> {a.years}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                      {x.specialties.length > 0 && (
                        <p className="flex flex-wrap gap-1.5">
                          {x.specialties.map((s) => (
                            <Pill key={s} tone="blue">
                              {(a.specialties as Record<string, string>)[s] ?? s}
                            </Pill>
                          ))}
                        </p>
                      )}
                      {x.presentation && <p className="line-clamp-3 text-sm leading-6 text-ink-soft">{x.presentation}</p>}
                      <div className="mt-auto flex items-center justify-between gap-3 pt-2">
                        <span className="text-xs text-muted">
                          <span className="num font-bold text-ink">{formatNumber(count)}</span> {a.designsCount}
                        </span>
                        <Link href={`/${locale}/partenaires/${partnerSlug(x.ref)}`} className={btnGold}>
                          {a.see}
                        </Link>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          <section className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-brand-deep px-5 py-6 text-white sm:px-8">
            <div className="min-w-0">
              <h2 className="display text-lg font-bold">{a.joinTitle}</h2>
              <p className="mt-1 text-sm text-white/80">{a.joinBody}</p>
            </div>
            <Link href={`/${locale}/packs`} className={btnGold}>
              {t.partners.becomeCta}
            </Link>
          </section>
        </div>
      </main>
    </div>
  )
}
