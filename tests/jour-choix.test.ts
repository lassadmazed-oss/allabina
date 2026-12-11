import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MAX_CHIP, cleanLine, hasLine, linesOf, mergeLines, pastLines, toggleLine } from '@/lib/day-entry'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * «شنوّا عملت اليوم» بضغطة — صاحب المشروع، 25/11/2026: «باهي كمّل الاختيارات الجاهزة لخطوة شنوّا عملت اليوم»،
 * وقبلها (24/11/2026): «خلّي له تجربة سهلة، حاجة معمّرة … ما ياخذش برشا وقت».
 *
 * نحرس أنّ الضغطة تزيد سطراً وأنّ الثانية تنحّيه دون أن تمسّ ما كتبه بيده، أنّ «كيما آخر مرّة» لا يكرّر، أنّ ما
 * كتبه من قبل نصوصه هو وحده، وأنّ الخانتين تبقيان كما يقرؤهما الخادم.
 */

const read = (file: string) => readFileSync(file, 'utf8')
const PAGE = read('app/[locale]/admin/chantiers/[id]/rapport/[date]/page.tsx')
const COMPONENT = read('components/DayEntryFields.tsx')
const QUERIES = read('lib/site-day-queries.ts')

describe('الضغطة: تزيد السطر، والثانية تنحّيه', () => {
  it('تزيده في آخر النصّ، في سطر وحده', () => {
    expect(toggleLine('', 'الحفر')).toBe('الحفر')
    expect(toggleLine('صبّينا البيتون', 'الحفر')).toBe('صبّينا البيتون\nالحفر')
    expect(toggleLine('صبّينا البيتون\n\n', 'الحفر')).toBe('صبّينا البيتون\nالحفر')
  })

  it('الثانية تنحّيه، وما كتبه بيده يبقى كما هو', () => {
    const typed = 'كمّلنا الجهة الشرقية، وبقات الغربية'
    const once = toggleLine(typed, 'تسليح القواعد')
    expect(toggleLine(once, 'تسليح القواعد')).toBe(typed)
    expect(toggleLine('الحفر\nتسليح القواعد\nصبّ القواعد', 'تسليح القواعد')).toBe('الحفر\nصبّ القواعد')
  })

  it('السطر يُعرف ولو كُتب بفراغات أو بعلامة تعداد', () => {
    expect(hasLine('  •  الحفر  ', 'الحفر')).toBe(true)
    expect(hasLine('- صبّ   القواعد', 'صبّ القواعد')).toBe(true)
    expect(toggleLine('• الحفر\nالدرج', 'الحفر')).toBe('الدرج')
    expect(cleanLine('  —  الدهن ')).toBe('الدهن')
    expect(hasLine('', '')).toBe(false)
    expect(toggleLine('نصّ', '   ')).toBe('نصّ')
  })

  it('«كيما آخر مرّة»: يزيد ما ليس في النصّ، ولا يكرّر ما فيه', () => {
    expect(mergeLines('', 'الحفر\nالدرج')).toBe('الحفر\nالدرج')
    expect(mergeLines('الدرج', 'الحفر\nالدرج')).toBe('الدرج\nالحفر')
    expect(mergeLines(mergeLines('', 'الحفر'), 'الحفر')).toBe('الحفر')
    expect(linesOf('أ\n\n  ب  \n')).toEqual(['أ', 'ب'])
  })
})

