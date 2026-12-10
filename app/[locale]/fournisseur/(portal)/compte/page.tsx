import Link from 'next/link'
import { iconHref } from '@/components/ds/sprite-url'
import { Ai, type AiName } from '@/components/espaces/Ai'
import SettingsRuntime from '@/components/espaces/client/SettingsRuntime'
import { saveMyAccountNameAction, setMyAccountPasswordAction } from '@/lib/actions/my-account'
import { requireSupplier } from '@/lib/auth'
import { PASSWORD_LIMITS } from '@/lib/citizen-account'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { getDict, toLocale } from '@/lib/i18n'
import { settingsText, type SettingsText } from '@/lib/i18n/v4/settings'
import { accountLogin } from '@/lib/my-account'
import { sb } from '@/lib/supabase'
import '@/styles/v4/client-settings.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: settingsText(toLocale((await params).locale)).title }
}

const PARTS = ['details', 'password'] as const
type Part = (typeof PARTS)[number]
const isPart = (v: unknown): v is Part => typeof v === 'string' && (PARTS as readonly string[]).includes(v)

/**
 * «حسابي» للشركة والمعماري (fournisseur) — صاحب المشروع 10/12/2026: «في حساب المعماري ولّا أيّ حساب آخر، نحبّهم يبدّلو
 * كلمة السرّ، الإيميل، النمرة، والمعطيات، كيما الحريف، نظيف». نفس شكل إعدادات الحريف (.cst): معطياتي · كلمة السرّ ·
 * بيانات الشركة. الأفعال من lib/actions/my-account.ts، والحساب من الجلسة ديما (requireSupplier).
 *
 * هالشريحة: الاسم وكلمة السرّ. مفتاح الدخول (إيميل ولّا نمرة) يبان للعرض مع «كلّمنا» لتبديلو؛ تبديل الإيميل بنفسو يحتاج
 * purpose جديد في account_codes (ميقراسيون)، والنمرة تمسّ مسار الكود المشترك — زوزهم شريحة جاية.
 */
export default async function CompanyAccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ in?: string; ok?: string; err?: string }>
}) {
  const locale = toLocale((await params).locale)
  const sp = await searchParams
  const t = getDict(locale)
  const x = settingsText(locale)
  const session = await requireSupplier(locale)
  const L = (ar: string, fr: string) => (locale === 'fr' ? fr : ar)

  const [{ data: me }, login] = await Promise.all([
    sb().from('users').select('full_name').eq('id', session.userId).maybeSingle(),
    accountLogin(session.userId),
  ])
  const fullName = (me?.full_name as string | null | undefined) ?? session.fullName ?? ''
  const open: Part | null = isPart(sp.in) ? sp.in : null
  const flash = flashOf(x, t, sp)
  const base = `/${locale}/fournisseur`

  const Note = ({ part }: { part: Part }) =>
    flash && open === part ? (
      <p className={`cst-note ${flash.ok ? 'is-ok' : 'is-bad'}`} role={flash.ok ? 'status' : 'alert'} id={`${part}-note`}>
        {flash.text}
      </p>
    ) : null

  return (
    <div className="cst" id="cst">
      <header className="cst-head">
        <h1>{x.title}</h1>
      </header>

      <div className="cst-grid">
        <div className="cst-list">
          {/* ── معطياتي ── */}
          <Row id="details" icon="avatar" title={x.details.title} summary={fullName} open={open === 'details'}>
            <Note part="details" />
            <form action={saveMyAccountNameAction} className="cst-form" id="details-form">
              <input type="hidden" name="locale" value={locale} />
              <div className="cst-f">
                <label className="cst-l" htmlFor="st-name">
                  {x.details.name}
                </label>
                <input className="cst-in" id="st-name" name="full_name" required minLength={2} maxLength={120} autoComplete="name" defaultValue={fullName} />
              </div>
              {/* مفتاح الدخول: للعرض في هالشريحة — تبديلو «كلّمنا» */}
              <div className="cst-f">
                <label className="cst-l" htmlFor="st-login">
                  {login.byPhone ? L('نمرة الدخول', 'Téléphone de connexion') : L('إيميل الدخول', 'E-mail de connexion')}
                </label>
                <input className="cst-in num" id="st-login" dir="ltr" value={login.byPhone ? (login.phone ?? '') : (login.realEmail ?? '')} readOnly disabled />
                <p className="cst-hint">
                  {L('باش تبدّل مفتاح الدخول،', 'Pour changer l’identifiant de connexion,')}{' '}
                  <a className="cst-link" href={companyPhoneHref()}>
                    {L('كلّمنا', 'contactez-nous')} <b dir="ltr" className="num">{companyPhoneLabel()}</b>
                  </a>
                </p>
              </div>
              <div className="cst-acts">
                <button type="submit" className="es-btn es-btn-ink" id="details-save">
                  {x.details.save}
                </button>
              </div>
            </form>
          </Row>

          {/* ── كلمة السرّ ── */}
          <Row id="password" icon="key" title={x.password.title} summary={x.password.summary} open={open === 'password'}>
            <Note part="password" />
            <form action={setMyAccountPasswordAction} className="cst-form" id="password-form">
              <input type="hidden" name="locale" value={locale} />
              <Pass id="pw-current" name="current" label={x.password.current} show={x.password.show} auto="current-password" />
              <div className="cst-pair">
                <Pass id="pw-new" name="password" label={x.password.fresh} show={x.password.show} auto="new-password" x={x} strength />
                <Pass id="pw-again" name="password2" label={x.password.again} show={x.password.show} auto="new-password" same="pw-new" min />
              </div>
              <div className="cst-acts">
                <button type="submit" className="es-btn es-btn-ink" id="password-save">
                  {x.password.save}
                </button>
              </div>
            </form>
          </Row>
        </div>

        {/* ── بيانات الشركة: روابط للصفحات الموجودة ── */}
        <div className="cst-list cst-list--far">
          <Row id="company" icon="shop" title={L('بيانات الشركة', 'Données de l’entreprise')} summary={L('العنوان، الرقم الجبائي، وصفحتك للعموم', 'Adresse, matricule fiscal et votre page publique')} open={false}>
            <div className="cst-acts cst-acts--wrap">
              <Link className="es-btn es-btn-ghost" href={`${base}/entreprise`} id="company-info">
                {L('معلومات الشركة', 'Informations de l’entreprise')}
              </Link>
              <Link className="es-btn es-btn-ghost" href={`${base}/vitrine`} id="company-page">
                {L('صفحتي للعموم', 'Ma page publique')}
              </Link>
            </div>
          </Row>
        </div>
      </div>

      <SettingsRuntime mismatch={x.flash.password_mismatch} />
    </div>
  )
}

