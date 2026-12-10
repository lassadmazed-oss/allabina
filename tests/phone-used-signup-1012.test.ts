import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { getDict } from '@/lib/i18n'

/**
 * «أنشئ حسابك» برقم مستعمل (Saif 10/12/2026: «make sure they don't use a phone number that is already used»):
 * الرقم اللي عندو حساب يترفض قبل ما يخرج أيّ كود — يدخل بيه ولّا يسترجع كلمة السرّ.
 */
const action = readFileSync('lib/actions/phone-code.ts', 'utf8')
const request = action.slice(action.indexOf('export async function requestPhoneCodeAction'), action.indexOf('export async function resendPhoneCodeAction'))

describe('sign-up with a phone that already has an account', () => {
  it('refuses it in «أنشئ حسابك» before any code is requested', () => {
    const check = request.indexOf("if (full && (await phoneHasAccount(phone))) redirect(withFlash(door, 'err', 'phone_known'))")
    expect(check).toBeGreaterThan(0)
    expect(check).toBeLessThan(request.indexOf('await requestCode('))
    // after the robot checks, so a robot learns nothing
    expect(check).toBeGreaterThan(request.indexOf('await humanCheck(form)'))
  })

  it('counts an account, not a file the team opened without one', () => {
    const fn = action.slice(action.indexOf('async function phoneHasAccount'), action.indexOf('/** الوجهة كما وصلت'))
    expect(fn).toContain(".from('citizens').select('id').eq('phone', phone).not('user_id', 'is', null)")
    expect(fn).toContain(".from('users').select('id').eq('phone', phone)")
  })

  it('leaves «ادخل برقمك» (login by code) as it is', () => {
    expect(request).not.toMatch(/if \(\(await phoneHasAccount/)
  })

  it('says it in both languages', () => {
    expect(getDict('ar').err.phone_known).toContain('مسجَّل')
    expect(getDict('fr').err.phone_known).toContain('déjà enregistré')
  })
})
