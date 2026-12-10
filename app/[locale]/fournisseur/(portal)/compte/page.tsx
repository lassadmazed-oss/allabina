import Link from 'next/link'
import Turnstile from '@/components/Turnstile'
import { iconHref } from '@/components/ds/sprite-url'
import { Ai, type AiName } from '@/components/espaces/Ai'
import SettingsRuntime from '@/components/espaces/client/SettingsRuntime'
import {
  cancelMyPhoneChangeAction,
  confirmMyPhoneChangeAction,
  requestMyPhoneChangeAction,
  resendMyPhoneChangeAction,
  saveMyAccountNameAction,
  setMyAccountPasswordAction,
} from '@/lib/actions/my-account'
import { requireSupplier } from '@/lib/auth'
import { PASSWORD_LIMITS, readPhoneChange } from '@/lib/citizen-account'
import { companyPhoneHref, companyPhoneLabel } from '@/lib/company'
import { getDict, toLocale } from '@/lib/i18n'
import { settingsText, type SettingsText } from '@/lib/i18n/v4/settings'
import { accountLogin } from '@/lib/my-account'
import { codeFlow, devCodeFor, getPendingCode } from '@/lib/phone-codes'
import { CODE_DIGITS, maskPhone } from '@/lib/sms'
import { sb } from '@/lib/supabase'
import '@/styles/v4/client-settings.css'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  return { title: settingsText(toLocale((await params).locale)).title }
}

const PARTS = ['details', 'password', 'phone'] as const
type Part = (typeof PARTS)[number]
const isPart = (v: unknown): v is Part => typeof v === 'string' && (PARTS as readonly string[]).includes(v)

