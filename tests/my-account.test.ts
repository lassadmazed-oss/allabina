import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * «حسابي» للشركة والمعماري (fournisseur) — صاحب المشروع (10/12/2026، عبر المدير): «في حساب المعماري ولّا أيّ حساب آخر،
 * نحبّهم يبدّلو كلمة السرّ، الإيميل، النمرة، والمعطيات، كيما الحريف، نظيف».
 *
 * ما يُحرس هنا هو أمان الحساب، لا الشكل: أنّ كلّ فعل من فضاء الشركة (requireSupplier) والحساب من الجلسة لا من الفورمولار؛
 * أنّ تبديل كلمة السرّ يطلب الحالية ويتثبّت منها على مفتاح الدخول الحقيقي *قبل* ما يكتب الجديدة (جلسة منسيّة لا تكفي)؛
 * وأنّ الصفحة تلمّ معطياتي وكلمة السرّ وروابط بيانات الشركة، مع رابط في قائمة الحساب.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const actions = read('lib/actions/my-account.ts')
const helper = read('lib/my-account.ts')
const page = read('app/[locale]/fournisseur/(portal)/compte/page.tsx')
const layout = read('app/[locale]/fournisseur/(portal)/layout.tsx')

describe('الأفعال من فضاء الشركة، والحساب من الجلسة', () => {
  it('الاسم: requireSupplier، ويكتب users.full_name للمعرّف اللي في الجلسة هو', () => {
    const body = actions.slice(actions.indexOf('export async function saveMyAccountNameAction'))
    const head = body.slice(0, body.indexOf('export async function setMyAccountPasswordAction'))
    expect(head).toContain('await requireSupplier(locale)')
    expect(head).toContain("sb().from('users').update({ full_name: fullName }).eq('id', session.userId)")
    // الحساب من الجلسة، لا من الفورمولار: ما يقرا شكون من خانة مرسلة
    expect(head).not.toMatch(/form\.get\(\s*['"](user|userId|id|account|supplier)['"]/)
  })

  it('كلمة السرّ: requireSupplier، الحدود 8–72، وبصمة التبديل user.password_change', () => {
    const body = actions.slice(actions.indexOf('export async function setMyAccountPasswordAction'))
    expect(body).toContain('await requireSupplier(locale)')
    expect(body).toContain('PASSWORD_LIMITS.min')
    expect(body).toContain('PASSWORD_LIMITS.max')
    expect(body).toContain("'user.password_change'")
    expect(body).not.toMatch(/form\.get\(\s*['"](user|userId|id|account|supplier)['"]/)
  })

  it('الكلمة الحالية تُطلب وتُتثبَّت *قبل* كتابة الجديدة (جلسة منسيّة لا تكفي)', () => {
    const body = actions.slice(actions.indexOf('export async function setMyAccountPasswordAction'))
    const check = body.indexOf('loginPasswordMatches')
    const write = body.indexOf('updateUserById')
    expect(check).toBeGreaterThan(-1)
    expect(write).toBeGreaterThan(-1)
    expect(check).toBeLessThan(write)
    // كلمة حالية غالطة ولّا حدّ المحاولات: يرجع قبل أيّ كتابة
    expect(body).toContain("pw !== 'ok'")
    expect(body).toContain("pw === 'busy' ? 'password_busy' : 'password_wrong'")
  })
})

describe('مفتاح الدخول الحقيقي يخدم بالإيميل وبالتليفون', () => {
  it('التثبّت على إيميل auth (موش alias نمرة مبنيّ بالجبر)، بعميل لا يحفظ جلسة', () => {
    expect(helper).toContain('export async function loginPasswordMatches(authEmail: string')
    expect(helper).toContain('signInWithPassword({ email: authEmail, password })')
    expect(helper).toContain('persistSession: false')
    expect(helper).toContain('error?.status === 429') // حدّ المحاولات موش كلمة غالطة
    // ما يبنيش alias بنفسو: ياخذ الإيميل كيما هو من auth
    expect(helper).not.toContain('phoneAlias(')
  })

  it('هويّة الدخول تُقرأ من auth.admin.getUserById، والنمرة للعرض من users', () => {
    expect(helper).toContain('sb().auth.admin.getUserById(userId)')
    expect(helper).toContain("sb().from('users').select('phone').eq('id', userId)")
    expect(helper).toContain('isPhoneAlias(authEmail)')
  })
})

describe('الصفحة: معطياتي · كلمة السرّ · بيانات الشركة', () => {
  it('حساب فضاء الشركة (requireSupplier)، لا الحريف', () => {
    expect(page).toContain('requireSupplier(locale)')
    expect(page).not.toContain('requireCitizen(')
  })

  it('الاسم، والكلمة (حالية/جديدة/عاودها) بأسماء خاناتها', () => {
    expect(page).toContain('name="full_name"')
    expect(page).toContain('name="current"')
    expect(page).toContain('name="password"')
    expect(page).toContain('name="password2"')
    expect(page).toContain('action={saveMyAccountNameAction}')
    expect(page).toContain('action={setMyAccountPasswordAction}')
  })

  it('مفتاح الدخول يتبدّل (نمرة ولّا إيميل)، وبيانات الشركة روابط للصفحات الموجودة', () => {
    // ما عادش للعرض برك: النمرة في كارتها والإيميل في كارتو
    expect(page).toContain('id="email"')
    expect(page).toContain('id="phone"')
    expect(page).toContain('/entreprise')
    expect(page).toContain('/vitrine')
  })
})

describe('رابط «حسابي» في قائمة الحساب، وبلا loading.tsx في البورتال', () => {
  it('الهيكل يمرّر الرابط لـ compte عبر extra', () => {
    expect(layout).toContain('extra={session.house ? [] : [{ href: `${base}/compte`')
    expect(layout).toContain("from '@/lib/i18n/v4/settings'")
  })
})

describe('تبديل النمرة: كود SMS، نفس مسار الحريف', () => {
  it('الطلب: requireSupplier، والكلمة الحالية + Turnstile + نمرة حرّة كلّهم قبل ما الكود يخرج', () => {
    const body = actions.slice(actions.indexOf('export async function requestMyPhoneChangeAction'))
    const head = body.slice(0, body.indexOf('export async function resendMyPhoneChangeAction'))
    expect(head).toContain('await requireSupplier(locale)')
    const pw = head.indexOf('loginPasswordMatches')
    const human = head.indexOf('humanCheck(form)')
    const free = head.indexOf('phoneUsedElsewhere(')
    const send = head.indexOf('requestCode(')
    for (const gate of [pw, human, free]) {
      expect(gate).toBeGreaterThan(-1)
      expect(gate).toBeLessThan(send) // كلّ الفحوصات قبل ما الكود يخرج (ما نبعثوش SMS بلا فائدة)
    }
    expect(head).not.toMatch(/form\.get\(\s*['"](user|userId|id)['"]/)
  })

  it('التأكيد: verifyCode قبل تبديل مفتاح الدخول، وتراجع للنمرة القديمة إن فشل users، وفرع حساب الإيميل', () => {
    const body = actions.slice(actions.indexOf('export async function confirmMyPhoneChangeAction'))
    const verify = body.indexOf('verifyCode(')
    const alias = body.indexOf('phoneAlias(kept.phone)')
    expect(verify).toBeGreaterThan(-1)
    expect(alias).toBeGreaterThan(verify) // الكود يُتثبّت قبل ما يتبدّل أيّ مفتاح دخول
    expect(body).toContain('if (login.byPhone)') // حساب بالإيميل: users.phone برك، بلا alias
    expect(body).toContain('phoneAlias(login.phone)') // تراجع: مفتاح الدخول يرجع للقديم إن فشل users
    expect(body).toContain("audit(session, 'user.phone_change'")
    expect(body).not.toMatch(/form\.get\(\s*['"](user|userId|id)['"]/)
  })

  it('الصفحة: فورمولارات النمرة الأربعة + Turnstile + خانتَا النمرة والكود', () => {
    for (const a of ['requestMyPhoneChangeAction', 'resendMyPhoneChangeAction', 'cancelMyPhoneChangeAction', 'confirmMyPhoneChangeAction']) {
      expect(page, a).toContain(`action={${a}}`)
    }
    expect(page).toContain('<Turnstile />')
    expect(page).toContain('name="phone"')
    expect(page).toContain('name="code"')
  })
})

describe('تبديل الإيميل (= مفتاح الدخول): كود يمشي للإيميل الجديد', () => {
  it('الطلب: requireSupplier، إيميل صحيح/جديد + الكلمة الحالية + موش مستعمل، كلّهم قبل ما الكود يخرج', () => {
    const body = actions.slice(actions.indexOf('export async function requestMyEmailChangeAction'))
    const head = body.slice(0, body.indexOf('export async function resendMyEmailChangeAction'))
    expect(head).toContain('await requireSupplier(locale)')
    const valid = head.indexOf('isEmailAddress(')
    const pw = head.indexOf('loginPasswordMatches')
    const free = head.indexOf('emailUsedElsewhere(')
    const send = head.indexOf('emailChangeCode(')
    for (const gate of [valid, pw, free]) {
      expect(gate).toBeGreaterThan(-1)
      expect(gate).toBeLessThan(send) // كلّ الفحوصات قبل ما الكود يخرج للإيميل
    }
    expect(head).not.toMatch(/form\.get\(\s*['"](user|userId|id)['"]/)
  })

  it('التأكيد: الكود يتثبّت قبل تبديل مفتاح الدخول، تراجع إن فشل users، والرمز يتعدّى بعد النجاح + تنبيه للقديم', () => {
    const body = actions.slice(actions.indexOf('export async function confirmMyEmailChangeAction'))
    const check = body.indexOf('checkUserEmailCode(')
    const swap = body.indexOf('updateUserById(session.userId, { email: claimed.newEmail')
    const spend = body.indexOf('spendUserCode(claimed.rowId)')
    expect(check).toBeGreaterThan(-1)
    expect(swap).toBeGreaterThan(check) // الكود يتثبّت قبل ما يتبدّل مفتاح الدخول
    expect(spend).toBeGreaterThan(swap) // الرمز يتعدّى كان بعد نجاح التبديل
    expect(body).toContain("from('users').update({ email: claimed.newEmail })")
    expect(body).toContain('updateUserById(session.userId, { email: oldEmail') // التراجع للقديم
    expect(body).toContain('emailChangeAlertOld(') // تنبيه للإيميل القديم
    expect(body).toContain("audit(session, 'user.email_change'")
    expect(body).not.toMatch(/form\.get\(\s*['"](user|userId|id)['"]/)
  })

  it('الكود يمشي للإيميل الجديد ولا يُكتب في سجلّ الإيميلات (sendSecretEmail)، والتنبيه للقديم رسالة عاديّة', () => {
    const lib = read('lib/email-change.ts')
    expect(lib).toContain('sendSecretEmail(')
    expect(lib).toContain('to: newEmail')
    expect(lib).toContain('secretData:')
    expect(lib).toContain('emailChangeAlertOld')
    expect(lib).toContain('to: oldEmail')
  })

  it('الصفحة: فورمولارات الإيميل الأربعة + خانتَا الإيميل والكود، كان لحساب يدخل بالإيميل', () => {
    for (const a of ['requestMyEmailChangeAction', 'resendMyEmailChangeAction', 'cancelMyEmailChangeAction', 'confirmMyEmailChangeAction']) {
      expect(page, a).toContain(`action={${a}}`)
    }
    expect(page).toContain('name="email"')
    expect(page).toContain('!login.byPhone && (') // الكارت كان للحسابات اللي تدخل بالإيميل
  })

  it('الميقراسيون: purpose جديد email_change في account_codes، إضافة محضة', () => {
    const sql = read('supabase/migrations/20270418090000_email_change_purpose.sql')
    expect(sql).toContain("purpose in ('activation', 'reset', 'email_change')")
    expect(sql).toContain('drop constraint if exists') // idempotent
    expect(sql).not.toMatch(/drop column|delete from|truncate/i) // ما تخسّرش شيء
  })
})
