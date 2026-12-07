import Link from 'next/link'
import { Suspense } from 'react'
import PublicHeader from '@/components/PublicHeader'
import { WhenParam } from '@/components/UrlFlash'
import { DsUrlFlash } from '@/components/ds/b6/DsFlash'
import { Swoosh } from '@/components/ds/b6/parts'
import { Ic3d, Ico, pick, v } from '@/components/ds/parts'
import { submitProApplicationAction } from '@/lib/actions/pros'
import { flashTexts } from '@/lib/form'
import { getDict, nameOf, toLocale } from '@/lib/i18n'
import { ABOUT_MAX, ABOUT_MIN, CRAFTS, EXPERIENCE_MAX } from '@/lib/pros'
import Turnstile from '@/components/Turnstile'
import { publicGovernorates } from '@/lib/public-cache'
import { pageSeo } from '@/lib/seo'
import '@/styles/ds/legal.css'
import '@/styles/ds/auth.css'
import '@/styles/ds-b6.css'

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

/**
 * «مهني تحبّ تخدم؟» — «المهني اللي يحبّ يخدم يبعث لنا السي في نتاعو: شنوّة يخدم وشنوّة يعمل وشنوّة
 * خدم، للإدارة. كان شافت أنّو يستحقّ، نكلّموه … حتّى واحد ترونسبورتور» (صاحب المشروع، 19/11/2026).
 *
 * ليس باكاً ولا صفحة شريك: نموذجٌ بلا حساب، ما يُبعث فيه يصل الإدارة وحدها ولا يُنشر.
 *
 * بلبنات التصميم الجديد (الدفعة 6، 07/12/2026): الواجهة الدافية كيما «اتّصل بنا» (الشريحة، العنوان بكلمتو الذهبية،
 * «كيفاش يمشي» في ثلاث بطاقات)، والنموذج بخانات صفحات الدخول متاع التصميم (auth.css: .ax-box، .ax-btn) في بطاقة
 * بيضاء، وعلى جنبها الحرف اللي نحتاجوها، «موش باك»، والباكات للشركات. نفس الخانات ونفس الأسامي ونفس الفعل.
 */
