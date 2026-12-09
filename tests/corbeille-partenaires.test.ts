import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PERMISSIONS, ROLE_MATRIX } from '@/lib/rbac'
import { RIGHTS_GROUPS } from '@/lib/rights'

/**
 * سلّة الشركاء والمسح النهائي (09/12/2026، Saif: «نحب accès باش نفسخ الشركاء … فما حوايج دي تيست … باش نفسخو لي كونت»).
 */

const read = (path: string) => readFileSync(path, 'utf8')
const SQL = read('supabase/migrations/20270413090000_corbeille_partenaires.sql')
const fnBody = (name: string) => SQL.slice(SQL.indexOf(`create or replace function ${name}(`), SQL.indexOf('$$;', SQL.indexOf(`create or replace function ${name}(`) + 40))
const ACTIONS = read('lib/actions/corbeille.ts')
const action = (name: string) => ACTIONS.slice(ACTIONS.indexOf(`export async function ${name}(`), ACTIONS.indexOf('\n}\n', ACTIONS.indexOf(`export async function ${name}(`)))
const PICK = read('app/[locale]/admin/fournisseurs/supprimer/page.tsx')
const PURGE = read('app/[locale]/admin/corbeille/partenaires/page.tsx')
const TRASH = read('app/[locale]/admin/corbeille/page.tsx')

describe('العلامة', () => {
  it('suppliers.delete: المدير العامّ برك، والإدارة تعطيها لشكون تحبّ', () => {
    expect(PERMISSIONS).toContain('suppliers.delete')
    expect(ROLE_MATRIX.super_admin).toContain('suppliers.delete')
    expect(ROLE_MATRIX.admin).not.toContain('suppliers.delete')
    expect(SQL).toContain("('super_admin', 'suppliers.delete')")
    expect(RIGHTS_GROUPS.find((g) => g.key === 'partners')?.codes).toContain('suppliers.delete')
  })
})

describe('السلّة', () => {
  it('يتخبّى («موقوف»)، وحالتو تتحفظ باش «رجّع» يرجّعها، بلا إشعار وبلا منشور', () => {
    const trash = fnBody('trash_supplier')
    expect(trash).toContain("set_config('labina.quiet', 'on', true)")
    expect(trash).toContain("trash_status = s.status")
    expect(trash).toContain("status = case when s.status = 'rejected' then s.status else 'suspended' end")
    expect(trash).toContain("delete from social_posts where supplier_id = p_supplier and status in ('pending', 'scheduled');")
    expect(fnBody('restore_supplier')).toContain('status = coalesce(s.trash_status, s.status), trash_status = null')
    expect(fnBody('on_supplier_partner_event')).toContain("coalesce(current_setting('labina.quiet', true), '') <> 'on'")
    expect(fnBody('social_post_from_supplier')).toContain("coalesce(current_setting('labina.quiet', true), '') <> 'on'")
  })

  it('لوحة الشركاء تخبّي اللي في السلّة', () => {
    expect(read('components/admin/areas/partners/data.ts')).toContain('!trashed.has(r.supplier_id)')
  })
})

describe('الحراس', () => {
  it('فواتير الباكات والأسوام: المسح يعدّي في وضع المسح النهائي برك، والباقي كيما كان', () => {
    for (const fn of ['pack_invoices_guard', 'material_prices_guard']) {
      expect(fnBody(fn), fn).toContain("if coalesce(current_setting('labina.purge', true), '') = 'on' then\n      return old;")
    }
    expect(fnBody('pack_invoices_guard')).toContain("raise exception 'pack_invoices: no delete — cancel it with a reason';")
    expect(fnBody('material_prices_guard')).toContain("raise exception 'material_prices: no delete — price history is kept';")
  })
})

describe('المسح النهائي', () => {
  const purge = fnBody('purge_supplier')
  it('من السلّة برك، ويرفض المربوط بديفي ولّا مشروع', () => {
    expect(purge).toContain("raise exception 'supplier is not in the trash';")
    expect(purge).toContain("raise exception 'supplier is tied to a project or an estimate';")
    const print = fnBody('partner_footprint')
    for (const t of ['purchase_orders', 'supplier_quotes', 'actual_expenses', 'architect_missions', 'purchase_request_suppliers', 'estimate_item_materials', 'metre_choices', "cp.status = 'sent'"]) {
      expect(print, t).toContain(t)
    }
  })
  it('الفواتير والاشتراكات والأسوام قبل الشركة، والإشعارات تتقرا', () => {
    expect(purge.indexOf('delete from pack_invoices')).toBeLessThan(purge.indexOf('delete from partner_subscriptions'))
    expect(purge.indexOf('delete from partner_subscriptions')).toBeLessThan(purge.indexOf('delete from suppliers where id = p_supplier'))
    expect(purge).toContain("link like '%/fournisseurs/' || p_supplier::text || '%'")
  })
})

describe('العمليات والشاشات', () => {
  it('الثلاثة لمن عندو suppliers.delete؛ المسح بعد التأكيد', () => {
    for (const name of ['trashPartnersAction', 'restorePartnersAction', 'purgePartnersAction']) {
      expect(action(name), name).toContain("await requireStaff(locale, 'suppliers.delete')")
    }
    expect(action('purgePartnersAction')).toContain("if (str(form, 'confirm') !== 'yes')")
    expect(PICK).toContain("await requireStaff(locale, 'suppliers.delete')")
    expect(PURGE).toContain("await requireStaff(locale, 'suppliers.delete')")
  })

  it('حساب الدخول: يتسكّر كان حساب شريك برك؛ العادي والفريق يقعدو', () => {
    expect(ACTIONS).toContain("user?.kind === 'supplier' && codes.every((c) => c === 'fournisseur')")
    expect(ACTIONS).toContain('`deleted-${userId}@partenaire.labina.invalid`')
  })

  it('«المحذوفات»: الشركاء لمن عندو suppliers.delete، والقائمة فيها المدخل', () => {
    expect(TRASH).toContain("const canPartners = session.permissions.has('suppliers.delete')")
    expect(read('lib/admin-nav.ts')).toContain("has('suppliers.delete') && !items.some((i) => i.href === `${base}/corbeille`)")
  })

  it('الشاشة تبعث للمسح كان اللي موش مربوطين برك', () => {
    expect(PURGE).toContain('const ready = chosen.filter((p) => !isBlocked(prints.get(p.id)))')
    expect(PURGE).toContain('{ready.map((p) => (')
  })
})
