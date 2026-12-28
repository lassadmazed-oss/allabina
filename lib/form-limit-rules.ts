/**
 * حدود الفورمات العمومية — الجزء النقيّ (بلا قاعدة): كم مرّة يبعث نفس الجهاز في المدّة، وكم مرّة في
 * النهار للموقع الكلّ (حماية الفورمات من السبام، 24/11/2026). العدّ نفسه في القاعدة (`take_form_slot`).
 *
 * اختياراتي، تتبدّل هنا:
 *   - الحدّ لكلّ جهاز واسع شويّة: شبكات التليفون في تونس تخلّي برشا ناس يخرجو بنفس العنوان، وما نحبّوش
 *     نضيّعو حريف حقيقي («باش ما نضيّعو حدّ»).
 *   - السقف اليومي هو اللي يحبس الكمّية: تسجيل الشريك يبعث إيميل ترحيب للعنوان المكتوب، فسقفو صغير.
 *   - الدخول بلا سقف يومي: حدّ لكلّ جهاز ولكلّ معرّف (رقم ولّا إيميل) فقط.
 */

export type FormLimit = { windowMinutes: number; perKey: number; perDay: number | null }

export const FORM_LIMITS = {
  partner_signup: { windowMinutes: 60, perKey: 5, perDay: 30 },
  citizen_signup: { windowMinutes: 60, perKey: 5, perDay: 200 },
  login_ip: { windowMinutes: 15, perKey: 30, perDay: null },
  login_id: { windowMinutes: 15, perKey: 10, perDay: null },
  password_reset: { windowMinutes: 60, perKey: 10, perDay: 300 },
  partner_lead: { windowMinutes: 60, perKey: 20, perDay: 300 },
  quote_request: { windowMinutes: 60, perKey: 20, perDay: 300 },
  pro_application: { windowMinutes: 60, perKey: 5, perDay: 60 },
  ad_request: { windowMinutes: 60, perKey: 5, perDay: 60 },
  // «ابعثلي رابط جديد» (تأكيد إيميل الشريك، 24/11/2026): كلّ ضغطة تنجّم تبعث إيميل
  partner_confirm: { windowMinutes: 60, perKey: 5, perDay: 60 },
  // «احجز استشارة» من نتيجة الحاسبة (05/12/2026): ما يبعث شيء للزائر، الفريق يكلّمو
  consultation: { windowMinutes: 60, perKey: 10, perDay: 200 },
  // «المنزل الاقتصادي السريع» (15/12/2026): نفس الاستشارة — ما يبعث شيء للزائر، الفريق يكلّمو
  maison_eco: { windowMinutes: 60, perKey: 10, perDay: 200 },
  // «كلّموني» تحت السوم (28/12/2026): اسم ورقم، الفريق يكلّمو — ما يبعث شيء للزائر
  call_me: { windowMinutes: 60, perKey: 10, perDay: 200 },
  // رفع الملفّات الكبار (روابط موقّعة إلى pending/): حدّ لكلّ حساب لمنع استنزاف التخزين
  large_upload: { windowMinutes: 60, perKey: 30, perDay: 500 },
} as const satisfies Record<string, FormLimit>

export type LimitedForm = keyof typeof FORM_LIMITS

/** جواب الحدّ: ok · too_many (الجهاز تعدّى حدّو، يعاود بعد شويّة) · busy (الفورم الكلّ تعدّى سقف النهار) */
export type SlotAnswer = 'ok' | 'too_many' | 'busy'

/** ما ترجعو القاعدة → الجواب. أيّ شيء آخر (خطأ، قاعدة قديمة) يتقبل: الحدّ ما يحبسش حريف حقيقي كي يطيح */
export const slotAnswer = (db: unknown): SlotAnswer => (db === 'key' ? 'too_many' : db === 'day' ? 'busy' : 'ok')

/**
 * الفورمات اللي تبعث إيميل لعنوان يكتبو الزائر (أوديت 06/12/2026): كي العدّ يطيح (القاعدة ما جاوبتش) ما تتعدّاش،
 * وإلّا روبو ينجم يبعث بلا حدّ وقت اللي القاعدة طايحة. الباقي (الدخول، التسجيل بالكود، الاستشارة…) يقعد يتقبل.
 */
export const FAIL_CLOSED_FORMS: ReadonlySet<LimitedForm> = new Set<LimitedForm>(['partner_signup', 'password_reset', 'partner_lead', 'quote_request', 'partner_confirm'])

/** الجواب كي العدّ ما خدمش */
export const slotOnError = (form: LimitedForm): SlotAnswer => (FAIL_CLOSED_FORMS.has(form) ? 'busy' : 'ok')
