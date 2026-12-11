import { LogoMark } from '@/components/ds/b6/parts'
import { companyPhoneLabel } from '@/lib/company'
import { ltr } from '@/lib/format'
import type { Locale } from '@/lib/i18n'
import { carteText } from '@/lib/i18n/carte'
import { qrMatrix, qrPath } from '@/lib/qr'
import '@/styles/carte-face.css'

/**
 * «بطاقة اللّبنة» مرسومة (القطعة الثانية، 11/12/2026): نفس الرسمة في «بطاقتي» عند الحريف، في الإدارة، وفي ورقة الطباعة
 * بقياس البطاقة البنكية (85,6 × 54 مم). كلّ القياسات بالنسبة لعرض البطاقة (cqw)، فتكبر وتصغر وتتطبع بنفس الشكل.
 * الوجه: الاسم، الرقم، «صالحة حتّى»، ورمز QR (صفحة التحقّق). الظهر: الشعار، كيفاش تستعملها، الشركاء، الهاتف.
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
  /** معرّف التدرّج الذهبي (لازم يكون وحيد في الصفحة) */
  id?: string
}) {
  const c = carteText(locale)
  return (
    <div className={`bqf${dim ? ' bqf-dim' : ''}`}>
      <div className="bqf-card" role="img" aria-label={`${c.name} — ${name} — ${number}`}>
        <div className="bqf-top">
          <span className="bqf-brand">
            <LogoMark id={id} />
            {c.name}
          </span>
          <span className="bqf-chip" aria-hidden="true"></span>
        </div>
        <p className="bqf-name">{name}</p>
        <div className="bqf-foot">
          <dl className="bqf-meta">
            <div>
              <dt>{c.face.number}</dt>
              <dd>{ltr(number)}</dd>
            </div>
            <div>
              <dt>{c.face.validUntil}</dt>
              <dd>{validUntil}</dd>
            </div>
          </dl>
          <QrCode value={qr} label={c.face.scan} className="bqf-qr" />
        </div>
      </div>
    </div>
  )
}

/**
 * «بطاقتي» قبل ما تكون عندو (Saif 11/12/2026): نفس الوجه باسمو، بلا رقم وبلا رمز (يتعطاو نهار الخلاص)، باش يشوف
 * بطاقتو كيفاش باش تكون. بلاصة الرمز: مربّع منقّط بالشعار.
 */
export function CardPreview({ locale, name, note, id = 'bqf-gold-preview' }: { locale: Locale; name: string; note: string; id?: string }) {
  const c = carteText(locale)
  return (
    <div className="bqf bqf-preview">
      <div className="bqf-card" role="img" aria-label={`${c.name} — ${name}`}>
        <div className="bqf-top">
          <span className="bqf-brand">
            <LogoMark id={id} />
            {c.name}
          </span>
          <span className="bqf-chip" aria-hidden="true"></span>
        </div>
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
            <LogoMark id={`${id}-qr`} />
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
        <span className="bqf-brand">
          <LogoMark id={id} />
          {c.name}
        </span>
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
