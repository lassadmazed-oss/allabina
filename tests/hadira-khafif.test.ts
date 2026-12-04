import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parentOf } from '@/lib/back'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * صفحة الحضيرة خفيفة (04/12/2026، «باهي كمّل خفّف صفحة الحضيرة»): كانت أثقل صفحة يحلّها كلّ يوم — 44 فورم
 * و207 خانة (كلّ مهمّة بأزرارها وقائمة الفريق، كلّ مرحلة بخانتها، كلّ حساب ممكن يتزاد بقائمة الصفات).
 * توّا الصفحة تقرا برك، وكلّ نموذج في شاشتو والنتيجة فوق.
 */

const read = (p: string) => readFileSync(p, 'utf8')
const SITE = 'app/[locale]/admin/chantiers/[id]'
const PAGE = read(`${SITE}/page.tsx`)
const TASK = read(`${SITE}/taches/[task]/page.tsx`)
const NEW = read(`${SITE}/taches/nouvelle/page.tsx`)
const PHASES = read(`${SITE}/etapes/page.tsx`)
const TEAM = read(`${SITE}/equipe/page.tsx`)
const ACTIONS = read('lib/actions/sites.ts')
const block = (name: string) => {
  const from = ACTIONS.indexOf(`export async function ${name}(`)
  return ACTIONS.slice(from, ACTIONS.indexOf('\n}\n', from))
}

