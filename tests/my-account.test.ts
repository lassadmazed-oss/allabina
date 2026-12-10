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

  it('مفتاح الدخول للعرض برك (readOnly)، وبيانات الشركة روابط للصفحات الموجودة', () => {
    expect(page).toContain('readOnly')
    expect(page).toContain('/entreprise')
    expect(page).toContain('/vitrine')
  })
})

describe('رابط «حسابي» في قائمة الحساب، وبلا loading.tsx في البورتال', () => {
  it('الهيكل يمرّر الرابط لـ compte عبر extra', () => {
    expect(layout).toContain('extra={[{ href: `${base}/compte`')
    expect(layout).toContain("from '@/lib/i18n/v4/settings'")
  })
})
