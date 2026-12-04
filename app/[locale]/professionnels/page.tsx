import Link from 'next/link'
import { Suspense } from 'react'
import PublicHeader from '@/components/PublicHeader'
import { UrlFlash, WhenParam } from '@/components/UrlFlash'
import { Banner, Field, btnGhost, btnPrimary } from '@/components/ui'
import { submitProApplicationAction } from '@/lib/actions/pros'
import { flashTexts } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ABOUT_MAX, ABOUT_MIN, CRAFTS, EXPERIENCE_MAX } from '@/lib/pros'
import Turnstile from '@/components/Turnstile'
import { publicGovernorates } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح، و`?envoye=1`
 * و`?err=` يتقراو فيه (components/UrlFlash.tsx).
 */
export const revalidate = 300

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
export default async function ProsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const p = t.pros
  const governorates = await publicGovernorates()

  const sentBox = (
    <section id="recu" className="mt-6 scroll-mt-4 rounded-2xl border border-ok bg-ok-soft p-5">
      <h2 className="display text-lg font-bold text-ok">{p.sentTitle}</h2>
      <p className="mt-1 text-sm leading-7 text-ink">{p.sentBody}</p>
      <div className="mt-4">
        <Link href={`/${locale}`} className={btnGhost}>
          {t.brand}
        </Link>
      </div>
    </section>
  )
  const form = (
    <section id="form" className="mt-6 scroll-mt-4 rounded-2xl border border-line bg-surface p-5">
      <Suspense fallback={null}>
        <UrlFlash texts={flashTexts(t, [], ['citizen_name', 'email_invalid', 'phone_invalid', 'pro_about', 'pro_craft', 'quantity_invalid', 'human_check', 'form_busy', 'form_too_many', 'file_missing', 'file_too_big', 'file_type', 'generic'])} />
      </Suspense>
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
  )

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/professionnels" />

      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
        <h1 className="display text-2xl font-extrabold text-brand sm:text-3xl">{p.title}</h1>
        <p className="mt-2 leading-8 text-ink-soft">{p.lede}</p>
        <p className="mt-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-soft">{p.notPack}</p>

        {/* «تمّ» (`?envoye=1`، بعد الإرسال) يتقرا في المتصفّح: الفورم يتحضّر مع الصفحة */}
        <Suspense fallback={form}>
          <WhenParam name="envoye" value="1" otherwise={form}>
            {sentBox}
          </WhenParam>
        </Suspense>

        <div className="mt-6">
          <Banner tone="info">{p.packsNote}</Banner>
        </div>
      </main>
    </div>
  )
}
