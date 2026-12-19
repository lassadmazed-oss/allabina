import Link from 'next/link'
import { Suspense } from 'react'
import PublicHeader from '@/components/PublicHeader'
import Turnstile from '@/components/Turnstile'
import { WhenParam } from '@/components/UrlFlash'
import { DsUrlFlash } from '@/components/ds/b6/DsFlash'
import { Ic3d, Ico } from '@/components/ds/parts'
import { PhotoHero } from '@/components/ds/v4/kit'
import { submitProApplicationAction } from '@/lib/actions/pros'
import { flashTexts } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ABOUT_MAX, ABOUT_MIN, CRAFTS, EXPERIENCE_MAX } from '@/lib/pros'
import { publicGovernorates } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/auth.css'
import '@/styles/ds-b6.css'
import '@/styles/ds-v4.css'
import '@/styles/v4/hirafiyin-page.css'

/**
 * صفحة عمومية مخبّية (04/12/2026، «سرعة الصفحات العمومية»، المرحلة 2): ما تقراش الجلسة ولا الطلب، فتتحضّر مرّة
 * وتتبعث جاهزة؛ تتجدّد كي الإدارة تبدّل (revalidatePublic) وإلّا كلّ خمس دقايق. الحساب يجي في المتصفّح، و`?envoye=1`
 * و`?err=` يتقراو فيه (components/UrlFlash.tsx، components/ds/b6/DsFlash.tsx).
 */
export const revalidate = 300

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  return { ...pageSeo(locale, '/professionnels', t), title: t.pros.title }
}

/** كلّ حرفة بأيقونتها (الأيقونات ثلاثية الأبعاد متاع المشروع) */
const CRAFT_ICON: Record<(typeof CRAFTS)[number], string> = {
  macon: 'bricks',
  ferrailleur: 'wall',
  coffreur: 'brick-grey',
  electricien: 'bulb',
  plombier: 'faucet',
  peintre: 'paint',
  carreleur: 'floor',
  platrier: 'trowel',
  menuisier: 'door',
  soudeur: 'toolbox',
  etancheur: 'shield',
  transporteur: 'roadmap',
  engins: 'crane',
  chefchantier: 'hardhat',
  autre: 'magnifier',
}

/**
 * «مهني تحبّ تخدم؟» — «المهني اللي يحبّ يخدم يبعث لنا السي في نتاعو: شنوّة يخدم وشنوّة يعمل وشنوّة
 * خدم، للإدارة. كان شافت أنّو يستحقّ، نكلّموه … حتّى واحد ترونسبورتور» (صاحب المشروع، 19/11/2026).
 *
 * ليس باكاً ولا صفحة شريك: نموذجٌ بلا حساب، ما يُبعث فيه يصل الإدارة وحدها ولا يُنشر.
 *
 * V4 (07/12/2026، «تبديل كامل»): الواجهة الغامقة بتصويرة الحضيرة، زرّ واحد يهبط للفورم، والخطوات الثلاثة في سطر.
 * الحرف ولّاو هوما الاختيار: بطاقات بأيقوناتها (راديو `craft`) عوض قائمة منسدلة — ضغطة وحدة؛ «حرفة أخرى» تحلّ خانتها.
 * المطلوب الأوّل (الحرفة، الاسم، التليفون، شنوّة تعرف)، والباقي تحت «زيد على روحك». نفس الأسامي ونفس الفعل.
 */
