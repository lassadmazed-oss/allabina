import { BRAND_AR, Ic3d, pick } from '@/components/ds/parts'
import type { Locale } from '@/lib/i18n'
import { iconHref } from '@/components/ds/sprite-url'

/**
 * الرسمة اللي على جنب الفورمولار (connexion.html وinscription.html كيما هوما، 07/12/2026). زينة برك (aria-hidden):
 * الحركة كلّها في AuthRuntime — الحضيرة تشعل والحلقة تتعبّى مع الكتيبة، والبطاقة تتطبع والحيط يتبنى حجرة بحجرة.
 */

/** الدخول: حضيرة صغيرة على أرضها، الحلقة، المفتاح الذهبي، والكروت الثلاثة */
export function SiteArt({ locale }: { locale: Locale }) {
  const L = pick(locale)
  const chips: [string, string, string, string][] = [
    ['a', 'calculator', L('تقديراتك', 'Vos estimations'), L('محفوظة', 'gardées')],
    ['b', 'roadmap', L('مراحل دارك', 'Les étapes'), L('بالترتيب', 'dans l’ordre')],
    ['c', 'hardhat', L('أخبار الحضيرة', 'Le chantier'), L('تصاور جدد', 'nouvelles photos')],
  ]
  const depth = { a: '1.2', b: '.8', c: '1.4' } as Record<string, string>
  return (
    <aside className="ax-art st" data-art="site" aria-hidden="true">
      <span className="st-sky"></span>
      <div className="st-copy">
        <p className="ax-pill">
          <i></i>
          {L(`حسابك في ${BRAND_AR}`, 'Votre compte AL LABINA')}
        </p>
        <h2>
          {L('حضيرتك تشعل', 'Votre chantier s’allume')}
          <br />
          <em>{L('كي تدخل.', 'quand vous entrez.')}</em>
        </h2>
      </div>
      <div className="st-plot" data-depth=".35">
        <svg className="st-ring" viewBox="0 0 120 120">
          <circle className="st-track" cx="60" cy="60" r="56" pathLength={100} />
          <circle className="st-fill" cx="60" cy="60" r="56" pathLength={100} />
        </svg>
        <span className="st-disc"></span>
        {/* eslint-disable-next-line @next/next/no-img-element -- رسمة التصميم بنسخها */}
        <img
          className="st-site"
          src="/ds/icons/ai/site-mini.webp"
          alt=""
          width={484}
          height={444}
          decoding="async"
          loading="eager"
          srcSet="/ds/icons/ai/site-mini-64.webp 64w, /ds/icons/ai/site-mini-128.webp 128w, /ds/icons/ai/site-mini-192.webp 192w, /ds/icons/ai/site-mini.webp 484w"
          sizes="237px"
        />
      </div>
      <span className="st-key" data-depth=".9">
        {/* eslint-disable-next-line @next/next/no-img-element -- رسمة التصميم بنسخها */}
        <img
          src="/ds/icons/ai/key-gold.webp"
          alt=""
          width={256}
          height={256}
          decoding="async"
          loading="eager"
          srcSet="/ds/icons/ai/key-gold-64.webp 64w, /ds/icons/ai/key-gold-128.webp 128w, /ds/icons/ai/key-gold-192.webp 192w, /ds/icons/ai/key-gold.webp 256w"
          sizes="105px"
        />
      </span>
      {chips.map(([k, icon, b, small]) => (
        <span key={k} className={`st-chip st-chip--${k}`} data-depth={depth[k]}>
          <span className="ax-tile">
            <Ic3d name={icon} size={33} eager />
          </span>
          <span>
            <b>{b}</b>
            <small>{small}</small>
          </span>
        </span>
      ))}
      <p className="st-state">
        <span className="st-dot"></span>
        <span data-site-t>{L('اكتب نمرتك، وحضيرتك تشعل', 'Votre numéro, et le chantier s’allume')}</span>
      </p>
    </aside>
  )
}

