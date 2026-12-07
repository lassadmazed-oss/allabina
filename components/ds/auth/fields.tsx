import { iconHref } from '@/components/ds/sprite-url'
/**
 * خانات connexion.html وinscription.html (07/12/2026) بنفس الـmarkup، مشتركة بين الفورمولارات (الخادم والمتصفّح).
 * ما تستورد شيء من components/ds/parts (فيه شريحة الأيقونات الكلّ): الأيقونات الملوّنة (Ic3d) تجي من الصفحة.
 */

type Fr = { fr: boolean }
const say = (fr: boolean) => (ar: string, f: string) => (fr ? f : ar)

/** العلامة الخضراء كي تكون الخانة صحيحة */
export function AxOk() {
  return (
    <span className="ax-ok" aria-hidden="true">
      <svg className="i" aria-hidden="true">
        <use href={iconHref('check')} />
      </svg>
    </span>
  )
}

/** كلام الغلطة تحت الخانة (السكريبت يعمّرو) */
export function AxErr({ id }: { id: string }) {
  return (
    <p className="ax-err" id={id}>
      <span></span>
    </p>
  )
}

export function AxCheck() {
  return (
    <svg className="i" aria-hidden="true">
      <use href={iconHref('check')} />
    </svg>
  )
}

/** النمرة بـ+216 («20 123 456») */
export function TelField({
  id,
  name = 'phone',
  label,
  defaultValue,
  readOnly = false,
  autoFocus = false,
  autoComplete = 'tel-national',
  hint,
  idField = false,
  by,
  off = false,
}: {
  id: string
  name?: string
  label: string
  defaultValue?: string
  readOnly?: boolean
  autoFocus?: boolean
  autoComplete?: string
  hint?: string
  /** المعرّف متاع رمز الاسترجاع (السكريبت يثبّت فيه) */
  idField?: boolean
  /** تحت «بالتليفون / بالإيميل» (IdSeg) */
  by?: 'phone' | 'mail'
  /** مخبّية ومسكّرة من الأوّل (الخيار الآخر هو المختار) */
  off?: boolean
}) {
  return (
    <div className="ax-f" data-by={by} hidden={off || undefined}>
      <label className="ax-l" htmlFor={id}>
        {label}
      </label>
      <div className={`ax-box${readOnly ? ' is-locked' : ''}`} dir="ltr">
        <span className="ax-cc">
          <svg aria-hidden="true">
            <use href={iconHref('tn')} />
          </svg>
          +216
        </span>
        <input
          className="ax-in ax-tel"
          id={id}
          name={name}
          type="tel"
          inputMode="numeric"
          dir="ltr"
          required
          disabled={off || undefined}
          readOnly={readOnly}
          autoComplete={autoComplete}
          placeholder="20 123 456"
          defaultValue={defaultValue}
          data-tel={readOnly ? undefined : true}
          data-id={idField || undefined}
          data-autofocus={autoFocus || undefined}
          aria-describedby={`${id}-err${hint ? ` ${id}-hint` : ''}`}
        />
        <AxOk />
      </div>
      {hint && (
        <p className="ax-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <AxErr id={`${id}-err`} />
    </div>
  )
}

/** الإيميل */
export function MailField({
  id,
  name = 'email',
  label,
  icon,
  defaultValue,
  required = false,
  autoComplete = 'email',
  autoFocus = false,
  hint,
  idField = false,
  by,
  off = false,
}: {
  id: string
  name?: string
  label: React.ReactNode
  icon: React.ReactNode
  defaultValue?: string
  required?: boolean
  autoComplete?: string
  autoFocus?: boolean
  hint?: string
  idField?: boolean
  by?: 'phone' | 'mail'
  off?: boolean
}) {
  return (
    <div className="ax-f" data-by={by} hidden={off || undefined}>
      <label className="ax-l" htmlFor={id}>
        {label}
      </label>
      <div className="ax-box" dir="ltr">
        <span className="ax-ic">{icon}</span>
        <input
          className="ax-in"
          id={id}
          name={name}
          type="email"
          inputMode="email"
          dir="ltr"
          required={required}
          disabled={off || undefined}
          maxLength={254}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          placeholder="nom@exemple.com"
          defaultValue={defaultValue}
          data-mail
          data-id={idField || undefined}
          data-autofocus={autoFocus || undefined}
          aria-describedby={`${id}-err${hint ? ` ${id}-hint` : ''}`}
        />
        <AxOk />
      </div>
      {hint && (
        <p className="ax-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <AxErr id={`${id}-err`} />
    </div>
  )
}

/** كلمة السرّ: العين، «Caps Lock»، وقوّتها (`strength`) */
export function PassField({
  id,
  name = 'password',
  label,
  icon,
  fr,
  strength = false,
  max,
  hint,
}: Fr & { id: string; name?: string; label: string; icon: React.ReactNode; strength?: boolean; max?: number; hint?: string }) {
  const L = say(fr)
  return (
    <div className="ax-f">
      <label className="ax-l" htmlFor={id}>
        {label}
      </label>
      <div className="ax-box" dir="ltr">
        <span className="ax-ic">{icon}</span>
        <input
          className="ax-in"
          id={id}
          name={name}
          type="password"
          dir="ltr"
          required
          minLength={8}
          maxLength={max}
          autoComplete="new-password"
          placeholder="••••••••"
          data-strength={strength || undefined}
          aria-describedby={`${id}-err${hint ? ` ${id}-hint` : ''}`}
        />
        <button className="ax-eye" type="button" data-eye aria-pressed="false" aria-label={L('ورّي كلمة السرّ', 'Afficher le mot de passe')}>
          <svg className="i i-a" aria-hidden="true">
            <use href={iconHref('eye')} />
          </svg>
          <svg className="i i-b" aria-hidden="true">
            <use href={iconHref('eye-off')} />
          </svg>
        </button>
      </div>
      {strength && (
        <div className="ax-meter">
          <span className="ax-bars" data-s="0" aria-hidden="true">
            <i></i>
            <i></i>
            <i></i>
            <i></i>
          </span>
          <ul className="ax-rules" aria-label={L('شروط كلمة السرّ', 'Règles du mot de passe')}>
            <li data-rule="len">
              <AxCheck />
              {L('8 حروف', '8 caractères')}
            </li>
            <li data-rule="num">
              <AxCheck />
              {L('رقم', 'un chiffre')}
            </li>
            <li data-rule="abc">
              <AxCheck />
              {L('حرف', 'une lettre')}
            </li>
          </ul>
        </div>
      )}
      {hint && (
        <p className="ax-hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <p className="ax-hint" data-caps hidden>
        {L('انتبه: الـ Caps Lock مشعول.', 'Attention : la touche Verr. Maj est activée.')}
      </p>
      <AxErr id={`${id}-err`} />
    </div>
  )
}

/** الولاية: «الاختيار» متاع التصميم (data-picker، lib/ds/picker.ts) فوق <select> عادي يتبعث كيما هو */
export function GovField({
  id,
  name,
  label,
  title,
  icon,
  governorates,
  defaultValue = '',
  required = true,
}: {
  id: string
  name: string
  label: React.ReactNode
  title: string
  icon: React.ReactNode
  governorates: { code: string; name: string }[]
  defaultValue?: string
  /** الشريك: الولاية اختيارية */
  required?: boolean
}) {
  return (
    <div className="ax-f" data-picker>
      <label className="ax-l" htmlFor={id}>
        {label}
      </label>
      <div className="ax-box fld">
        <span className="ax-ic">{icon}</span>
        <select className="ax-in ax-sel" id={id} name={name} required={required} defaultValue={defaultValue} data-pk-title={title} aria-describedby={`${id}-err`}>
          <option value="">{title}</option>
          {governorates.map((g) => (
            <option key={g.code} value={g.code}>
              {g.name}
            </option>
          ))}
        </select>
      </div>
      <AxErr id={`${id}-err`} />
    </div>
  )
}

/** الخانة اللي ما يشوفهاش حدّ: من عمّرها روبوت (السبام، 24/11/2026) */
export function BotField() {
  return (
    <div aria-hidden="true" hidden>
      <label>
        Company URL
        <input name="company_url" tabIndex={-1} autoComplete="off" />
      </label>
    </div>
  )
}

/** «بالتليفون / بالإيميل» (ax-seg): الخانتين بنفس الاسم، المخبّية مسكّرة ما تتبعثش */
export function IdSeg({ fr, label, byMail = false }: Fr & { label: string; byMail?: boolean }) {
  const L = say(fr)
  return (
    <div className="ax-seg" role="radiogroup" aria-label={label}>
      <span className="ax-seg-thumb" aria-hidden="true"></span>
      <label>
        <input type="radio" name="by" value="phone" defaultChecked={!byMail} />
        <span>{L('بالتليفون', 'Par téléphone')}</span>
      </label>
      <label>
        <input type="radio" name="by" value="mail" defaultChecked={byMail} />
        <span>{L('بالإيميل', 'Par e-mail')}</span>
      </label>
    </div>
  )
}
