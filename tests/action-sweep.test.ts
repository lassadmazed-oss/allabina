import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * تجربة كلّ البوطونات (09/12/2026، المدير: «جرّب كلّ بوطون وكلّ فورم بمعطيات «تجربة»، وقلّي: يخدم / غلطة / ما يصير شيء»).
 * اللي ما كانش يقول شيء يتحرس هنا. المسح النهائي للمشروع يتحرس في tests/corbeille-projets.test.ts.
 */

const read = (path: string) => readFileSync(path, 'utf8')
const SITES = read('lib/actions/sites.ts')
const action = (name: string) => SITES.slice(SITES.indexOf(`export async function ${name}(`), SITES.indexOf('\n}\n', SITES.indexOf(`export async function ${name}(`)))

describe('تقرير اليوم: «ثبّت الحضور»', () => {
  it('بلا تبديل يقول «تسجّل الحضور» عوض ما ترجع الصفحة ساكتة', () => {
    expect(action('saveCrewAction')).toContain("const flash = added ? 'worker_added' : changed > 0 || !thenNext(form) ? 'attendance_saved' : null")
  })

  it('«كمّل» بلا تبديل يمشي للخطوة الجاية بلا كلمة، وبتبديل يقولها', () => {
    const body = action('saveCrewAction')
    expect(body).toContain('const target = thenNext(form) ? next : page')
    expect(body).toContain('redirect(flash ? withFlash(target, \'ok\', flash) : target)')
  })
})