export default async function ProsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const p = t.pros
  const x = t.v4public.pros
  const governorates = await publicGovernorates()
  const optional = <small className="b6-opt">{t.common.optional}</small>
  const chev = <Ico id="chev" className="i b6-chev" />

  const sentBox = (
    <section className="v4-sec v4-sec--end" aria-labelledby="recu-t">
      {/* زرّ الواجهة يمشي لـ#form: بعد الإرسال يوصل لـ«تمّ» عوض ما يقعد في بلاصتو */}
      <div id="form" className="container">
        <div id="recu" className="b6-done">
          <Ic3d name="medal" size={88} eager />
          <h2 id="recu-t">{p.sentTitle}</h2>
          <p>{p.sentBody}</p>
          <Link href={`/${locale}`} className="btn btn-dark btn-lg">
            {t.auth.notFoundHome}
            <Ico id="arrow" className="i i-move b6-flip" />
          </Link>
        </div>
      </div>
    </section>
  )

  const form = (
    <section className="v4-sec v4-sec--end" aria-labelledby="form-t">
      <div id="form" className="container">
        <div className="v4-pro-card ds-c-auth">
          <div className="v4-pro-head">
            <p className="hf-kick">{x.formKick}</p>
            <h2 id="form-t">{x.formTitle}</h2>
            <p>{p.notPack}</p>
          </div>
          <Suspense fallback={null}>
            <DsUrlFlash texts={flashTexts(t, [], ['citizen_name', 'email_invalid', 'phone_invalid', 'pro_about', 'pro_craft', 'quantity_invalid', 'human_check', 'form_busy', 'form_too_many', 'file_missing', 'file_too_big', 'file_type', 'generic'])} />
          </Suspense>
          <form action={submitProApplicationAction} className="ax-form v4-pro-form">
            <input type="hidden" name="locale" value={locale} />
            {/* خانة لا يراها الإنسان: من يملؤها روبوت */}
            <div aria-hidden="true" className="b6-trap">
              <label>
                Site
                <input name="company_url" tabIndex={-1} autoComplete="off" />
              </label>
            </div>

            {/* 1 · الحرفة: البطاقات هوما الاختيار */}
            <fieldset className="v4-crafts">
              <legend className="ax-l">{p.craft}</legend>
              <ul>
                {CRAFTS.map((c, k) => (
                  <li key={c}>
                    <label className="v4-craft">
                      <input type="radio" name="craft" value={c} required={k === 0} />
                      <span className="v4-craft-in">
                        <Ic3d name={CRAFT_ICON[c]} size={34} />
                        <span>{p.crafts[c]}</span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
            <div className="ax-f v4-craft-other">
              <label className="ax-l" htmlFor="pro-craft-other">
                {p.craftOther}
              </label>
              <div className="ax-box">
                <input id="pro-craft-other" name="craft_other" maxLength={80} className="ax-in" />
              </div>
            </div>

            {/* 2 · شكونك */}
            <div className="ax-two">
              <div className="ax-f">
                <label className="ax-l" htmlFor="pro-name">
                  {p.fullName}
                </label>
                <div className="ax-box">
                  <input id="pro-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" className="ax-in" />
                </div>
              </div>
              <div className="ax-f">
                <label className="ax-l" htmlFor="pro-phone">
                  {p.phone}
                </label>
                <div className="ax-box" dir="ltr">
                  <span className="ax-cc" aria-hidden="true">
                    <Ico id="tn" className="b6-flag" />
                    +216
                  </span>
                  <input id="pro-phone" name="phone" type="tel" dir="ltr" required inputMode="numeric" autoComplete="tel" placeholder="20 123 456" className="ax-in" aria-describedby="pro-phone-hint" />
                </div>
                <p id="pro-phone-hint" className="b6-hint">
                  {t.citizens.phoneHint}
                </p>
              </div>
            </div>

            {/* 3 · شنوّة تعرف تعمل */}
            <div className="ax-f">
              <label className="ax-l" htmlFor="pro-about">
                {p.about}
              </label>
              <div className="ax-box b6-box-area">
                <textarea id="pro-about" name="about" required minLength={ABOUT_MIN} maxLength={ABOUT_MAX} rows={4} className="ax-in" aria-describedby="pro-about-hint" />
              </div>
              <p id="pro-about-hint" className="b6-hint">
                {p.aboutHint}
              </p>
            </div>

            {/* الباقي اختياري: مطوي (الخانات تتبعث حتّى كي يكون مسكّر) */}
            <details className="v4-more">
              <summary>
                <Ic3d name="upload" size={28} />
                <span>
                  <b>{x.more}</b>
                  <small>{x.moreSub}</small>
                </span>
                {chev}
              </summary>
              <div className="v4-more-in">
                <div className="ax-two">
                  <div className="ax-f">
                    <label className="ax-l" htmlFor="pro-experience">
                      {p.experience} {optional}
                    </label>
                    <div className="ax-box" dir="ltr">
                      <input id="pro-experience" name="experience_years" type="number" dir="ltr" min={0} max={EXPERIENCE_MAX} step={1} inputMode="numeric" className="ax-in" />
                    </div>
                  </div>
                  <div className="ax-f">
                    <label className="ax-l" htmlFor="pro-gov">
                      {t.suppliers.governorate} {optional}
                    </label>
                    <div className="ax-box">
                      <span className="ax-ic" aria-hidden="true">
                        <Ic3d name="pin" size={24} />
                      </span>
                      <select id="pro-gov" name="governorate" defaultValue="" className="ax-in ax-sel">
                        <option value="">—</option>
                        {governorates.map((g) => (
                          <option key={g.code} value={g.code}>
                            {nameOf(locale, g)}
                          </option>
                        ))}
                      </select>
                      {chev}
                    </div>
                  </div>
                </div>
                <div className="ax-f">
                  <label className="ax-l" htmlFor="pro-cv">
                    {p.cv} {optional}
                  </label>
                  <div className="ax-box b6-box-file">
                    <span className="ax-ic" aria-hidden="true">
                      <Ic3d name="upload" size={24} />
                    </span>
                    <input id="pro-cv" name="cv" type="file" accept="application/pdf,image/jpeg,image/png" className="ax-in" aria-describedby="pro-cv-hint" />
                  </div>
                  <p id="pro-cv-hint" className="b6-hint">
                    {p.cvHint}
                  </p>
                </div>
                <div className="ax-f">
                  <label className="ax-l" htmlFor="pro-email">
                    {p.email} {optional}
                  </label>
                  <div className="ax-box" dir="ltr">
                    <span className="ax-ic" aria-hidden="true">
                      <Ic3d name="mail" size={24} />
                    </span>
                    <input id="pro-email" name="email" type="email" dir="ltr" maxLength={200} autoComplete="email" className="ax-in" />
                  </div>
                </div>
              </div>
            </details>

            <button type="submit" className="ax-btn">
              <span className="ax-btn-t">{p.submit}</span>
              <span className="arrow-swap" aria-hidden="true">
                <Ico id="arrow" className="i b6-flip" />
                <Ico id="arrow" className="i b6-flip" />
              </span>
            </button>
            <Turnstile />
          </form>
        </div>
        <p className="v4-pro-packs">
          {x.company}{' '}
          <Link className="v4-link" href={`/${locale}/pro`}>
            {x.companyLink}
          </Link>
        </p>
      </div>
    </section>
  )

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/professionnels" overlay />
      <div className="ds">
        <main id="main" className="v4-pros">
          <PhotoHero photo="apropos" pos="40% 50%" labelledBy="pros-title">
            <p className="v4-chip">
              <Ic3d name="hardhat" size={28} eager />
              {x.chip}
            </p>
            <h1 id="pros-title">
              {x.titleA} <span className="v4-gold">{x.titleB}</span>
            </h1>
            <p className="v4-hero-lead">{p.homeBody}</p>
            <a className="btn btn-primary btn-lg v4-hero-cta" href="#form">
              {p.cta}
              <Ico id="arrow" className="i i-move b6-flip" />
            </a>
            <ol className="v4-steps3" aria-label={x.stepsLabel}>
              {x.steps.map((s, k) => (
                <li key={s}>
                  <b aria-hidden="true">{k + 1}</b>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
          </PhotoHero>

          {/* Saif 19/12/2026: the craftsmen's own page — who we look for, how, why, then the form */}
          <section className="hf-sec" aria-labelledby="hf-who-t" data-animate>
            <div className="container">
              <div className="hf-head">
                <p className="hf-kick">{x.whoKick}</p>
                <h2 id="hf-who-t">{x.whoTitle}</h2>
                <p>{x.whoSub}</p>
              </div>
              <ul className="hf-crafts">
                {CRAFTS.filter((c) => c !== 'autre').map((c) => (
                  <li key={c}>
                    <Ic3d name={CRAFT_ICON[c]} size={52} />
                    <span>{p.crafts[c]}</span>
                  </li>
                ))}
                <li className="hf-crafts-other">
                  <a href="#form">
                    <Ic3d name={CRAFT_ICON.autre} size={52} />
                    <span>{p.craftOther}</span>
                  </a>
                </li>
              </ul>
            </div>
          </section>

          <section className="hf-sec hf-sec--how" aria-labelledby="hf-how-t" data-animate>
            <div className="container">
              <div className="hf-head">
                <p className="hf-kick">{x.howKick}</p>
                <h2 id="hf-how-t">{x.howTitle}</h2>
              </div>
              <ol className="hf-how">
                {x.how.map((s, k) => (
                  <li key={s.t}>
                    <b aria-hidden="true">{k + 1}</b>
                    <h3>{s.t}</h3>
                    <p>{s.p}</p>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section className="hf-sec" aria-labelledby="hf-why-t" data-animate>
            <div className="container">
              <div className="hf-head">
                <p className="hf-kick">{x.whyKick}</p>
                <h2 id="hf-why-t">{x.whyTitle}</h2>
              </div>
              <ul className="hf-why">
                {x.why.map((w) => (
                  <li key={w.t}>
                    <Ic3d name={w.ic} size={56} />
                    <h3>{w.t}</h3>
                    <p>{w.p}</p>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* «تمّ» (`?envoye=1`، بعد الإرسال) يتقرا في المتصفّح: الفورم يتحضّر مع الصفحة */}
          <Suspense fallback={form}>
            <WhenParam name="envoye" value="1" otherwise={form}>
              {sentBox}
            </WhenParam>
          </Suspense>
        </main>
      </div>
    </>
  )
}
