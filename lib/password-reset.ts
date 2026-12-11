/**
 * استرجاع كلمة السرّ — القواعد (صاحب المشروع، 23/11/2026): «يا إمّا جيميل ولّا يكلّمو عون من اللَّبنة …
 * وإذا ما عندوش ميل نحلّولو الصفحة متاع الميل … وإذا تعرّض مشكلة يكلّموه ولّا هو يكلّم عون».
 *
 * القاعدة التي لا تُكسر: الرمز يمشي **وحده** للإيميل المسجَّل في حساب الحريف فقط. من يكتب إيميلاً آخر
 * (أو ما عندوش إيميل مسجّل) يستنّى عون يتأكّد منه على رقمه المسجّل، ثمّ العون يبعث الرمز لذلك الإيميل
 * بضغطة. بلا هذا، أيّ واحد يعرف نومرو حريف يكتب إيميله هو، يوصله الرمز، وياخذ حسابه.
 *
 * والصفحة تجاوب نفس الجواب في كلّ الحالات (إيميل مطابق، مختلف، رقم بلا ملفّ): لا تكشف من له ملفّ
 * ولا أيّ إيميل مسجّل. دوالّ صافية: لا قاعدة ولا شبكة.
 */

/** الرمز المبعوث بالإيميل قصير الأجل: ساعة (رمز العون بالتليفون يبقى يوماً) */
export const EMAIL_CODE_TTL_MINUTES = 60
/** إعادة البعث في نفس الطلب: ثلاث مرّات على الأكثر، وبينها دقيقة */
export const EMAIL_SENDS_PER_REQUEST = 3
export const EMAIL_RESEND_GAP_SECONDS = 60

export const RESET_STEPS = ['choix', 'email', 'agent', 'sms', 'code'] as const
export type ResetStep = (typeof RESET_STEPS)[number]
export const isResetStep = (v: string): v is ResetStep => (RESET_STEPS as readonly string[]).includes(v)

export const normalizeEmail = (v: string | null | undefined): string => (v ?? '').trim().toLowerCase()

/** نفس الإيميل؟ بلا فرق بين الحروف الكبيرة والصغيرة ولا فراغات الأطراف. فارغ ≠ فارغ */
export const sameEmail = (a: string | null | undefined, b: string | null | undefined): boolean => normalizeEmail(a) !== '' && normalizeEmail(a) === normalizeEmail(b)

/** «m•••@gmail.com» — للفريق وللحريف بعد التأكّد، لا يُعرض لمن كتب رقماً فقط */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@')
  if (at < 1) return '•••'
  return `${email[0]}•••${email.slice(at)}`
}

export type EmailDecision = 'send' | 'send_new' | 'ask_agent' | 'wait' | 'limit'

/**
 * ماذا يُفعل بإيميل كتبه صاحب الطلب:
 *   send       هو الإيميل المسجَّل في الحساب: الرمز يمشي له توّا.
 *   send_new   «نحبّ حلّ أسرع» (23/11/2026): الحساب بلا إيميل مسجّل، والطلب من جهاز دخل لهذا الحساب قبل
 *              (lib/citizen-devices.ts): الرمز يمشي للإيميل اللي يكتبو توّا، والإيميل يتسجّل في ملفّو كي
 *              يستعمل الرمز (الصندوق صندوقو).
 *   ask_agent  إيميل غير المسجّل، أو بلا إيميل مسجّل من جهاز غير معروف، أو لا ملفّ بهذا الرقم: عون يتأكّد أوّلاً.
 *   wait       رمز تبعث منذ أقلّ من دقيقة.
 *   limit      استُنفدت الإعادات في هذا الطلب: عون يكلّمه.
 */
export function decideEmail(input: { accountEmail: string | null; typedEmail: string; knownDevice?: boolean; sends: number; lastSentAt: string | null; now: number }): EmailDecision {
  const registered = sameEmail(input.accountEmail, input.typedEmail)
  // الجهاز المعروف يفتح الطريق لحساب **بلا** إيميل فقط: من عندو إيميل مسجّل، رمزو ما يمشي كان ليه
  const viaDevice = !registered && input.knownDevice === true && normalizeEmail(input.accountEmail) === '' && normalizeEmail(input.typedEmail) !== ''
  if (!registered && !viaDevice) return 'ask_agent'
  if (input.sends >= EMAIL_SENDS_PER_REQUEST) return 'limit'
  if (input.lastSentAt && input.now - new Date(input.lastSentAt).getTime() < EMAIL_RESEND_GAP_SECONDS * 1000) return 'wait'
  return registered ? 'send' : 'send_new'
}

/**
 * الشركاء والفريق («إيه، زيدهم»، 23/11/2026): يدخلو بإيميلهم، فالرمز يمشي لإيميل الدخول نفسه — الصندوق
 * اللي يثبت الحساب. حدّ الإعادة على الحساب: ثلاثة رموز في الساعة، وبينها دقيقة.
 */
export const ACCOUNT_CODES_PER_HOUR = 3

export type AccountCodeDecision = 'send' | 'wait' | 'limit'

export function decideAccountCode(input: { sentInHour: number; lastSentAt: string | null; now: number }): AccountCodeDecision {
  if (input.sentInHour >= ACCOUNT_CODES_PER_HOUR) return 'limit'
  if (input.lastSentAt && input.now - new Date(input.lastSentAt).getTime() < EMAIL_RESEND_GAP_SECONDS * 1000) return 'wait'
  return 'send'
}

/** في خانة «التليفون ولّا الإيميل»: فيه @ = حساب شريك أو فريق */
export const isAccountIdentifier = (v: string): boolean => v.includes('@')

/** الرمز كما يُكتب في الإيميل: «1234 5678»؛ وكما يُحفظ في سجلّ الإيميلات: بلا أرقام */
export const spacedCode = (code: string): string => `${code.slice(0, 4)} ${code.slice(4)}`

/**
 * رابط إيميل رمز الحساب (12/12/2026): الشاشة اللي يتكتب فيها الرمز توّا — كتب إيميلو ← «?etape=code&via=compte»
 * (الإيميل والرمز)، كتب رقمو ← «عندي رمز» (?etape=code: الرقم ولّا الإيميل). قبل: الخطوة الأولى.
 */
export const accountResetPath = (locale: string, via: 'email' | 'phone'): string =>
  `/${locale}/citoyen/mot-de-passe?etape=code${via === 'email' ? '&via=compte' : ''}`
export const HIDDEN_CODE = '•••• ••••'
