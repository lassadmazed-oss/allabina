import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** كونتوات المنتوجات متاع الإدارة (سيف، 22/12/2026): بلا حدّ، بلا باك، والمنتوجات برك */
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8').replace(/\r\n/g, '\n')
const SQL = read('supabase/migrations/20270510090000_comptes_produits.sql')

const walk = (dir: string): string[] =>
  readdirSync(join(process.cwd(), dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]))

describe('كونتوات المنتوجات', () => {
  it('الكونت مسكّر على كلّ شيء إلّا المنتوجات: القاعدة في requireSupplier', () => {
    expect(read('lib/auth.ts')).toContain('if (session.house && !options.house) redirect(`/${locale}/fournisseur/articles`)')
    const open = [...walk('app'), ...walk('lib')].filter((f) => /\.tsx?$/.test(f) && read(f).includes('requireSupplier(locale, { house: true })')).sort()
    expect(open).toEqual([
      'app/[locale]/fournisseur/(portal)/articles/[id]/page.tsx',
      'app/[locale]/fournisseur/(portal)/articles/nouvelle/page.tsx',
      'app/[locale]/fournisseur/(portal)/articles/page.tsx',
      'app/[locale]/fournisseur/(portal)/layout.tsx',
      'lib/actions/articles.ts',
      'lib/actions/esp-partenaire.ts',
    ])
  })

  it('بلا حدّ وبلا باك: الحدود NULL (= بلا حدّ) لشركة الإدارة، وشركة وحدة برك', () => {
    for (const col of ['max_photos', 'max_articles', 'max_article_photos']) expect(SQL).toContain(`case when not s.is_house then p.${col} end as ${col}`)
    expect(SQL).toContain('create unique index if not exists suppliers_one_house on suppliers (is_house) where is_house')
  })

  it('موش شريك: ما يبانش في الدليل ولا في منشور «شريك جديد» ولا في قوائم الفريق', () => {
    expect(read('lib/partner-queries.ts').match(/\.eq\('is_house', false\)/g)?.length).toBe(3)
    expect(SQL).toContain('and not new.is_house')
    for (const f of ['lib/need-sourcing-queries.ts', 'lib/site-day-queries.ts', 'lib/tache-queries.ts', 'lib/opening-queries.ts', 'lib/partner-trash.ts', 'lib/emails.ts']) expect(read(f), f).toContain(".eq('is_house', false)")
  })

  it('المصادقة على برشا مع بعضهم: اللي يستنّى برك، موش شركتو هو، وسطر في السجلّ لكلّ منتوج', () => {
    const src = read('lib/actions/articles.ts')
    const at = src.indexOf('export async function publishArticlesAction(')
    const body = src.slice(at, src.indexOf('\n}\n', at))
    expect(body).toContain("requireStaff(locale, 'suppliers.content')")
    expect(body).toContain(".eq('status', 'pending')")
    expect(body).toContain("query.neq('supplier_id', actor.supplierId)")
    expect(body).toContain('await auditMany(')
  })

  it('عضو من الفريق بنفس حسابو: دورو يقعد، وكي يخرج من الفريق الباب يتسكّر', () => {
    const actions = read('lib/actions/house-accounts.ts')
    const body = actions.slice(actions.indexOf('export async function setTeamProductsAction('))
    expect(body).toContain("requireStaff(locale, 'users.manage')")
    expect(body).toContain('if (userId === actor.userId)')
    // يهبّط من الإدارة: لا دور مزوّد، ولا رفض للّي عندو شركتو
    expect(body.slice(0, body.indexOf('\n}\n'))).not.toContain("'fournisseur'")
    expect(read('lib/auth.ts')).toContain("if (session.house && session.kind === 'staff') redirect(`/${locale}/admin/produits`)")
    // كلمة سرّ وتوقيف: كونتوات المنتوجات وحدها، موش حساب عضو من الفريق
    expect(actions).toContain("return user?.kind === 'supplier' ? user.status : null")
    const team = read('lib/actions/team.ts')
    expect(team.slice(team.indexOf('export async function closeAdminAction('))).toContain('await closeTeamProducts(userId)')
  })

  it('منتوجات «اللَّبنة» من الإدارة: معرّف الشركة من الخادم، وكلّ جديد يستنّى المصادقة من واحد آخر', () => {
    const src = read('lib/actions/team-products.ts')
    const actions = src.split('export async function ').slice(1)
    expect(actions).toHaveLength(5)
    for (const body of actions) expect(body).toContain('await requireHouseTeam(locale)')
    expect(src).not.toMatch(/str\(form, '(supplier_id|house_id)'\)/)
    expect(src).toContain("status: 'pending', supplier_id: houseId, entered_by: session.userId")
    expect(read('lib/actions/articles.ts')).toContain("if (article.entered_by === actor.userId) redirect(withFlash(page, 'err', 'own_product'))")
  })

  it('كلمة السرّ الجديدة تخرّج القديم، وما تتكتبش في السجلّ', () => {
    const actions = read('lib/actions/house-accounts.ts')
    expect(actions).toContain("rpc('end_house_sessions', { p_user: userId })")
    expect(actions).not.toMatch(/audit\([^\n]*password[:,]/)
    expect(SQL).toContain('exists (select 1 from house_members m where m.user_id = p_user)')
    // المخطّط v1 في الموقع: حتّى اسم مربوط بـ public
    expect(SQL).not.toMatch(/public\.\w/)
  })
})