/**
 * «حسابي» للشركة والمعماري (fournisseur) — صاحب المشروع 10/12/2026: «في حساب المعماري ولّا أيّ حساب آخر، نحبّهم يبدّلو
 * كلمة السرّ، الإيميل، النمرة، والمعطيات، كيما الحريف، نظيف». نفس شكل إعدادات الحريف (.cst): معطياتي · كلمة السرّ ·
 * بيانات الشركة. الأفعال من lib/actions/my-account.ts، والحساب من الجلسة ديما (requireSupplier).
 *
 * هالشريحة: الاسم، كلمة السرّ، والنمرة (بكود SMS، نفس مسار الحريف). إيميل الدخول يبان للعرض برك — تبديلو شريحة جاية
 * (يحتاج purpose جديد في account_codes = ميقراسيون + قالب إيميل).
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

  const [{ data: me }, login, kept, flow] = await Promise.all([
    sb().from('users').select('full_name').eq('id', session.userId).maybeSingle(),
    accountLogin(session.userId),
    readPhoneChange(session.userId),
    codeFlow(),
  ])
  const fullName = (me?.full_name as string | null | undefined) ?? session.fullName ?? ''
  // نفس حساب الحريف: الكود اللي مازال حيّ لهالطلب، ومنّو «نستنّى الكود» (ولّا وفى وقتو، ولّا جهاز تطوير)
  const pending = kept ? await getPendingCode(kept.codeId) : null
  const waiting = kept && pending && !pending.used_at && pending.phone === kept.phone ? { phone: kept.phone, expired: new Date(pending.expires_at).getTime() < Date.now(), dev: await devCodeFor(pending) } : null
  const open: Part | null = isPart(sp.in) ? sp.in : waiting ? 'phone' : null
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
              {/* إيميل الدخول للعرض برك (تبديلو «كلّمنا»، شريحة جاية). حساب بالتليفون: نمرتو تتبدّل من قسم «نمرة التليفون» تحت */}
              {!login.byPhone && (
                <div className="cst-f">
                  <label className="cst-l" htmlFor="st-login">
                    {L('إيميل الدخول', 'E-mail de connexion')}
                  </label>
                  <input className="cst-in" id="st-login" dir="ltr" value={login.realEmail ?? ''} readOnly disabled />
                  <p className="cst-hint">
                    {L('باش تبدّل إيميل الدخول،', 'Pour changer l’e-mail de connexion,')}{' '}
                    <a className="cst-link" href={companyPhoneHref()}>
                      {L('كلّمنا', 'contactez-nous')} <b dir="ltr" className="num">{companyPhoneLabel()}</b>
                    </a>
                  </p>
                </div>
              )}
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

          {/* ── نمرة التليفون (كود SMS، نفس مسار الحريف) ── */}
          <Row id="phone" icon="phone" title={x.phone.title} summary={login.phone ?? ''} open={open === 'phone'}>
            <Note part="phone" />
            {waiting ? (
              <div className="cst-code" id="phone-code">
                <p className="cst-say">
                  {x.phone.sentTo}{' '}
                  <b dir="ltr" className="num">
                    {maskPhone(waiting.phone)}
                  </b>
                </p>
                {waiting.expired && <p className="cst-note is-bad">{x.phone.expired}</p>}
                {waiting.dev && (
                  <p className="cst-note is-dev" id="code-dev">
                    {x.phone.dev}{' '}
                    <b dir="ltr" className="num">
                      {waiting.dev}
                    </b>
                  </p>
                )}
                <form action={confirmMyPhoneChangeAction} className="cst-form" id="code-form">
                  <input type="hidden" name="locale" value={locale} />
                  <div className="cst-f">
                    <label className="cst-l" htmlFor="st-code">
                      {x.phone.code}
                    </label>
                    <input
                      className="cst-in cst-otp num"
                      id="st-code"
                      name="code"
                      type="text"
                      dir="ltr"
                      inputMode="numeric"
                      minLength={CODE_DIGITS}
                      autoComplete="one-time-code"
                      required
                      data-code={CODE_DIGITS}
                      placeholder={'•'.repeat(CODE_DIGITS)}
                    />
                  </div>
                  <div className="cst-acts">
                    <button type="submit" className="es-btn es-btn-ink" id="code-confirm">
                      {x.phone.confirm}
                    </button>
                    <button type="submit" form="code-cancel" className="es-btn es-btn-ghost" id="code-cancel-btn">
                      {x.phone.cancel}
                    </button>
                  </div>
                </form>
                <form action={resendMyPhoneChangeAction} className="cst-resend" id="code-resend">
                  <input type="hidden" name="locale" value={locale} />
                  <span>{x.phone.notReceived}</span>{' '}
                  <button type="submit" className="cst-link" id="code-resend-btn">
                    {x.phone.resend}
                  </button>
                  <Turnstile />
                </form>
                <form action={cancelMyPhoneChangeAction} id="code-cancel">
                  <input type="hidden" name="locale" value={locale} />
                </form>
              </div>
            ) : flow ? (
              <form action={requestMyPhoneChangeAction} className="cst-form" id="phone-form">
                <input type="hidden" name="locale" value={locale} />
                <div className="cst-pair">
                  <div className="cst-f">
                    <label className="cst-l" htmlFor="st-phone">
                      {x.phone.fresh}
                    </label>
                    <input className="cst-in num" id="st-phone" name="phone" type="tel" dir="ltr" inputMode="numeric" required autoComplete="tel-national" placeholder="20 123 456" maxLength={20} aria-describedby="st-phone-hint" />
                  </div>
                  <Pass id="phone-current" name="current" label={x.phone.current} show={x.password.show} auto="current-password" />
                </div>
                <p className="cst-hint" id="st-phone-hint">
                  {x.phone.lede}
                </p>
                <Turnstile />
                <div className="cst-acts">
                  <button type="submit" className="es-btn es-btn-ink" id="phone-send">
                    {x.phone.send}
                  </button>
                </div>
              </form>
            ) : (
              <div className="cst-stop" id="phone-off">
                <p className="cst-say">{x.phone.noCode}</p>
                <a className="es-btn es-btn-ghost" href={companyPhoneHref()} id="phone-call">
                  {x.phone.call} <b dir="ltr" className="num">{companyPhoneLabel()}</b>
                </a>
              </div>
            )}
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
