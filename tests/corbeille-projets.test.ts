import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PERMISSIONS, ROLE_MATRIX } from '@/lib/rbac'

/**
 * سلّة المشاريع والمسح النهائي (30/11/2026، صاحب المشروع على قائمة المشاريع: «نحب بوطون اللي نحب نفسخو … تجارب»؛ «سلّة +
 * مسح نهائي»؛ «تمسح مع الحظيرة بتاعه … نخليه هذاك ما يتمسش» — المشروع اللي نخدمو فيه بالحقّ).
 */

const read = (path: string) => readFileSync(path, 'utf8')
const SQL = read('supabase/migrations/20270307090000_corbeille_projets.sql')
const fnBody = (name: string) => SQL.slice(SQL.indexOf(`create or replace function ${name}(`), SQL.indexOf('end $$;', SQL.indexOf(`create or replace function ${name}(`)))
const ACTIONS = read('lib/actions/corbeille.ts')
const action = (name: string) => ACTIONS.slice(ACTIONS.indexOf(`export async function ${name}(`), ACTIONS.indexOf('\n}\n', ACTIONS.indexOf(`export async function ${name}(`)))
const BYPASS = "if tg_op = 'DELETE' and coalesce(current_setting('labina.purge', true), '') = 'on' then\n    return old;\n  end if;"

describe('العلامة', () => {
  it('projects.delete: المدير العامّ برك، والإدارة تعطيها لشكون تحبّ', () => {
    expect(PERMISSIONS).toContain('projects.delete')
    expect(ROLE_MATRIX.super_admin).toContain('projects.delete')
    expect(ROLE_MATRIX.admin).not.toContain('projects.delete')
    expect(SQL).toContain("('super_admin', 'projects.delete')")
  })
})

describe('السلّة', () => {
  it('المشروع «جارٍ» ما يتحطّش في السلّة (المشروع اللي نخدمو فيه بالحقّ)', () => {
    expect(fnBody('trash_project')).toContain("if p.status = 'active' then\n    raise exception 'project is active';")
  })

  it('يتخبّى ويولّي «مؤرشف»، وحالتو تتحفظ باش «رجّع» يرجّعها', () => {
    expect(fnBody('trash_project')).toContain("update projects set deleted_at = now(), deleted_by = p_actor, trash_status = p.status, status = 'archived' where id = p_project;")
    expect(fnBody('restore_project')).toContain("status = coalesce(p.trash_status, 'study'), trash_status = null")
  })

  it('اللي يستنّى في «المنشورات» يتنحّى، والقصّة المنشورة ترجع مسودّة', () => {
    const trash = fnBody('trash_project')
    expect(trash).toContain("where status in ('pending', 'scheduled')")
    expect(trash).toContain('or story_project_id = p_project')
    expect(trash).toContain("update success_stories set status = 'draft', published_at = null where project_id = p_project and status = 'published';")
  })
})

describe('الحراس: المسح النهائي يعدّي برك', () => {
  it('ثمانية حراس، كلّ واحد بسطر labina.purge في الأوّل، والباقي كيما كان', () => {
    for (const fn of ['money_guard', 'project_budgets_guard', 'purchase_order_items_guard', 'purchase_request_lines_guard', 'site_advance_requests_guard', 'site_report_frozen', 'supplier_quote_items_guard']) {
      const body = fnBody(fn)
      expect(body, fn).toContain(BYPASS)
    }
    expect(fnBody('money_guard')).toContain("raise exception '%: no delete — cancel it with a reason', tg_table_name;")
    expect(fnBody('site_report_frozen')).toContain("raise exception 'site_reports: a validated report is frozen';")
    expect(fnBody('site_transport_cost_gone')).toContain("if coalesce(current_setting('labina.purge', true), '') = 'on' then\n    return old;")
  })
})

