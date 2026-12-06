import { cookies } from 'next/headers'
import { CARRY_COOKIE_NAME } from '@/lib/account-hint'
import { decodeCarried, encodeCarried, type CarriedProject } from '@/lib/journey'

/**
 * مشروع الزائر بين التقدير والاختيارات (مسار واحد، 21/11/2026): كعكة في متصفّحه هو، تُقرأ في الخادم
 * وحده (httpOnly). تُكتب حين يضغط «اختار ما يدخل لدارك» بلا حساب، وتُمحى حين تُفتح لوحته بها.
 * لا اسم ولا هاتف ولا ثمن فيها: نوع الدار، مساحتها، طوابقها، طريقة البناء، واختيارات الحاسبة (`h_…`، أوديت 05/12/2026).
 */
/** الاسم في lib/account-hint.ts: الـmiddleware يقراه (الكاتالوج الشخصي) وما ينجّمش يستورد هذا الملفّ */
export const CARRY_COOKIE = CARRY_COOKIE_NAME
const THIRTY_DAYS = 60 * 60 * 24 * 30

export async function readCarried(): Promise<CarriedProject | null> {
  return decodeCarried((await cookies()).get(CARRY_COOKIE)?.value)
}

/** في عملية (server action) وحدها: الصفحات تقرأ ولا تكتب */
export async function writeCarried(project: CarriedProject): Promise<void> {
  ;(await cookies()).set(CARRY_COOKIE, encodeCarried(project), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: THIRTY_DAYS })
}

export async function clearCarried(): Promise<void> {
  ;(await cookies()).delete(CARRY_COOKIE)
}
