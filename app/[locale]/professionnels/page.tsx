import Link from 'next/link'
import PublicHeader from '@/components/PublicHeader'
import { Banner, Field, Flash, btnGhost, btnPrimary } from '@/components/ui'
import { submitProApplicationAction } from '@/lib/actions/pros'
import { getSession } from '@/lib/auth'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ABOUT_MAX, ABOUT_MIN, CRAFTS, EXPERIENCE_MAX } from '@/lib/pros'
import Turnstile from '@/components/Turnstile'
import { publicGovernorates } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/professionnels', t), title: t.pros.title }
}

/**
 * «مهني تحبّ تخدم؟» — «المهني اللي يحبّ يخدم يبعث لنا السي في نتاعو: شنوّة يخدم وشنوّة يعمل وشنوّة
 * خدم، للإدارة. كان شافت أنّو يستحقّ، نكلّموه … حتّى واحد ترونسبورتور» (صاحب المشروع، 19/11/2026).
 *
 * ليس باكاً ولا صفحة شريك: نموذجٌ بلا حساب، ما يُبعث فيه يصل الإدارة وحدها ولا يُنشر.
 */
export default async function ProsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; err?: string; envoye?: string }> }) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const p = t.pros
  const [session, governorates] = await Promise.all([getSession(), publicGovernorates()])
  const sent = sp.envoye === '1'

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} session={session} path="/professionnels" />

      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{p.title}</h1>
        <p className="mt-2 leading-8 text-ink-soft">{p.lede}</p>
        <p className="mt-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-soft">{p.notPack}</p>

        {sent ? (
          <section id="recu" className="mt-6 scroll-mt-4 rounded-2xl border border-ok bg-ok-soft p-5">
            <h2 className="display text-lg font-bold text-ok">{p.sentTitle}</h2>
            <p className="mt-1 text-sm leading-7 text-ink">{p.sentBody}</p>
            <div className="mt-4">
              <Link href={`/${locale}`} className={btnGhost}>
                {t.brand}
              </Link>
            </div>
          </section>
        ) : (
          <section id="form" className="mt-6 scroll-mt-4 rounded-2xl border border-line bg-surface p-5">
            <Flash ok={sp.ok} err={sp.err} t={t} />
            <form action={submitProApplicationAction} className="grid gap-4">
              <input type="hidden" name="locale" value={locale} />
              {/* خانة لا يراها الإنسان: من يملؤها روبوت */}
              <div aria-hidden="true" className="absolute -start-[9999px] size-px overflow-hidden">
                <label>
                  Site
                  <input name="company_url" tabIndex={-1} autoComplete="off" />
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={p.fullName}>
                  <input id="pro-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" className="ui-input" />
                </Field>
                <Field label={p.phone} hint={t.citizens.phoneHint}>
                  <input id="pro-phone" name="phone" type="tel" dir="ltr" required inputMode="numeric" autoComplete="tel" className="ui-input" />
                </Field>
                <Field label={p.craft}>
                  <select id="pro-craft" name="craft" required defaultValue="" className="ui-input">
                    <option value="" disabled>
                      —
                    </option>
                    {CRAFTS.map((c) => (
                      <option key={c} value={c}>
                        {p.crafts[c]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={p.craftOther} optional={t.common.optional}>
                  <input id="pro-craft-other" name="craft_other" maxLength={80} className="ui-input" />
                </Field>
                <Field label={p.experience} optional={t.common.optional}>
                  <input id="pro-experience" name="experience_years" type="number" dir="ltr" min={0} max={EXPERIENCE_MAX} step={1} inputMode="numeric" className="ui-input" />
                </Field>
                <Field label={t.suppliers.governorate} optional={t.common.optional}>
                  <select id="pro-gov" name="governorate" defaultValue="" className="ui-input">
                    <option value="">—</option>
                    {governorates.map((g) => (
                      <option key={g.code} value={g.code}>
                        {nameOf(locale, g)}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <Field label={p.about} hint={p.aboutHint}>
                <textarea id="pro-about" name="about" required minLength={ABOUT_MIN} maxLength={ABOUT_MAX} rows={6} className="ui-input" />
              </Field>
              <Field label={p.cv} hint={p.cvHint} optional={t.common.optional}>
                <input id="pro-cv" name="cv" type="file" accept="application/pdf,image/jpeg,image/png" className="ui-input" />
              </Field>
              <Field label={p.email} optional={t.common.optional}>
                <input id="pro-email" name="email" type="email" dir="ltr" maxLength={200} autoComplete="email" className="ui-input" />
              </Field>

              <div>
                <button type="submit" className={btnPrimary}>
                  {p.submit}
                </button>
              </div>
              <Turnstile />
            </form>
          </section>
        )}

        <div className="mt-6">
          <Banner tone="info">{p.packsNote}</Banner>
        </div>
      </main>
    </div>
  )
}
