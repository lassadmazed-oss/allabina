import Link from 'next/link'
import { Suspense } from 'react'
import AmountWords from '@/components/AmountWords'
import AdPlacement from '@/components/AdPlacement'
import AdShowcase from '@/components/AdShowcase'
import PublicHeader from '@/components/PublicHeader'
import { UrlFlash, WhenParam } from '@/components/UrlFlash'
import { Field, btnGhost, btnPrimary } from '@/components/ui'
import { submitAdRequestAction } from '@/lib/actions/ads'
import { flashTexts } from '@/lib/form'
import { formatMoney } from '@/lib/format'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import Turnstile from '@/components/Turnstile'
import { pageSeo } from '@/lib/seo'
import { publicAdSpaces } from '@/lib/public-cache'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح، و`?envoye=1`
 * و`?err=` يتقراو فيه (components/UrlFlash.tsx).
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/publicite', t), title: t.ads.title }
}

/**
 * «أعلن معنا» — «خلّق لنا مساحات إشهارية، على خاطر مش نبيعوها للعباد احنا زادة» (صاحب المشروع،
 * 19/11/2026). المساحتان كما هما في القاعدة؛ الثمن يُكتب إن كتبه صاحب المشروع، وإلّا «اتّصل بنا».
 * الطلب بلا حساب: يصل الفريق، والباقي بالهاتف. لا دفع على المنصّة.
 *
 * العرض (21/11/2026، «بريزونتاسيون مزيانة، مفهومة لينا وللشركاء»): كلّ مساحة ببطاقتها — اسمها،
 * وصفها، ثمنها، وبجانبها مصغَّر الصفحة والمكان معلَّم بالذهبي (components/AdPlacement.tsx).
 */
export default async function AdvertisePage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const a = t.ads
  const spaces = await publicAdSpaces()

  const sentBox = (
    <section id="recu" className="scroll-mt-4 rounded-2xl border border-ok bg-ok-soft p-5">
      <h2 className="display text-lg font-bold text-ok">{a.sentTitle}</h2>
      <p className="mt-1 text-sm leading-7 text-ink">{a.sentBody}</p>
      <div className="mt-4">
        <Link href={`/${locale}`} className={btnGhost}>
          {t.brand}
        </Link>
      </div>
    </section>
  )
  const form = (
    <section id="demande" className="scroll-mt-4 rounded-2xl border border-line bg-surface p-5">
      <h2 className="display mb-3 text-lg font-bold text-brand">{a.formTitle}</h2>
      <Suspense fallback={null}>
        <UrlFlash texts={flashTexts(t, [], ['citizen_name', 'phone_invalid', 'human_check', 'form_busy', 'form_too_many', 'generic'])} />
      </Suspense>
      <form action={submitAdRequestAction} className="grid gap-4">
        <input type="hidden" name="locale" value={locale} />
        {/* خانة لا يراها الإنسان: من يملؤها روبوت */}
        <div aria-hidden="true" className="absolute -start-[9999px] size-px overflow-hidden">
          <label>
            Site
            <input name="company_url" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={a.fullName}>
            <input id="ad-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" className="ui-input" />
          </Field>
          <Field label={a.phone} hint={t.citizens.phoneHint}>
            <input id="ad-phone" name="phone" type="tel" dir="ltr" required inputMode="numeric" autoComplete="tel" className="ui-input" />
          </Field>
          <Field label={a.company} optional={t.common.optional}>
            <input id="ad-company" name="company" maxLength={120} autoComplete="organization" className="ui-input" />
          </Field>
          <Field label={a.space}>
            <select id="ad-space" name="space_code" defaultValue="" className="ui-input">
              <option value="">{a.anySpace}</option>
              {spaces.map((s) => (
                <option key={s.code} value={s.code}>
                  {nameOf(locale, s)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label={a.message} optional={t.common.optional}>
          <textarea id="ad-message" name="message" maxLength={600} rows={4} className="ui-input" />
        </Field>
        <div>
          <button type="submit" className={btnPrimary}>
            {a.submit}
          </button>
        </div>
        <Turnstile />
      </form>
    </section>
  )

  return (
    <div className="min-h-dvh bg-canvas">
      <PublicHeader locale={locale} t={t} path="/publicite" />

      <main>
        <div className="mx-auto max-w-6xl px-4 pt-8 sm:pt-14">
          <h1 className="section-title display text-2xl font-extrabold text-ink sm:text-4xl">{a.title}</h1>
          <p className="mt-3 max-w-3xl leading-8 text-ink-soft sm:text-lg">{a.lede}</p>

          <h2 className="display mt-9 text-lg font-bold text-brand sm:mt-12">{a.spacesTitle}</h2>
          <ul id="ad-spaces" className={`mt-4 grid gap-4 lg:gap-5 ${spaces.length > 1 ? 'lg:grid-cols-2' : 'max-w-3xl'}`}>
            {spaces.map((s) => (
              <li key={s.code} className="grid gap-5 rounded-xl border border-line bg-surface p-5 sm:grid-cols-[minmax(0,1fr)_13rem] sm:items-center sm:p-6">
                <div className="min-w-0">
                <h3 className="display text-lg font-bold text-brand">{nameOf(locale, s)}</h3>
                <p className="mt-1 text-sm leading-7 text-ink-soft">{locale === 'fr' ? s.summary_fr : s.summary_ar}</p>
                <p className="mt-4 border-t border-line pt-3 text-sm">
                  {s.monthly_price > 0 ? (
                    <>
                      <span className="num display text-xl font-extrabold text-gold">{formatMoney(s.monthly_price, locale)}</span> <span className="text-xs text-muted">{a.perMonth}</span>
                      <AmountWords amount={s.monthly_price} locale={locale} />
                    </>
                  ) : (
                    <span className="font-semibold text-ink">{a.askPrice}</span>
                  )}
                </p>
                </div>
                {/* أين تظهر: مصغَّر الصفحة، والمساحة معلَّمة بالذهبي */}
                <AdPlacement code={s.code} />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-ink-soft">
            {a.packNote}{' '}
            <Link href={`/${locale}/packs`} className="font-semibold text-brand underline underline-offset-4">
              {a.seePacks}
            </Link>
          </p>
        </div>

        {/* الواجهة كما يراها الزائر في الصفحة الأولى: ما يشتريه المعلن */}
        <AdShowcase locale={locale} t={t} />

        <div className="mx-auto grid max-w-6xl gap-5 px-4 py-10 lg:grid-cols-2 lg:items-start">
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="display text-lg font-bold text-brand">{a.howTitle}</h2>
            <p className="mt-2 text-sm leading-8 text-ink-soft">{a.howBody}</p>
          </section>

          {/* «تمّ» (`?envoye=1`، بعد الإرسال) يتقرا في المتصفّح: الفورم يتحضّر مع الصفحة */}
          <Suspense fallback={form}>
            <WhenParam name="envoye" value="1" otherwise={form}>
              {sentBox}
            </WhenParam>
          </Suspense>
        </div>
      </main>
    </div>
  )
}
