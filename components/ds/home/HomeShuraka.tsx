import Link from 'next/link'
import { Fragment } from 'react'
import { Ic3d, Ico, v } from '@/components/ds/parts'
import { metierIcon } from '@/components/ds/partenaires/metiers'
import ShurakaTabs from '@/components/ds/home/ShurakaTabs'
import { HOME_PARTNERS_MIN, HOME_PARTNERS_PHONE } from '@/lib/ds/home-partners'
import { fileImage, sizedFile } from '@/lib/file-image'
import type { Dict, Locale } from '@/lib/i18n'
import { isTrade, partnerSlug } from '@/lib/partners'
import { FAMILY_ART, type PartnerFamily } from '@/lib/shuraka'
import '@/styles/ds/partners-home.css'
import '@/styles/ds-v4.css'
import '@/styles/v4/home-families.css'

export type ShurakaCard = {
  id: string
  ref: string
  name: string
  trade: string
  city: string
  /** /api/files/… (تصويرة الشريك، تصميمو ولّا قطعة من كتالوجو)؛ null = بلا تصويرة ← تصويرة عائلتو (FAMILY_ART) */
  photo: string | null
  logo: string | null
  featured: boolean
}

/** عائلة في «شركاؤنا»: بطاقاتها (8 على الأكثر)، عدد الحقيقيين فيها (الزرّ)، وعددها الكلّ في /partenaires («شوف الكلّ») */
export type ShurakaFamily = { key: PartnerFamily; count: number; total: number; cards: ShurakaCard[] }
/** «من خدمة شركائنا»: تصويرة حقيقية من خدمة الشريك */
export type ShurakaShot = { id: string; ref: string; name: string; trade: string; src: string }

/** عرض البطاقة الحقيقي (partners-home.css): زوز في السطر حتّى 820، ومن بعد أربعة، والحاوية 1200 */
export const SHURAKA_SIZES = '(max-width: 640px) calc(50vw - 23px), (max-width: 820px) calc(50vw - 36px), (max-width: 1240px) calc(25vw - 26px), 284px'
/** عرض تصويرة الشريط (home-families.css) */
const WORK_SIZES = '(max-width: 640px) 46vw, 240px'

/** أيقونات النقاط الثلاثة في الشريط: الصفحة، التصاور، الحرفاء */
const BANNER_ICONS = ['shop', 'upload', 'phone']

/** اسم بالحروف اللاتينية برك (FATISKA design): الكلمة الأولى كبيرة والباقي صغير، كيما التصميم و/partenaires */
const latinWord = (name: string): [string, string] | null => {
  if (/[؀-ۿ]/.test(name) || !/[A-Za-z]/.test(name)) return null
  const [head, ...rest] = name.trim().split(/\s+/)
  return [head, rest.join(' ')]
}

/**
 * «شركاؤنا» = القسم الثاني في الصفحة الأولى (#shuraka، partners-home.css). صاحب المشروع 09/12/2026 («you summed up
 * everything, I don't like that. I want you to separate the partners»؛ 10/12 عبر المنسّق: «I want it in the LANDING page
 * first»):
 *   1. الرأس وسطرو كيف قبل، و«كلّ الشركاء» ← /partenaires.
 *   2. أزرار العائلات بأعدادها (ShurakaTabs): الزرّ يبدّل البطاقات في بلاصتها. في كلّ عائلة 8 بطاقات على الأكثر (6 في
 *      التليفون، زوز في السطر؛ 4 في السطر في الكمبيوتر؛ أقلّ من 4 ← بطاقة «عندك شركة؟» معاهم)، المميّز في الأوّل بـ«شريك مميّز»، ثمّ «شوف الكلّ (N)» ← قسمها في
 *      /partenaires. بلا تصويرة ← تصويرة عائلتو؛ بلا شعار ← أيقونة صنعتو. ما فمّا حتّى حرف في بلاصة شعار.
 *   3. «من خدمة شركائنا»: شريط قصير من تصاور حقيقية، بالاسم والصنعة، والتصويرة ← صفحة الشريك.
 *   4. جدار الشعارات اللي كان يعاود الشركاء الكلّ (ثلاث مرّات في الصفحة، بالحروف) تنحّى.
 *   5. «عندك شركة؟ اعرضها معانا» في الآخر كيف قبل.
 * شكون يبان وبأيّ ترتيب: lib/ds/home-partners.ts (بلا شركات «مثال»).
 *
 * صاحب المشروع (08/12، عبر الوكيل 4): البطاقات تطلع كي يوصلها السكرول وتترفع تحت الفأرة (data-animate / data-up متاع
 * runtime.ts، وبلا حركة لمن طلبها)؛ «كلّ الشركاء» زرّ غامق باين؛ و«عندك شركة؟» شريط في الآخر يفسّر وفيه زرّ ذهبي.
 */
