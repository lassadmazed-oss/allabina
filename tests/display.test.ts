import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { DEFAULT_DISPLAY, PAGES, SCALES, SIDE_MAX, SIDE_MIN, cleanDisplay, shellVars } from '@/lib/display'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * «نحبّ التصميم متاع هالفضاء يكون أكثر مرونة … عرض القائمة، حجم الكتابة … وما نحبّش كلام مقصوص خارج البوات
 * متاعو» (صاحب المشروع، 21/11/2026).
 */

const read = (f: string) => readFileSync(f, 'utf8')

describe('اختيارات العرض', () => {
  it('المحفوظ يتنظّف: قيمة غريبة ترجع للأصل، والعرض بين الحدّين', () => {
    expect(cleanDisplay(null)).toEqual(DEFAULT_DISPLAY)
    expect(cleanDisplay({ scale: 1.1, side: 320, page: 'wide' })).toEqual({ scale: 1.1, side: 320, page: 'wide' })
    expect(cleanDisplay({ scale: 7, side: 99999, page: 'giant' })).toEqual({ scale: 1, side: SIDE_MAX, page: 'normal' })
    expect(cleanDisplay({ side: 10 }).side).toBe(SIDE_MIN)
    expect(cleanDisplay({ page: 'toString' }).page).toBe('normal')
    expect(shellVars({ scale: 1, side: 300, page: 'full' })).toEqual({ '--side-w': '300px', '--page-max': 'none' })
    expect(Object.keys(PAGES)).toEqual(['normal', 'wide', 'full'])
  })

  it('في الحساب، لا في المتصفّح (سياسة الخصوصية: كعكة الجلسة وحدها)', () => {
    const sql = read('supabase/migrations/20261216100000_affichage.sql')
    expect(sql).toContain("alter table users add column display_prefs jsonb not null default '{}'::jsonb")
    expect(sql).toContain('length(display_prefs::text) <= 200')
    const action = read('lib/actions/display.ts')
    expect(action).toContain('await requireSession(locale)')
    expect(action).toContain("update({ display_prefs: cleanDisplay(input) }).eq('id', session.userId)")
    // V4 (07/12/2026): read with the session's profile (one query less per admin page)
    expect(read('lib/auth.ts')).toContain("select('id, kind, full_name, email, status, display_prefs')")
    expect(read('app/[locale]/admin/layout.tsx')).toContain('display={cleanDisplay(session.displayPrefs)}')
  })

  it('كلّ درجة كتابة عندها قاعدتها، والقائمة والصفحة تقرا المتغيّرات من الخادم', () => {
    const css = read('app/globals.css')
    for (const s of SCALES.filter((x) => x !== 1)) expect(css, String(s)).toContain(`html:has(.space-shell[data-scale='${s}']) {\n  font-size: ${Math.round(s * 1000) / 10}%;`)
    const shell = read('components/Shell.tsx')
    expect(shell).toContain('lg:w-(--side-w,15rem)')
    expect(shell).toContain('max-w-(--page-max,72rem)')
    expect(shell).toContain('data-scale={display ? String(display.scale) : undefined} style={display ? (shellVars(display) as React.CSSProperties) : undefined}')
    expect(shell).toContain('{display && <SideResizer label={d.resize} />}')
    for (const dict of [ar, fr]) for (const v of Object.values(dict.display)) expect(v).toBeTruthy()
  })
})

describe('ما ثمّاش كلام مقصوص', () => {
  it('أبواب القائمة ترجع للسطر على الحاسوب، والقائمة ما تسكرولش بالعرض', () => {
    const nav = read('components/NavLinks.tsx')
    expect(nav).toContain('whitespace-nowrap transition lg:whitespace-normal')
    expect(nav).toContain('<span className="min-w-0 leading-5 break-words">{item.label}</span>')
    expect(read('components/Shell.tsx')).toContain('lg:overflow-x-hidden lg:overflow-y-auto')
  })

  it('لا truncate في القائمة الجانبية ولا في صفحات الإدارة', () => {
    const shell = read('components/Shell.tsx')
    const aside = shell.slice(shell.indexOf('<aside'), shell.indexOf('</aside>'))
    expect(aside).not.toContain('truncate')
    for (const f of ['app/[locale]/admin/chantiers/page.tsx', 'app/[locale]/admin/chantiers/[id]/page.tsx', 'app/[locale]/admin/suivi/page.tsx']) expect(read(f), f).not.toContain('truncate')
  })
})