/** the words a form came back with, from this page's own texts first (then the shared ones) */
function flashOf(x: SettingsText, t: ReturnType<typeof getDict>, sp: { ok?: string; err?: string }): { ok: boolean; text: string } | null {
  const own = x.flash as Record<string, string>
  if (sp.err) return { ok: false, text: own[sp.err] ?? (t.err as Record<string, string>)[sp.err] ?? own.generic }
  if (sp.ok) {
    const text = own[sp.ok] ?? (t.msg as Record<string, string>)[sp.ok]
    return text ? { ok: true, text } : null
  }
  return null
}

/** One line of the list: what it holds, and its form under it (one open at a time) */
function Row({
  id,
  icon,
  title,
  summary,
  open,
  children,
}: {
  id: string
  icon: AiName
  title: string
  summary: string
  open: boolean
  children: React.ReactNode
}) {
  return (
    <details className="cst-row" id={id} open={open}>
      <summary className="cst-sum">
        <Ai name={icon} size={40} className="cst-ic" />
        <span className="cst-sum-txt">
          <b>{title}</b>
          {summary && <small>{summary}</small>}
        </span>
        <svg className="cst-chev" aria-hidden="true">
          <use href={iconHref('chev')} />
        </svg>
      </summary>
      <div className="cst-body">{children}</div>
    </details>
  )
}

/** A password box with its eye; `strength`: the sign-up's meter and rules; `same`: must match that box */
function Pass({
  id,
  name,
  label,
  show,
  auto,
  x,
  strength = false,
  same,
  min = false,
}: {
  id: string
  name: string
  label: string
  show: string
  auto: 'current-password' | 'new-password'
  x?: SettingsText
  strength?: boolean
  same?: string
  min?: boolean
}) {
  return (
    <div className="cst-f">
      <label className="cst-l" htmlFor={id}>
        {label}
      </label>
      <div className="cst-pass">
        <input
          className="cst-in"
          id={id}
          name={name}
          type="password"
          dir="ltr"
          required
          minLength={strength || min ? PASSWORD_LIMITS.min : undefined}
          maxLength={strength || min ? PASSWORD_LIMITS.max : 200}
          autoComplete={auto}
          data-strength={strength || undefined}
          data-same={same}
        />
        <button className="cst-eye" type="button" data-eye aria-pressed="false" aria-label={show}>
          <svg className="cst-gl cst-eye-a" aria-hidden="true">
            <use href={iconHref('eye')} />
          </svg>
          <svg className="cst-gl cst-eye-b" aria-hidden="true">
            <use href={iconHref('eye-off')} />
          </svg>
        </button>
      </div>
      {strength && x && (
        <div className="cst-meter">
          <span className="cst-bars" data-s="0" aria-hidden="true">
            <i></i>
            <i></i>
            <i></i>
            <i></i>
          </span>
          <ul className="cst-rules" aria-label={x.password.rules}>
            {(['len', 'num', 'abc'] as const).map((rule) => (
              <li key={rule} data-rule={rule}>
                <svg className="cst-gl" aria-hidden="true">
                  <use href={iconHref('check')} />
                </svg>
                {x.password[rule]}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