export default function HomeShuraka({ locale, t, families, work }: { locale: Locale; t: Dict; families: ShurakaFamily[]; work: ShurakaShot[] }) {
  const x = t.v4public.home
  const w = t.v4public.partnersPage
  const to = (p: string) => `/${locale}${p}`
  const tradeName = (trade: string) => (isTrade(trade) ? t.partners.trades[trade] : trade)
  return (
    <section className="pn" id="shuraka" aria-labelledby="pn-title" data-animate>
      <div className="container">
        <div className="pn-head">
          <div>
            <p className="pn-kicker">
              <span aria-hidden="true"></span>
              {x.kicker}
            </p>
            <h2 id="pn-title">{x.title}</h2>
            <p className="pn-lead">{x.lead}</p>
          </div>
          <Link className="pn-all pn-all--solid" href={to('/partenaires')}>
            <span>{x.all}</span>
            <span className="pn-all-ic" aria-hidden="true">
              <Ico id="arrow" className="i" />
            </span>
          </Link>
        </div>
        <ShurakaTabs
          label={w.familiesLabel}
          tabs={families.map((f) => ({ key: f.key, name: w.families[f.key], count: f.count }))}
          ends={families.map((f) => (
            <SeeFamily key={f.key} href={to(`/partenaires#famille-${f.key}`)} text={x.familyAll.replace('{n}', String(f.total))} />
          ))}
          panels={families.map((f) => (
            <Fragment key={f.key}>
              <ul className="pn-grid">
                {f.cards.map((c, i) => {
                  const word = latinWord(c.name)
                  return (
                    <li key={c.id} className={i >= HOME_PARTNERS_PHONE ? 'pn-more' : undefined} data-up style={v({ '--d': `${Math.min(i, 7) * 0.07}s` })}>
                      <Link className={`pn-card${c.featured ? ' pn-card--star' : ''}`} href={to(`/partenaires/${partnerSlug(c.ref)}`)}>
                        <span className={`pn-ph${c.photo ? '' : ' pn-ph--art'}`}>
                          {c.photo ? (
                            // eslint-disable-next-line @next/next/no-img-element -- تتقرا من /api/files بعد فحص الظهور
                            <img {...fileImage(c.photo, 'card', SHURAKA_SIZES)} width={640} height={480} alt="" loading="lazy" decoding="async" />
                          ) : (
                            // تصويرة العائلة (من تصاور الموقع، موش خدمة الشريك)
                            // eslint-disable-next-line @next/next/no-img-element -- صورة ثابتة من public/ds
                            <img src={FAMILY_ART[f.key]} width={480} height={320} alt="" loading="lazy" decoding="async" />
                          )}
                          {c.featured && <span className="pn-flag">{x.featured}</span>}
                        </span>
                        <span className={`pn-logo${c.logo ? '' : ' pn-logo--trade'}`}>
                          {c.logo ? (
                            // eslint-disable-next-line @next/next/no-img-element -- الشعار من /api/files
                            <img src={sizedFile(c.logo, 160)} srcSet={`${sizedFile(c.logo, 320)} 2x`} width={160} height={160} alt="" loading="lazy" decoding="async" />
                          ) : (
                            <Ic3d name={metierIcon(c.trade)} size={40} />
                          )}
                        </span>
                        <span className="pn-body">
                          {word ? (
                            <b className="pn-name pn-name--word" lang="en" dir="ltr">
                              {word[0]} {word[1] && <small>{word[1]}</small>}
                            </b>
                          ) : (
                            <b className="pn-name" dir="auto">
                              {c.name}
                            </b>
                          )}
                          <span className="pn-trade">
                            <Ic3d name={metierIcon(c.trade)} size={22} />
                            {tradeName(c.trade)}
                          </span>
                          {c.city && (
                            <span className="pn-city">
                              <Ic3d name="pin" size={16} />
                              {c.city}
                            </span>
                          )}
                        </span>
                      </Link>
                    </li>
                  )
                })}
                {f.cards.length < HOME_PARTNERS_MIN && (
                  <li data-up style={v({ '--d': `${Math.min(f.cards.length, 7) * 0.07}s` })}>
                    <Link className="pn-card pn-card--join" href={to('/pro')}>
                      <span className="pn-join-ic">
                        <Ic3d name="handshake" size={72} />
                      </span>
                      <span className="pn-body">
                        <b className="pn-name pn-name--wrap">{x.join}</b>
                        <span className="pn-city">{x.joinSub}</span>
                      </span>
                    </Link>
                  </li>
                )}
              </ul>
              {/* التليفون: «شوف الكلّ» تحت البطاقات (في الكمبيوتر هو في صفّ الأزرار) */}
              <p className="pnf-foot">
                <SeeFamily href={to(`/partenaires#famille-${f.key}`)} text={x.familyAll.replace('{n}', String(f.total))} />
              </p>
            </Fragment>
          ))}
        />
        {work.length > 0 && (
          <div className="pnf-work">
            <h3 className="pnf-work-t">{w.work}</h3>
            <ul className="pnf-strip" id="shuraka-work">
              {work.map((s) => (
                <li key={s.id}>
                  <Link className="pnf-shot" href={to(`/partenaires/${partnerSlug(s.ref)}`)}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- تتقرا من /api/files بعد فحص الظهور */}
                    <img {...fileImage(s.src, 'card', WORK_SIZES)} width={640} height={480} alt="" loading="lazy" decoding="async" />
                    <span className="pnf-cap">
                      <b dir="auto">{s.name}</b>
                      <small>{tradeName(s.trade)}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        {/* «عندك شركة؟»: كان رابط مسطّر تحت البطاقات، ولّى شريط يفسّر شنوّة تاخذ الشركة (نفس وعد /pro) */}
        <aside className="pn-banner" aria-labelledby="pn-banner-t" data-up>
          <span className="pn-banner-ic" aria-hidden="true">
            <Ic3d name="handshake" size={88} />
          </span>
          <div className="pn-banner-copy">
            <h3 id="pn-banner-t">{x.join}</h3>
            <p>{x.bannerText}</p>
            <ul>
              {x.bannerPoints.map((point, i) => (
                <li key={point}>
                  <Ic3d name={BANNER_ICONS[i] ?? 'medal'} size={28} />
                  {point}
                </li>
              ))}
            </ul>
          </div>
          <div className="pn-banner-go">
            <Link className="pn-banner-btn" href={to('/pro')}>
              <span>{x.bannerCta}</span>
              <span className="pn-banner-btn-ic" aria-hidden="true">
                <Ico id="arrow" className="i" />
              </span>
            </Link>
            <small>{x.bannerNote}</small>
          </div>
        </aside>
      </div>
    </section>
  )
}

/** «شوف الكلّ (N)» ← قسم العائلة في /partenaires */
function SeeFamily({ href, text }: { href: string; text: string }) {
  return (
    <Link className="pnf-all" href={href}>
      {text}
      <Ico id="arrow" className="i" />
    </Link>
  )
}
