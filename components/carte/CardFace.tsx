import { companyPhoneLabel } from '@/lib/company'
import { ltr } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { qrMatrix, qrPath } from '@/lib/qr'
import '@/styles/carte-face.css'

/**
 * «بطاقة اللّبنة» مرسومة (القطعة الثانية، 11/12/2026): نفس الرسمة في «بطاقتي» عند الحريف، في الإدارة، وفي ورقة الطباعة
 * بقياس البطاقة البنكية (85,6 × 54 مم). كلّ القياسات بالنسبة لعرض البطاقة (cqw)، فتكبر وتصغر وتتطبع بنفس الشكل.
 *
 * الرسمة (Saif 11/12/2026، «take this design exactly», صورتين): سوداء، لوحات غامقة بالمايل فوق بعضها وخطّ ذهبي لامع؛
 * الشعار ذهبي بالبروز، «بطاقة اللَّبنة» بالأبيض، إطار ذهبي «بطاقة امتيازات»؛ الاسم كبير بالأبيض؛ الرقم و«صالحة حتّى»
 * (العنوان بالذهبي والقيمة بالأبيض)؛ رمز QR في مربّع أبيض بحاشية ذهبية. الوجه: الخطّ ينزل من الفوق (الصورة الثانية)؛
 * الظهر: يطلع من التحت (الصورة الأولى). بالعربي البطاقة تتقلب كيف المراية (الرسمة تتبع اتّجاه الصفحة).
 * الشعار هو العلامة الرسمية (الدائرة في الوسط)، موش المربّع اللي في الصورة.
 */

/** رمز QR بهامشو الأبيض (4 مربّعات)، مرسوم SVG */
export function QrCode({ value, label, className = '' }: { value: string; label: string; className?: string }) {
  const matrix = qrMatrix(value)
  const n = matrix.length + 8
  return (
    <svg className={className} viewBox={`0 0 ${n} ${n}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#fff" />
      <path d={qrPath(matrix)} fill="#14171A" />
    </svg>
  )
}

/** العلامة الرسمية (components/ds/b6/parts LogoMark) بالذهبي اللامع والبروز: ظلّ تحتها، تدرّج معدني، وحاشية تلمع */
const MARK = 'M44.86 17A22 22 0 1 0 44.86 31H36.7A14.5 14.5 0 1 1 36.7 17Z'
function GoldMark({ id }: { id: string }) {
  return (
    <svg className="bqf-mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-m`} x1="6" y1="4" x2="40" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFF1BF" />
          <stop offset=".24" stopColor="#E9C467" />
          <stop offset=".52" stopColor="#B58629" />
          <stop offset=".76" stopColor="#F0CC6A" />
          <stop offset="1" stopColor="#8C6320" />
        </linearGradient>
        <linearGradient id={`${id}-e`} x1="0" y1="2" x2="0" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FFF7D6" />
          <stop offset="1" stopColor="#6E4C17" />
        </linearGradient>
      </defs>
      <g transform="translate(.8 1.3)" fill="#000" opacity=".5">
        <path d={MARK} />
        <circle cx="24" cy="24" r="6.3" />
      </g>
      <g fill={`url(#${id}-m)`} stroke={`url(#${id}-e)`} strokeWidth=".8">
        <path d={MARK} />
        <circle cx="24" cy="24" r="6.3" />
      </g>
    </svg>
  )
}

/**
 * الخلفية: لوحات غامقة بالمايل (كلّ وحدة بظلّها على اللي تحتها) والخطّ الذهبي. `rise`: الخطّ يطلع من التحت (الظهر).
 * القياس نفس نسبة البطاقة (856 × 540 = 85,6 × 54)، فما تتمطّطش.
 */