export default async function ProsPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = toLocale((await params).locale)
  const t = getDict(locale)
  const p = t.pros
  const L = pick(locale)
  const governorates = await publicGovernorates()
  const optional = <small className="b6-opt">{t.common.optional}</small>
  const chev = <Ico id="chev" className="i b6-chev" />

  const steps = [
    { icon: 'upload', title: L('ابعث ما تتقنه', 'Envoyez votre profil'), body: L('حرفتك، خبرتك، وصورة من خدمتك ولّا السي في متاعك.', 'Votre métier, votre expérience, une photo de votre travail ou votre CV.') },
    { icon: 'magnifier', title: L('الإدارة تدرس طلبك', 'La direction l’étudie'), body: L('طلبك ما يتنشرش: يقراه فريق اللّبنة برك.', 'Votre demande n’est pas publiée : seule l’équipe la lit.') },
    { icon: 'phone', title: L('نكلّموك', 'On vous appelle'), body: L('كان تناسب مشاريعنا، نعيّطولك على النومرو اللي كتبتو.', 'Si votre profil convient à nos projets, on vous appelle.') },
  ]

  const sentBox = (
    <section id="recu" className="b6-sec b6-sec--end" aria-labelledby="recu-t">
      {/* زرّ الرأس يمشي لـ#form: بعد الإرسال يوصل لـ«تمّ» عوض ما يقعد في بلاصتو */}
      <div id="form" className="container">
        <div className="b6-done">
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
    <section id="form" className="b6-sec b6-sec--end" aria-labelledby="form-t">
      <div className="container b6-pro-grid">
        <div className="b6-form-card ds-c-auth">
          <div className="b6-form-head">
            <span className="b6-form-ic" aria-hidden="true">
              <Ic3d name="trowel" size={52} />
            </span>
            <div>
              <h2 id="form-t">{L('عرّفنا بروحك', 'Présentez-vous')}</h2>
              <p>{p.notPack}</p>
            </div>
          </div>
          <Suspense fallback={null}>
            <DsUrlFlash texts={flashTexts(t, [], ['citizen_name', 'email_invalid', 'phone_invalid', 'pro_about', 'pro_craft', 'quantity_invalid', 'human_check', 'form_busy', 'form_too_many', 'file_missing', 'file_too_big', 'file_type', 'generic'])} />
          </Suspense>
          <form action={submitProApplicationAction} className="ax-form">
            <input type="hidden" name="locale" value={locale} />
            {/* خانة لا يراها الإنسان: من يملؤها روبوت */}
            <div aria-hidden="true" className="b6-trap">
              <label>
                Site
                <input name="company_url" tabIndex={-1} autoComplete="off" />
              </label>
            </div>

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
                  <input id="pro-phone" name="phone" type="tel" dir="ltr" required inputMode="numeric" autoComplete="tel" className="ax-in" aria-describedby="pro-phone-hint" />
                </div>
                <p id="pro-phone-hint" className="b6-hint">
                  {t.citizens.phoneHint}
                </p>
              </div>
            </div>

            <div className="ax-two">
              <div className="ax-f">
                <label className="ax-l" htmlFor="pro-craft">
                  {p.craft}
                </label>
                <div className="ax-box">
                  <span className="ax-ic" aria-hidden="true">
                    <Ic3d name="hardhat" size={24} />
                  </span>
                  <select id="pro-craft" name="craft" required defaultValue="" className="ax-in ax-sel">
                    <option value="" disabled>
                      —
                    </option>
                    {CRAFTS.map((c) => (
                      <option key={c} value={c}>
                        {p.crafts[c]}
                      </option>
                    ))}
                  </select>
                  {chev}
                </div>
              </div>
              <div className="ax-f">
                <label className="ax-l" htmlFor="pro-craft-other">
                  {p.craftOther} {optional}
                </label>
                <div className="ax-box">
                  <input id="pro-craft-other" name="craft_other" maxLength={80} className="ax-in" />
                </div>
              </div>
            </div>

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
              <label className="ax-l" htmlFor="pro-about">
                {p.about}
              </label>
              <div className="ax-box b6-box-area">
                <textarea id="pro-about" name="about" required minLength={ABOUT_MIN} maxLength={ABOUT_MAX} rows={6} className="ax-in" aria-describedby="pro-about-hint" />
              </div>
              <p id="pro-about-hint" className="b6-hint">
                {p.aboutHint}
              </p>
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

        <aside className="b6-pro-side" aria-label={L('شكون نحتاجو', 'Les métiers recherchés')}>
          <div className="b6-side-card b6-side-card--dark">
            <h3>{L('حرف نحتاجوها', 'Les métiers qu’on cherche')}</h3>
            <ul className="b6-crafts">
              {CRAFTS.filter((c) => c !== 'autre').map((c) => (
                <li key={c}>{p.crafts[c]}</li>
              ))}
            </ul>
            <p>{L('حرفتك موش في القائمة؟ اختار «حرفة أخرى» واكتبها.', 'Votre métier n’y est pas ? Choisissez « autre » et écrivez-le.')}</p>
          </div>
          <div className="b6-side-card">
            <Ic3d name="handshake" size={48} />
            <p>{p.packsNote}</p>
            <Link className="btn btn-outline-dark" href={`/${locale}/packs`}>
              {L('الباكات', t.app.packs)}
              <Ico id="arrow" className="i i-move b6-flip" />
            </Link>
          </div>
        </aside>
      </div>
    </section>
  )

  return (
    <>
      <PublicHeader locale={locale} t={t} path="/professionnels" overlay solid />
      <div className="ds ds-c-legal">
        <main id="main" className="lg b6-pros">
          <section className="lg-hero" aria-labelledby="lg-title" data-animate>
            <span className="pt-sun" aria-hidden="true"></span>
            <span className="pt-dotgrid" aria-hidden="true"></span>
            <div className="container lg-hero-in">
              <p className="pt-chip" data-up>
                <Ic3d name="hardhat" size={36} eager />
                {L('للمهنيين', 'Professionnels')}
              </p>
              <h1 id="lg-title" data-up style={v({ '--d': '.06s' })}>
                {L('مهني وتحبّ تخدم مع', 'Professionnel du bâtiment :')}{' '}
                <span className="pt-gold">
                  {L('اللَّبنة؟', 'travaillez avec nous')}
                  <Swoosh />
                </span>
              </h1>
              <p className="lg-lead" data-up style={v({ '--d': '.12s' })}>
                {p.lede}
              </p>
              <p className="b6-hero-acts" data-up style={v({ '--d': '.16s' })}>
                <a className="btn btn-primary btn-lg magnetic" href="#form">
                  {p.cta}
                  <Ico id="arrow" className="i i-move b6-flip" />
                </a>
              </p>
              <ol className="ct-ways b6-benefits b6-steps3" data-up style={v({ '--d': '.2s' })}>
                {steps.map((s, k) => (
                  <li key={s.icon} className={`ct-way${k === 0 ? ' ct-way--y' : ''}`}>
                    <div className="ct-way-top">
                      <span className="ct-way-ic" aria-hidden="true">
                        <Ic3d name={s.icon} size={54} eager />
                      </span>
                      <b className="b6-step-n" aria-hidden="true">
                        {k + 1}
                      </b>
                    </div>
                    <div>
                      <p className="b6-benefit">{s.title}</p>
                      <p className="b6-step-b">{s.body}</p>
                    </div>
                  </li>
                ))}
              </ol>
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