describe('المسح النهائي', () => {
  const purge = fnBody('purge_project')

  it('من السلّة برك، وفي وضع «المسح النهائي»', () => {
    expect(purge).toContain("raise exception 'project is not in the trash';")
    expect(purge).toContain("perform set_config('labina.purge', 'on', true);")
  })

  it('الحضيرة كلّها: التقارير قبل الخدّامة والمصاريف، والعهدة، والتصاور', () => {
    const order = ['delete from site_report_costs', 'delete from site_reports', 'delete from site_worker_payments', 'delete from site_advances', 'delete from site_workers', 'delete from site_media']
    let at = -1
    for (const step of order) {
      const next = purge.indexOf(step)
      expect(next, step).toBeGreaterThan(at)
      at = next
    }
  })

  it('الفلوس والشراءات بالترتيب اللي تسمح بيه القاعدة', () => {
    const order = ['delete from project_documents', 'delete from actual_expenses', 'delete from payments', 'delete from invoices', 'delete from deliveries', 'delete from purchase_orders', 'delete from purchase_requests', 'delete from project_budgets']
    let at = -1
    for (const step of order) {
      const next = purge.indexOf(step)
      expect(next, step).toBeGreaterThan(at)
      at = next
    }
  })

  it('الديفيات وعروضها، والمطلب يقعد بلا مشروع', () => {
    expect(purge).toContain('delete from client_offers where version_id = any (v_versions);')
    expect(purge.indexOf('delete from estimate_versions')).toBeGreaterThan(purge.indexOf('delete from project_budgets'))
    expect(purge).toContain('update housing_requests set project_id = null where project_id = p_project;')
    expect(purge).not.toContain('delete from housing_requests')
    expect(purge).not.toContain('delete from suppliers')
    expect(purge).not.toContain('audit_logs')
  })

  it('يرجّع روابط الملفّات (الموقع يمسحها من التخزين)', () => {
    expect(purge).toContain("'project_files', to_jsonb(v_files)")
    expect(action('purgeProjectAction')).toContain("removeStored('project', p)")
    expect(action('purgeProjectAction')).toContain('sb().storage.from(VIDEO_BUCKET).remove(done.videos)')
  })
})

describe('العمليات والشاشات', () => {
  it('الثلاثة لمن عندو projects.delete؛ المسح بعد التأكيد', () => {
    for (const name of ['trashProjectAction', 'restoreProjectAction', 'purgeProjectAction']) expect(action(name), name).toContain("requireStaff(locale, 'projects.delete')")
    expect(action('purgeProjectAction')).toContain("if (str(form, 'confirm') !== 'yes')")
    expect(action('trashProjectAction')).toContain("m.includes('active') ? 'project_active_trash'")
  })

  it('القائمة: اللي في السلّة يتخبّى، و«احذف» موش للمشروع «جارٍ»', () => {
    // V4 (agent 3): the list reads in components/admin/projects/queries.ts; «احذف» lives on the project file (its trash bar)
    const list = read('components/admin/projects/queries.ts')
    expect(list).toContain(".select(COLUMNS, { count: 'exact' }).is('deleted_at', null)")
    expect(list).toContain(".select('id', { count: 'exact', head: true }).is('deleted_at', null)")
    const file = read('app/[locale]/admin/projets/[id]/page.tsx')
    // V4 (agent 3): in the bin → the trash bar; otherwise «احذف…» in the "more" sheet, never for an "active" project
    expect(file).toContain("const canTrash = has('projects.delete') && !deletedAt && status !== 'active'")
    expect(file).toContain("{deletedAt ? <TrashBar kind=\"project\" id={id} deletedAt={deletedAt} canDelete={has('projects.delete')}")
    expect(file).toContain("const trashing = !editing && has('projects.delete') && sp.supprimer === '1'")
  })

  it('شاشة التأكيد تقول شنوّة مربوط، والمشروع «جارٍ» بلا زرّ', () => {
    // V4 (agent 3): the confirmation opens in the file's sheet; the old address checks the permission, then opens it
    const page = read('app/[locale]/admin/projets/[id]/supprimer/page.tsx')
    expect(page).toContain("await requireStaff(locale, 'projects.delete')")
    expect(page).toContain('redirect(`/${locale}/admin/projets/${id}?supprimer=1`)')
    const sheet = read('components/admin/projects/TrashProject.tsx')
    expect(sheet).toContain('<ProjectFootprint footprint={footprint} t={t} />')
    expect(sheet).toContain("const active = project.status === 'active'")
    expect(sheet).toContain('<form action={trashProjectAction}')
  })

  it('«المحذوفات»: المشاريع لمن عندو projects.delete، والحرفاء لمن عندو citizens.delete', () => {
    const trash = read('app/[locale]/admin/corbeille/page.tsx')
    expect(trash).toContain("const canProjects = session.permissions.has('projects.delete')")
    // + الشركاء (09/12/2026، suppliers.delete)
    expect(trash).toContain('if (!canClients && !canProjects && !canPartners) redirect(`/${locale}/interdit`)')
    expect(read('app/[locale]/admin/corbeille/projet/[id]/page.tsx')).toContain("if (!p || !p.deleted_at) notFound()")
  })

  it('«كشف الحساب» ما يقترحش مشروع في السلّة', () => {
    expect(read('lib/site-day-queries.ts')).toContain(".in('id', ids).is('deleted_at', null)")
  })
})