function CardArt({ id, rise = false }: { id: string; rise?: boolean }) {
  const bar = rise ? { x1: 592, y1: 540, x2: 856, y2: 246 } : { x1: 402, y1: 0, x2: 724, y2: 300 }
  return (
    <svg className="bqf-art" viewBox="0 0 856 540" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1C1D20" />
          <stop offset=".55" stopColor="#121316" />
          <stop offset="1" stopColor="#0B0C0E" />
        </linearGradient>
        <linearGradient id={`${id}-p`} x1="0" y1="0" x2="1" y2=".4">
          <stop offset="0" stopColor="#1B1C1F" />
          <stop offset="1" stopColor="#141518" />
        </linearGradient>
        <linearGradient id={`${id}-q`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#222327" />
          <stop offset="1" stopColor="#17181B" />
        </linearGradient>
        <linearGradient id={`${id}-g`} x1={bar.x1} y1={bar.y1} x2={bar.x2} y2={bar.y2} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#7E5A1C" />
          <stop offset=".22" stopColor="#D2A647" />
          <stop offset=".48" stopColor="#FFEDB0" />
          <stop offset=".7" stopColor="#D9AE4C" />
          <stop offset="1" stopColor="#8F6822" />
        </linearGradient>
        <filter id={`${id}-s`} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="-7" dy="3" stdDeviation="9" floodColor="#000" floodOpacity=".6" />
        </filter>
      </defs>
      <rect width="856" height="540" fill={`url(#${id}-bg)`} />
      {rise ? (
        <>
          <polygon points="380,0 856,0 856,540 330,540 668,262" fill={`url(#${id}-p)`} filter={`url(#${id}-s)`} />
          <polygon points="560,0 856,0 856,250" fill={`url(#${id}-q)`} filter={`url(#${id}-s)`} />
          <polygon points="604,540 856,540 856,258" fill="#131417" filter={`url(#${id}-s)`} />
        </>
      ) : (
        <>
          <polygon points="330,540 506,540 724,300 694,282" fill="#17181B" filter={`url(#${id}-s)`} />
          <polygon points="402,0 856,0 856,540 506,540 724,300" fill={`url(#${id}-p)`} filter={`url(#${id}-s)`} />
          <polygon points="600,0 856,0 856,540 668,540 820,246" fill={`url(#${id}-q)`} filter={`url(#${id}-s)`} />
          <polygon points="722,0 856,0 856,126" fill="#26272B" filter={`url(#${id}-s)`} />
          <polygon points="856,388 856,540 748,540" fill="#1E1F23" filter={`url(#${id}-s)`} />
        </>
      )}
      <line {...bar} stroke={`url(#${id}-g)`} strokeWidth="10" filter={`url(#${id}-s)`} />
    </svg>
  )
}

/** الرأس: الشعار والاسم، والإطار الذهبي «بطاقة امتيازات» */
function Top({ locale, id }: { locale: Locale; id: string }) {
  const c = carteText(locale)
  return (
    <div className="bqf-top">
      <span className="bqf-brand">
        <GoldMark id={`${id}-mark`} />
        {c.name}
      </span>
      <span className="bqf-pill">{c.face.kind}</span>
    </div>
  )
}

export function CardFront({
  locale,
  name,
  number,
  validUntil,
  qr,
  dim = false,
  id = 'bqf-gold',
}: {
  locale: Locale
  name: string
  number: string
  /** «10/12/2027» */
  validUntil: string
  /** رابط صفحة التحقّق */
  qr: string
  /** انتهات ولّا تلغات: البطاقة تضعف */
  dim?: boolean
  /** بادئة معرّفات التدرّجات (لازم تكون وحيدة في الصفحة) */
  id?: string
}) {
  const c = carteText(locale)
  return (
    <div className={`bqf${dim ? ' bqf-dim' : ''}`}>
      <div className="bqf-card" role="img" aria-label={`${c.name} — ${name} — ${number}`}>
        <CardArt id={id} />
        <Top locale={locale} id={id} />
        <p className="bqf-name">{name}</p>
        <div className="bqf-foot">
          <dl className="bqf-meta">
            <div>
              <dt>{c.face.number}</dt>
              <dd>{ltr(number)}</dd>
            </div>
            <div>
              <dt>{c.face.validUntil}</dt>
              <dd>{ltr(validUntil)}</dd>
            </div>
          </dl>
          <span className="bqf-qr">
            <QrCode value={qr} label={c.face.scan} />
          </span>
        </div>
      </div>
    </div>
  )
}

/**
 * «بطاقتي» قبل ما تكون عندو (Saif 11/12/2026): نفس الوجه باسمو، بلا رقم وبلا رمز (يتعطاو نهار الخلاص)، باش يشوف
 * بطاقتو كيفاش باش تكون. بلاصة الرمز: مربّع بحاشية ذهبية منقّطة والشعار في وسطو.
 */
export function CardPreview({ locale, name, note, id = 'bqf-gold-preview' }: { locale: Locale; name: string; note: string; id?: string }) {
  const c = carteText(locale)
  return (
    <div className="bqf bqf-preview">
      <div className="bqf-card" role="img" aria-label={`${c.name} — ${name}`}>
        <CardArt id={id} />
        <Top locale={locale} id={id} />
        <p className="bqf-name">{name}</p>
        <div className="bqf-foot">
          <dl className="bqf-meta">
            <div>
              <dt>{c.face.number}</dt>
              <dd>{ltr('LB-•••••')}</dd>
            </div>
            <div>
              <dt>{note}</dt>
            </div>
          </dl>
          <span className="bqf-qr bqf-qr-ph" aria-hidden="true">
            <GoldMark id={`${id}-qr`} />
          </span>
        </div>
      </div>
    </div>
  )
}

/**
 * الكارطة في الصفحات العمومية (صفحة البطاقة وقسم الصفحة الأولى): نفس الرسمة، والشعار «دارك تستاهل أكثر…» في بلاصة
 * الاسم، الرقم مخبّي و«صالحة 12 شهر»، والرمز بلاصتو بالشعار.
 */
export function CardPromo({ locale, valid, id = 'bqf-promo', className = '' }: { locale: Locale; valid: string; id?: string; className?: string }) {
  const c = carteText(locale)
  return (
    <div className={`bqf bqf-promo${className ? ` ${className}` : ''}`}>
      <div className="bqf-card" role="img" aria-label={`${c.name} — ${c.slogan1} ${c.slogan2}`}>
        <CardArt id={id} />
        <Top locale={locale} id={id} />
        <p className="bqf-slogan">
          {c.slogan1} {c.slogan2}
        </p>
        <div className="bqf-foot">
          <dl className="bqf-meta">
            <div>
              <dt>{c.face.number}</dt>
              <dd>{ltr('LB-•••••')}</dd>
            </div>
            <div>
              <dt>{valid}</dt>
            </div>
          </dl>
          <span className="bqf-qr bqf-qr-ph" aria-hidden="true">
            <GoldMark id={`${id}-qr`} />
          </span>
        </div>
      </div>
    </div>
  )
}

/**
 * ظهر الكارطة في قسم الصفحة الأولى (Saif 16/12/2026: «ظهر كود كير»): رمز QR حقيقي يحلّ صفحة البطاقة، «امسح الرمز
 * بتليفونك» وجملة الظهر، والموقع والهاتف تحت. البطاقة تتقلب وحدها وتوريه (components/ds/home/HomeCarte.tsx).
 */
export function CardPromoBack({ locale, qr, scan, id = 'bqf-promo-back' }: { locale: Locale; qr: string; scan: string; id?: string }) {
  const c = carteText(locale)
  return (
    <div className="bqf bqf-promo">
      <div className="bqf-card bqf-back" role="img" aria-label={`${c.name} — ${scan}`}>
        <CardArt id={id} rise />
        <Top locale={locale} id={id} />
        <div className="bqf-scan">
          <span className="bqf-qr">
            <QrCode value={qr} label={scan} />
          </span>
          <span className="bqf-scan-txt">
            <b>{scan}</b>
            <small>{c.face.back}</small>
          </span>
        </div>
        <div className="bqf-foot bqf-back-foot">
          <span>
            <small>{c.face.partners}</small>
            <b>{ltr('allabina.site/carte-labina')}</b>
          </span>
          <span>
            <small>{c.face.phone}</small>
            <b>{ltr(companyPhoneLabel())}</b>
          </span>
        </div>
      </div>
    </div>
  )
}

export function CardBack({ locale, id = 'bqf-gold-back' }: { locale: Locale; id?: string }) {
  const c = carteText(locale)
  return (
    <div className="bqf">
      <div className="bqf-card bqf-back" role="img" aria-label={`${c.name} — ${c.slogan1} ${c.slogan2}`}>
        <CardArt id={id} rise />
        <Top locale={locale} id={id} />
        <p className="bqf-slogan">
          {c.slogan1} {c.slogan2}
        </p>
        <p className="bqf-use">{c.face.back}</p>
        <div className="bqf-foot bqf-back-foot">
          <span>
            <small>{c.face.partners}</small>
            <b>{ltr('allabina.site/carte-labina')}</b>
          </span>
          <span>
            <small>{c.face.phone}</small>
            <b>{ltr(companyPhoneLabel())}</b>
          </span>
        </div>
      </div>
    </div>
  )
}