/** حجرة من الحيط (صور 240×174) */
function Brick({ color }: { color: 'grey' | 'yellow' | 'dark' }) {
  const base = `/ds/icons/ai/brick-${color}`
  return (
    // eslint-disable-next-line @next/next/no-img-element -- حجرات التصميم بنسخها
    <img
      className="bd-b"
      src={`${base}.webp`}
      alt=""
      width={240}
      height={174}
      decoding="async"
      loading="eager"
      srcSet={`${base}-64.webp 64w, ${base}-128.webp 128w, ${base}-192.webp 192w, ${base}.webp 240w`}
      sizes="99px"
    />
  )
}

/**
 * الحيط: صفّين، اللي فوق مزحزح نصّ حجرة — حجرة لكلّ خانة تكمّلت. `set`: الحجرات اللي في بلاصتها من الأوّل.
 * `confirm`: التسجيل بكلمة السرّ (ما فيهش موافقة على الشروط): الحجرة السادسة هي «التأكيد» (كلمة السرّ مرّتين).
 */
export function BrickWall({ locale, mini = false, set = false, confirm = false }: { locale: Locale; mini?: boolean; set?: boolean; confirm?: boolean }) {
  const L = pick(locale)
  const up: [string, 'grey' | 'yellow' | 'dark', string][] = [
    ['wilaya', 'grey', L('الولاية', 'Gouvernorat')],
    ['pass', 'yellow', L('السرّ', 'Secret')],
    ['terms', 'dark', confirm ? L('التأكيد', 'Confirmation') : L('الشروط', 'Conditions')],
  ]
  const down: [string, 'grey' | 'yellow' | 'dark', string][] = [
    ['first', 'yellow', L('الاسم', 'Prénom')],
    ['last', 'dark', L('اللقب', 'Nom')],
    ['phone', 'grey', L('النمرة', 'Numéro')],
  ]
  const row = (list: typeof up) =>
    list.map(([k, color, label]) => (
      <i key={k} data-brick={k} className={set ? 'is-set' : undefined}>
        <Brick color={color} />
        <span>{label}</span>
      </i>
    ))
  return (
    <div className={`bd-wall${mini ? ' bd-wall--mini' : ''}`} data-wall>
      <div className="bd-course bd-course--up">{row(up)}</div>
      <div className="bd-course">{row(down)}</div>
    </div>
  )
}

/** التليفون: بطاقة صغيرة بالحيط فوق الفورمولار (ax-mini) */
export function MiniCard({ locale, done = 0, confirm = false }: { locale: Locale; done?: number; confirm?: boolean }) {
  return (
    <div className={`ax-mini${done === 6 ? ' is-full' : ''}`} aria-hidden="true">
      <span className="ax-mini-av">
        <Ic3d name="avatar" size={31} eager />
        <b data-b-ini></b>
      </span>
      <BrickWall locale={locale} mini set={done === 6} confirm={confirm} />
      <p className="ax-mini-t" dir="ltr">
        <b data-b-n>{done}</b>/6
      </p>
    </div>
  )
}

/**
 * التسجيل: بطاقة الحريف اللي تتطبع وانت تكتب، بحيطها وطابع الـSMS. `state`: «wait» (الكود جاي) ولّا «on» (تفعّل).
 * `name`/`wil`/`tel`: ما يتكتب في البطاقة من الأوّل (في شاشة الكود: الرقم مخبّي، بلا اسم).
 */
