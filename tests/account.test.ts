import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * «حسابي» وكلمة السرّ المؤقّتة — طلب صاحب المشروع (19/11/2026): «اعمللي مود باس واعطيني
 * تغيير مود باس تو نبدّلو أنا».
 *
 * ما يُحرس: أنّ الكلمة المؤقّتة لا تفتح إلّا تبديلها، أنّها تُعرض لصاحبها على شاشته ولا
 * تُلتقط، وأنّ تبديل الكلمة يطلب الحالية دائماً.
 */

const read = (file: string) => readFileSync(file, 'utf8')

describe('كلمة مؤقّتة لا تفتح إلّا تبديلها', () => {
  const auth = read('lib/auth.ts')

  it('الجلسة تعرف أنّ الكلمة مؤقّتة من خادم التوثيق، في كلّ طلب', () => {
    expect(auth).toContain('mustChangePassword: user.app_metadata?.temp_password === true')
    expect(auth).toContain('client.auth.getUser()')
  })

  it('كلّ صفحة وكلّ عملية موظّف تُحوَّل إلى «حسابي» — إلّا ثلاثة مواضع', () => {
    expect(auth).toContain('if (session.mustChangePassword && !options.allowTemporary) redirect(`/${locale}/admin/compte`)')
    const files: string[] = []
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const p = join(dir, entry)
        if (statSync(p).isDirectory()) walk(p)
        else if (/\.tsx?$/.test(p)) files.push(p.replace(/\\/g, '/'))
      }
    }
    walk('app')
    walk('lib')
    walk('components')
    const users = files.filter((f) => f !== 'lib/auth.ts' && read(f).includes('allowTemporary'))
    expect(users.sort()).toEqual(['app/[locale]/admin/compte/page.tsx', 'app/[locale]/admin/layout.tsx', 'lib/actions/account.ts'])
  })

  it('وهيكل الإدارة لا يعرض له إلّا «حسابي»', () => {
    const layout = read('app/[locale]/admin/layout.tsx')
    expect(layout).toContain('const has = (p: string) => !session.mustChangePassword && session.permissions.has(p)')
    expect(layout).toContain('fieldOnly || session.mustChangePassword ? []')
  })
})

describe('السكربت: الكلمة المؤقّتة لصاحبها وحده', () => {
  const script = read('scripts/temp-password.mjs')

  it('على قاعدة حقيقية لا يشتغل إلّا في طرفية: مخرَجه لا يُلتقط ولا يُحوَّل إلى ملفّ', () => {
    expect(script).toContain('const terminal = process.stdin.isTTY && process.stdout.isTTY')
    expect(script).toContain('if (!local && !terminal) {')
    expect(script.indexOf('if (!local && !terminal)')).toBeLessThan(script.indexOf('createClient('))
  })

  it('الكلمة عشوائية من مولّد التشفير، ولا تُقرأ من سطر الأوامر ولا من متغيّر بيئة ولا تُحفظ', () => {
    expect(script).toContain("import { randomInt } from 'node:crypto'")
    expect(script).not.toMatch(/Math\.random/)
    expect(script).not.toMatch(/process\.env\.[A-Z_]*PASSWORD/)
    expect(script).not.toMatch(/writeFileSync|appendFileSync/)
    // حجّتان فقط: البريد وملفّ البيئة — والعلامات (--oui) لا تحمل قيمة
    expect(script).toContain("const [email, envFile = '.env.local'] = process.argv.slice(2).filter((a) => !a.startsWith('--'))")
    expect(script).toContain("if (terminal && !flags.includes('--oui')) {")
  })

  it('حساب موظّف وحده، ويُعلَّم «مؤقّتة» في نفس العملية التي تبدّل الكلمة', () => {
    expect(script).toContain("profile.kind !== 'staff'")
    expect(script).toContain('updateUserById(user.id, { password, app_metadata: { ...(user.app_metadata ?? {}), temp_password: true } })')
  })
})

describe('تبديل الكلمة من «حسابي»', () => {
  const action = read('lib/actions/account.ts')

  it('اثنا عشر حرفاً، الحالية تُطلب دائماً، والجديدة غيرها', () => {
    expect(read('lib/auth.ts')).toContain('export const STAFF_PASSWORD_MIN = 12')
    expect(action).toContain('password.length < STAFF_PASSWORD_MIN')
    expect(action).toContain("'password_mismatch'")
    expect(action).toContain("'password_same'")
    expect(action).toContain('await passwordMatches(session.email, current)')
    // الفحص بعميل لا يمسّ جلسة صاحب الطلب، وقبل أيّ كتابة
    expect(action).toContain('persistSession: false')
    expect(action.indexOf('passwordMatches(session.email, current)')).toBeLessThan(action.indexOf('auth.admin.updateUserById'))
  })

  it('حسابه هو: المعرّف من الجلسة، والعلامة المؤقّتة تُرفع مع الكلمة الجديدة', () => {
    expect(action).toContain('updateUserById(session.userId, { password, app_metadata: { temp_password: false } })')
    expect(action).not.toMatch(/form\.get\('(user_id|email|id)'\)/)
    expect(action).toContain("audit(session, 'user.password_change', 'user', session.userId)")
  })

  it('النصوص باللغتين', () => {
    for (const dict of [ar, fr]) {
      expect(dict.nav.account).toBeTruthy()
      expect(dict.account.tempBanner).toBeTruthy()
      expect(dict.err.password_short_staff).toBeTruthy()
      expect(dict.err.password_same).toBeTruthy()
      expect(dict.journal.actions['user.password_change']).toBeTruthy()
    }
  })
})