describe('المسح النهائي ما يطيحش على جدول جديد (09/12/2026، تجربة كلّ البوطونات)', () => {
  // «امسح نهائيًا» كان يرجّع «تعذّرت العملية» لمشروع فيه دفعة حريف: client_payments وsite_handovers جاو بعد الدالّة
  const DIR = 'supabase/migrations'
  const FILES = readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort()
  const newest = FILES.filter((f) => read(`${DIR}/${f}`).includes('create or replace function purge_project(')).pop() ?? ''
  const sql = read(`${DIR}/${newest}`)
  const purge = sql.slice(sql.indexOf('create or replace function purge_project('), sql.indexOf('end $$;', sql.indexOf('create or replace function purge_project(')))
  const KEY = 'references projects (id) on delete restrict'
  const blocking = new Set<string>()
  for (const f of FILES) {
    const text = read(`${DIR}/${f}`)
    for (let i = text.indexOf(KEY); i >= 0; i = text.indexOf(KEY, i + 1)) {
      const table = [...text.slice(0, i).matchAll(/(?:create table(?: if not exists)?|alter table(?: if exists)?)\s+(?:public\.)?(\w+)/g)].pop()?.[1]
      if (table) blocking.add(table)
    }
  }

  it('آخر نسخة من الدالّة هي اللي فيها دفعات الحريف والتسليم', () => {
    // 20270415150000 (09/12/2026): the same function, the transports before the reports' costs
    expect(newest).toBe('20270415150000_purge_project_transports.sql')
    expect(blocking.has('client_payments')).toBe(true)
    expect(blocking.has('site_handovers')).toBe(true)
  })

  it('كلّ جدول يشدّ في المشروع بلا مسح يتمسح قبل المشروع', () => {
    const end = purge.indexOf('delete from projects where id = p_project;')
    expect(end).toBeGreaterThan(0)
    for (const table of blocking) {
      const at = purge.indexOf(`delete from ${table} `)
      expect(at, table).toBeGreaterThan(0)
      expect(at, table).toBeLessThan(end)
    }
  })

  it('دفعات الحريف قبل الأقساط، والتسليم مع الحضيرة', () => {
    expect(purge.indexOf('delete from client_payments')).toBeLessThan(purge.indexOf('delete from project_installments'))
    expect(purge.indexOf('delete from site_handovers')).toBeLessThan(purge.indexOf('delete from site_media'))
  })
})

describe('المسح النهائي، آخر نسخة من الدالّة (09/12/2026)', () => {
  // the newest migration that writes purge_project is the one the database runs
  const files = readdirSync('supabase/migrations').filter((f) => f.endsWith('.sql')).sort()
  const latest = [...files].reverse().find((f) => read(`supabase/migrations/${f}`).includes('create or replace function purge_project('))
  const body = latest ? read(`supabase/migrations/${latest}`) : ''

  it('a «done» transport must keep its cost (site_transports_check2): the transports go before the reports’ costs', () => {
    expect(latest).toBe('20270415150000_purge_project_transports.sql')
    const transports = body.indexOf('delete from site_transports where project_id = p_project;')
    expect(transports).toBeGreaterThan(-1)
    expect(transports).toBeLessThan(body.indexOf('delete from site_report_costs where report_id = any (v_reports);'))
    // the payments fix of 20270414150000 is still there
    expect(body).toContain('delete from client_payments where project_id = p_project;')
    expect(body).toContain('delete from site_handovers where project_id = p_project;')
  })

  it('its notifications are marked read: the site, the project, and the montage (staff.story_media)', () => {
    for (const page of ['chantiers', 'projets', 'montage']) expect(body, page).toContain(`link like '/admin/${page}/' || p_project::text || '%'`)
  })

  it('and those linking to its own items, by the ids the function collects: metres, quotes, purchases, orders', () => {
    expect(body).toContain("select coalesce(array_agg(id), '{}') into v_metres from metres where project_id = p_project;")
    expect(body.indexOf('into v_metres')).toBeLessThan(body.indexOf('delete from metres where project_id = p_project;'))
    for (const [page, ids] of [['metres', 'v_metres::text[]'], ['devis', '(v_versions || v_estimates)::text[]'], ['achats', 'v_preqs::text[]'], ['commandes', 'v_orders::text[]']])
      expect(body, page).toContain(`(split_part(link, '/', 3) = '${page}' and left(split_part(link, '/', 4), 36) = any (${ids}))`)
  })
})