export function BadgeArt({ locale, state, name, wil, tel, done = 0, confirm = false }: { locale: Locale; state?: 'wait' | 'on'; name?: string; wil?: string; tel?: string; done?: number; confirm?: boolean }) {
  const L = pick(locale)
  const cls = ['ax-art', 'bd', state === 'wait' ? 'is-wait' : '', state === 'on' ? 'is-on' : '', done === 6 ? 'is-full' : ''].filter(Boolean).join(' ')
  return (
    <aside className={cls} data-art="badge" aria-hidden="true" style={state === 'on' ? ({ '--sp': 1 } as React.CSSProperties) : undefined}>
      <div className="bd-copy">
        <p className="ax-pill">
          <i></i>
          {L('حساب جديد', 'Nouveau compte')}
        </p>
        <h2>
          {L('بطاقتك تتطبع', 'Votre carte s’imprime')}
          <br />
          <em>{L('وانت تكتب.', 'pendant que vous tapez.')}</em>
        </h2>
      </div>
      <div className="bd-rig">
        <span className="bd-strap"></span>
        <div className="bd-card" data-tilt>
          <span className="bd-clip"></span>
          <div className="bd-head">
            <svg className="bd-logo">
              <use href={iconHref('logo')} />
            </svg>
            <b>{BRAND_AR}</b>
            <span>{L('بطاقة حريف', 'Carte client')}</span>
          </div>
          <div className="bd-who">
            <span className="bd-av">
              <Ic3d name="avatar" size={56} eager />
              <b data-b-ini></b>
            </span>
            <span className="bd-id">
              <b data-b-name className={name ? undefined : 'is-ph'}>
                {name || L('اسمك ولقبك', 'Prénom et nom')}
              </b>
              <small>
                <span className="bd-pin">
                  <Ic3d name="pin" size={18} eager />
                </span>
                <span data-b-wil className={wil ? undefined : 'is-ph'}>
                  {wil || L('الولاية', 'Gouvernorat')}
                </span>
              </small>
            </span>
          </div>
          <dl className="bd-rows">
            <div>
              <dt>{L('التليفون', 'Téléphone')}</dt>
              <dd dir="ltr" data-b-tel>
                {tel || '+216 •• ••• •••'}
              </dd>
            </div>
            <div>
              <dt>{L('حريف من', 'Client depuis')}</dt>
              <dd data-b-since>—</dd>
            </div>
          </dl>
          <BrickWall locale={locale} set={done === 6} confirm={confirm} />
          <p className="bd-count">
            <span dir="ltr">
              <b data-b-n>{done}</b>/6
            </span>
            <span data-b-msg>{done === 6 ? L('الحيط كامل!', 'Le mur est complet !') : L('حجرات في الحيط', 'briques dans le mur')}</span>
          </p>
          <div className="bd-stamp">
            <svg viewBox="0 0 120 120">
              <circle className="bd-st-track" cx="60" cy="60" r="52" pathLength={100} />
              <circle className="bd-st-fill" cx="60" cy="60" r="52" pathLength={100} />
            </svg>
            <span className="bd-st-t">
              <b data-st-b>{state === 'on' ? L('مفعّل', 'Activé') : '0/6'}</b>
              <small data-st-s>{state === 'on' ? L('بالـ SMS', 'par SMS') : L('الكود', 'Le code')}</small>
            </span>
          </div>
          <span className="bd-sheen"></span>
          <span className="bd-trowel">
            {/* eslint-disable-next-line @next/next/no-img-element -- رسمة التصميم بنسخها */}
            <img
              src="/ds/icons/ai/trowel.webp"
              alt=""
              width={256}
              height={256}
              decoding="async"
              loading="eager"
              srcSet="/ds/icons/ai/trowel-64.webp 64w, /ds/icons/ai/trowel-128.webp 128w, /ds/icons/ai/trowel-192.webp 192w, /ds/icons/ai/trowel.webp 256w"
              sizes="90px"
            />
          </span>
        </div>
        <p className="bd-note">{L('كلّ خانة تكمّلها، حجرة تتحطّ في الحيط.', 'Chaque champ rempli pose une brique dans le mur.')}</p>
      </div>
      <span className="bd-float bd-float--a" data-depth="1.2">
        <Ic3d name="hardhat" size={50} eager />
      </span>
      <span className="bd-float bd-float--b" data-depth=".8">
        <Ic3d name="blueprint" size={50} eager />
      </span>
    </aside>
  )
}