describe('صفحة الحضيرة تقرا برك', () => {
  it('فورم وحيد باقي: «تقرير يوم آخر» — ولا عملية من عمليات الحضيرة', () => {
    expect(PAGE.match(/<form/g)?.length).toBe(1)
    expect(PAGE).toContain('<input id="other-day" name="jour"')
    expect(PAGE).not.toContain("from '@/lib/actions/sites'")
    expect(PAGE).not.toMatch(/<select|<textarea/)
  })

  it('ما تقراش حسابات الحضائر الكلّ (كانت للزيادة في الفريق)', () => {
    expect(PAGE).not.toContain('getSiteStaff')
    expect(PAGE).not.toContain('candidates')
  })

  it('المهمّة سطر يفتح شاشتها، و«مهمّة جديدة»، «بدّل التقدّم»، «نظّم الفريق» أزرار لشاشاتهم حسب الصلاحية', () => {
    expect(PAGE).toContain('<Link href={`${page}/taches/${task.id}`}')
    expect(PAGE).toMatch(/\{access\.tasks && \(\s*<div className="mt-4 border-t border-line pt-4">\s*<Link id="task-new" href=\{`\$\{page\}\/taches\/nouvelle`\}/)
    expect(PAGE).toMatch(/\{access\.tasks && \(\s*<div className="mt-4 border-t border-line pt-4">\s*<Link id="phases-edit" href=\{`\$\{page\}\/etapes`\}/)
    expect(PAGE).toMatch(/\{access\.team && \(\s*<div className="mt-4 border-t border-line pt-4">\s*<Link id="team-edit" href=\{`\$\{page\}\/equipe`\}/)
  })

  it('الأقسام والروابط اللي تجي من برّا مازالت: #taches #etapes #equipe #rapports', () => {
    for (const id of ['taches', 'etapes', 'equipe', 'rapports']) expect(PAGE).toContain(`id="${id}"`)
  })
})

describe('شاشة المهمّة', () => {
  it('لمن يدخل الحضيرة برك، والمهمّة من هذه الحضيرة', () => {
    expect(TASK).toContain("await requireStaff(locale, 'sites.work')")
    expect(TASK).toContain('if (!access) notFound()')
    expect(TASK).toContain('getTask(id, taskId)')
    expect(read('lib/site-queries.ts')).toContain(".eq('project_id', projectId).eq('id', taskId).maybeSingle()")
  })

  it('نفس الصلاحيات اللي كانت في السطر: بديت / كملت، رجّعها، المكلَّف والأجل، التنحية', () => {
    expect(TASK).toContain('const canAct = access.costs || access.tasks || task.assigned_to === session.userId || task.assigned_to === null')
    expect(TASK).toContain('{canAct && !isDone && (')
    expect(TASK).toContain('{access.costs && isDone && (')
    expect(TASK).toContain('{access.tasks && !isDone && (')
    expect(TASK).toContain('<input type="hidden" name="to" value="doing" />')
    expect(TASK).toContain('<input type="hidden" name="to" value="done" />')
    expect(TASK).toContain('<input type="hidden" name="to" value="todo" />')
  })

  it('التنحية ما تصيرش بضغطة غالطة: تتفتح، تتشرح، ومن بعد «أكّد»', () => {
    expect(TASK).toMatch(/<details id="task-remove"[\s\S]*<form action=\{deleteSiteTaskAction\}[\s\S]*\{c\.removeTaskHint\}[\s\S]*\{c\.removeTaskConfirm\}/)
  })
})

describe('الشاشات الأخرى: نفس الصلاحيات اللي كانت', () => {
  it('«مهمّة جديدة» و«بدّل التقدّم» لمن يوزّع المهامّ في هذه الحضيرة', () => {
    for (const src of [NEW, PHASES]) {
      expect(src).toContain("await requireStaff(locale, 'sites.tasks')")
      expect(src).toContain('if (!access?.tasks) notFound()')
    }
    expect(NEW).toContain('<form action={loadPhaseTasksAction}')
    expect(NEW).toContain('<form action={saveSiteTaskAction}')
    expect(PHASES).toContain('<form action={setPhaseProgressAction}')
  })

  it('«نظّم الفريق» لمن يكوّن فرق الحضائر', () => {
    expect(TEAM).toContain("await requireStaff(locale, 'sites.team')")
    expect(TEAM).toContain('if (!access?.team) notFound()')
    expect(TEAM).toContain('<form action={removeSiteMemberAction}>')
    expect(TEAM).toContain('action={addSiteMemberAction}')
    expect(TEAM).toContain('const candidates = staff.filter((u) => !members.some((m) => m.user_id === u.id))')
  })
})

describe('كلّ حفظ يرجع للشاشة اللي تبعث منها، والنتيجة فوق (بلا #قسم يهبّط تحت)', () => {
  it('بديت / كملت / المكلَّف ← شاشة المهمّة', () => {
    expect(block('setSiteTaskStatusAction')).toContain("redirect(withFlash(screen, 'ok', done ? 'task_done' : 'saved'))")
    expect(block('assignSiteTaskAction')).toContain("redirect(withFlash(screen, 'ok', 'saved'))")
    expect(ACTIONS).toContain('const taskScreen = (locale: Locale, projectId: string, taskId: string): string => `${base(locale)}/${projectId}/taches/${taskId}`')
  })

  it('مهمّة جديدة ← شاشتها؛ مهامّ المرحلة ← صفحة الحضيرة؛ الغلطة ← «مهمّة جديدة»', () => {
    const save = block('saveSiteTaskAction')
    expect(save).toContain(".select('id')")
    expect(save).toContain("redirect(withFlash(taskScreen(locale, projectId, data.id as string), 'ok', 'task_added'))")
    expect(save).toContain("redirect(withFlash(screen, 'err', 'task_title'))")
    const load = block('loadPhaseTasksAction')
    expect(load).toContain("redirect(withFlash(page, 'ok', rows.length > 0 ? 'tasks_loaded' : 'tasks_already'))")
    expect(load).toContain("redirect(withFlash(screen, 'err', 'not_found'))")
  })

  it('التنحية ← صفحة الحضيرة؛ المراحل ← شاشتها؛ الفريق ← شاشتو', () => {
    expect(block('deleteSiteTaskAction')).toContain("redirect(withFlash(page, 'ok', 'deleted'))")
    expect(block('setPhaseProgressAction')).toContain('const page = `${base(locale)}/${projectId}/etapes`')
    expect(block('addSiteMemberAction')).toContain('const page = `${base(locale)}/${projectId}/equipe`')
    expect(block('removeSiteMemberAction')).toContain('const page = `${base(locale)}/${projectId}/equipe`')
  })

  it('ولا عملية من هاذم ترجع بـ#taches ولا #etapes ولا #equipe', () => {
    for (const name of ['saveSiteTaskAction', 'assignSiteTaskAction', 'loadPhaseTasksAction', 'deleteSiteTaskAction', 'setSiteTaskStatusAction', 'setPhaseProgressAction', 'addSiteMemberAction', 'removeSiteMemberAction'])
      expect(block(name), name).not.toMatch(/#(taches|etapes|equipe)/)
  })
})

describe('السهم والكلمات', () => {
  it('السهم من شاشة المهمّة يرجع لصفحة الحضيرة («taches» موش صفحة)', () => {
    expect(parentOf('/ar/admin/chantiers/p1/taches/t1')).toBe('/ar/admin/chantiers/p1')
    expect(parentOf('/ar/admin/chantiers/p1/taches/nouvelle')).toBe('/ar/admin/chantiers/p1')
    expect(parentOf('/fr/admin/chantiers/p1/etapes')).toBe('/fr/admin/chantiers/p1')
    expect(parentOf('/ar/admin/chantiers/p1/equipe')).toBe('/ar/admin/chantiers/p1')
  })

  it('الكلمات الجديدة بالعربي والفرنسي', () => {
    for (const key of ['doneAt', 'removeTask', 'removeTaskHint', 'removeTaskConfirm', 'phasesEdit', 'phasesScreen', 'teamEdit', 'teamAdd', 'teamAddHint', 'noCandidates'] as const) {
      expect(ar.chantier[key], key).toBeTruthy()
      expect(fr.chantier[key], key).toBeTruthy()
    }
    expect(ar.chantier.tasksHint).not.toContain('«بديت»')
  })
})