describe('«كتبتهم قبل»: سطوره هو، الأحدث أوّلاً، بلا تكرار', () => {
  it('بلا ما يُقترح في مجموعة أخرى، وبلا الجمل الطويلة، وثمانية على الأكثر', () => {
    const long = 'ك'.repeat(MAX_CHIP + 1)
    const bodies = ['ركّبنا الحديد\nالحفر', `ركّبنا الحديد\n${long}\nنظّفنا الحضيرة`, 'سطر أ\nسطر ب\nسطر ج\nسطر د\nسطر ه\nسطر و\nسطر ز\nسطر ح\nسطر ط', 'ح']
    const lines = pastLines(bodies, ['الحفر'])
    expect(lines.slice(0, 2)).toEqual(['ركّبنا الحديد', 'نظّفنا الحضيرة'])
    expect(lines).not.toContain('الحفر')
    expect(lines).not.toContain(long)
    expect(lines.length).toBe(8)
    expect(new Set(lines).size).toBe(lines.length)
  })

  it('القراءة: نصوص صاحب الحساب وحده، في هذه الحضيرة، قبل هذا اليوم', () => {
    const body = QUERIES.slice(QUERIES.indexOf('export async function getMyPastEntries('), QUERIES.indexOf('// ───────────────────────────────────────────────── طلب السلعة'))
    expect(body).toContain(".eq('project_id', projectId).lt('report_date', beforeDate)")
    expect(body).toContain(".eq('author_id', userId)")
    expect(body).not.toMatch(/\.(insert|update|upsert|delete)\(/)
  })
})

describe('الشاشة', () => {
  it('الخانتان كما يقرؤهما الخادم: نفس الأسماء والحدود', () => {
    expect(COMPONENT.startsWith("'use client'")).toBe(true)
    expect(COMPONENT).toContain('id="rep-body"\n        name="body"\n        required\n        minLength={2}\n        maxLength={2000}')
    expect(COMPONENT).toContain('<textarea id="rep-issues" name="issues" maxLength={1000}')
    // الاختيارات أزرار لا تبعث النموذج، وتقول إن كانت مختارة
    expect(COMPONENT.match(/type="button"/g)?.length).toBe(2)
    expect(COMPONENT).toContain('aria-pressed={pressed}')
    expect(COMPONENT).not.toMatch(/<button(?![^>]*type="button")/)
    // خدمة المرحلة تتبع المرحلة المختارة في نفس النموذج
    expect(COMPONENT).toContain("document.getElementById('rep-phase')")
  })

  it('الصفحة: الاختيارات من مهامّ الحضيرة، قوالب المراحل، وما كتبه هو — لمن يكتب، لا لتقرير مصادَق عليه', () => {
    expect(PAGE).toContain("const writing = step === 'jour' && status !== 'validated'")
    // تتقرا مع الباقي في رحلة وحدة، وتتعرض لمن يكتب برك (السرعة، 25/11/2026)
    // السرعة (11/12/2026): تبدا بالخطوة المحسوبة من الصلاحيّات، وتتستعمل كان بالخطوة متاع الباب (step) — نفس الشيء
    expect(PAGE).toContain("mayStep === 'jour' ? getMyPastEntries(id, session.userId, date)")
    expect(PAGE).toContain("const myPastAll = step === 'jour' ? myPastRead : { last: null, bodies: [] }")
    expect(PAGE).toContain('const myPast = writing ? myPastAll : { last: null, bodies: [] }')
    expect(PAGE).toContain('const templates = writing ? templatesAll : []')
    expect(PAGE).toContain("x.status !== 'done' && (access.costs || access.tasks || x.assigned_to === session.userId || x.assigned_to === null)")
    expect(PAGE).toContain('<DayEntryFields')
    expect(PAGE).not.toContain('defaultValue={mine?.body')
    // النموذج نفسه وزرّه كما كانا
    expect(PAGE).toContain('<form action={saveReportDayAction} className="grid gap-4">')
  })

  it('النصوص باللغتين، بلا أرقام، والمشاكل المعروفة بنفس العدد', () => {
    const a = ar.chantier.dayChips
    const f = fr.chantier.dayChips
    expect(Object.keys(a).sort()).toEqual(Object.keys(f).sort())
    expect(a.issueIdeas.length).toBe(f.issueIdeas.length)
    expect(a.issueIdeas.length).toBeGreaterThanOrEqual(6)
    for (const text of [a.tap, a.last, a.tasks, a.phase, a.past, ...a.issueIdeas, ar.chantier.myEntryHint]) expect(/[0-9٠-٩]/.test(text), text).toBe(false)
    for (const idea of a.issueIdeas) expect(idea.length, idea).toBeLessThanOrEqual(MAX_CHIP)
  })
})
