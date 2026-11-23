import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { SPECIALTIES, TRADES } from '@/lib/partners'

/**
 * شركات «المثال» (content/exemples، 21 و23/11/2026): مزوّدون ومعماريون من صنعنا، بصور مولَّدة
 * وأسوام من عندنا، ليفهم الحريف والشريك كيف تظهر الشركة وسلعتها وأعمالها. الخطر الوحيد أن
 * تُحسب شركة حقيقية — هذه الاختبارات تحرس العلامة التي تمنع ذلك.
 */

type Example = {
  slug: string
  /** رقم ← logos/<n>.webp؛ نصّ ← مسار داخل content/exemples */
  logo: number | string
  trade: string
  gov: string
  company: string
  presentation: string
  banner?: string
  specialties?: string[]
  experience?: number
  designs?: string[]
  account?: { email: string; contact: string }
  articles: { img: number; cat: string; name: string; price: number; desc: string }[]
  photos?: { img: number; caption: string }[]
}

const ROOT = join('content', 'exemples')
const examples: Example[] = JSON.parse(readFileSync(join(ROOT, 'exemples.json'), 'utf8'))
const seed = readFileSync('scripts/seed-examples.mjs', 'utf8')
const DISCLAIMERS = ['شركة مثال من صنع اللَّبنة، ليست شركة حقيقية.', 'مكتب مثال من صنع اللَّبنة، ليس مكتباً حقيقياً.']
const logoFile = (logo: number | string) => (typeof logo === 'number' ? join(ROOT, 'logos', `${logo}.webp`) : join(ROOT, `${logo}.webp`))
// أصناف الكاتالوج تُبذر في هذين الترحيلين
const migrations = ['20261122100000_catalogue_choix.sql', '20261201090000_faience.sql'].map((f) => readFileSync(join('supabase', 'migrations', f), 'utf8')).join('\n')

describe('شركات المثال لا تُحسب شركات حقيقية', () => {
  it('كلّ اسم ينتهي بـ«(مثال)»، وكلّ تقديم يبدأ بأنّها ليست شركة حقيقية', () => {
    expect(examples.length).toBeGreaterThanOrEqual(20)
    for (const e of examples) {
      expect(e.company.endsWith('(مثال)'), e.slug).toBe(true)
      expect(DISCLAIMERS.some((d) => e.presentation.startsWith(d)), e.slug).toBe(true)
      for (const p of e.photos ?? []) expect(p.caption.endsWith('(مثال)'), `${e.slug}: ${p.caption}`).toBe(true)
    }
    expect(new Set(examples.map((e) => e.company)).size).toBe(examples.length)
  })

  it('السكربت يرفض اسماً بلا العلامة، ويحمّل بهاتف أصفار', () => {
    expect(seed.includes('if (!c.company.endsWith(MARK) || !DISCLAIMERS.some((d) => c.presentation.startsWith(d))) throw')).toBe(true)
    for (const d of DISCLAIMERS) expect(seed.includes(d), d).toBe(true)
    expect(seed.includes("phone: '00000000'")).toBe(true)
  })

  it('لا رقم هاتف ولا رابط في المحتوى، والبريد الوحيد حساب تجربة', () => {
    const text = JSON.stringify(examples)
    expect(/\d{2}[ .]?\d{3}[ .]?\d{3}/.test(text)).toBe(false)
    expect(/https?:|www\./.test(text)).toBe(false)
    for (const mail of text.match(/[\w.+-]+@[\w.-]+/g) ?? []) expect(mail.endsWith('@labina.test'), mail).toBe(true)
  })
})

describe('حسابات التجربة للمعماريين المثال', () => {
  it('على القاعدة المحلّية وحدها، بكلمة سرّ التجربة: لا حساب دخول يُنشأ من هنا على قاعدة حقيقية', () => {
    // على قاعدة حقيقية demoPassword فارغة ← ensureAccount لا تُنادى
    expect(seed.includes("const demoPassword = local ? (process.env.DEMO_PASSWORD ?? '') : ''")).toBe(true)
    expect(seed.includes('if (c.account && demoPassword) await ensureAccount(c.account, row.id)')).toBe(true)
    expect(seed.includes('@labina\\.test$/.test(account.email)) throw')).toBe(true)
    // إنشاء حساب الدخول في مكان واحد: داخل ensureAccount
    expect((seed.match(/ensureAuthUser\(sb,/g) ?? []).length).toBe(1)
  })

  it('لكلّ معماري مثال حساب، ببريد ‎.test لا يتكرّر', () => {
    const withAccount = examples.filter((e) => e.account)
    expect(withAccount.length).toBeGreaterThanOrEqual(6)
    for (const e of withAccount) {
      expect(e.account!.email.endsWith('@labina.test'), e.slug).toBe(true)
      expect(['architecte', 'architecteinterieur'].includes(e.trade), e.slug).toBe(true)
    }
    expect(new Set(withAccount.map((e) => e.account!.email)).size).toBe(withAccount.length)
    // أزرار الدخول السريع (جهاز التطوير وحده) تعرف هذه الحسابات
    const dev = readFileSync('lib/dev-login.ts', 'utf8')
    for (const e of withAccount) expect(dev.includes(`'${e.account!.email}'`), e.account!.email).toBe(true)
  })
})

describe('المحتوى كامل وصالح', () => {
  it('لكلّ مهنة تبيع سلعة شركتان على الأقلّ', () => {
    const selling = ['materiaux', 'menuiserie', 'aluminium', 'vitrerie', 'peinture', 'revetement', 'eclairage', 'cuisine', 'sanitaire', 'mobilier', 'jardin']
    for (const trade of selling) {
      expect(examples.filter((e) => e.trade === trade).length, trade).toBeGreaterThanOrEqual(2)
    }
    for (const e of examples) expect((TRADES as readonly string[]).includes(e.trade), `${e.slug}: ${e.trade}`).toBe(true)
  })

  it('كلّ شركة تعرض ثلاث قطع أو صور على الأقلّ، بثمن موجب وصنف موجود', () => {
    for (const e of examples) {
      expect(e.articles.length + (e.photos?.length ?? 0), e.slug).toBeGreaterThanOrEqual(3)
      for (const a of e.articles) {
        expect(a.price, `${e.slug}: ${a.name}`).toBeGreaterThan(0)
        expect(migrations.includes(`'${a.cat}'`), `${e.slug}: صنف ${a.cat}`).toBe(true)
        expect(a.name.length).toBeGreaterThan(3)
      }
      expect(new Set(e.articles.map((a) => a.name)).size, e.slug).toBe(e.articles.length)
    }
  })

  it('كلّ صورة مذكورة موجودة: السلعة والأعمال والشعار', () => {
    for (const e of examples) {
      expect(existsSync(logoFile(e.logo)), `${e.slug}: logo`).toBe(true)
      for (const x of [...e.articles, ...(e.photos ?? [])]) {
        expect(existsSync(join(ROOT, e.slug, `${x.img}.webp`)), `${e.slug}/${x.img}`).toBe(true)
      }
    }
    expect(new Set(examples.map((e) => String(e.logo))).size).toBe(examples.length)
  })
})

describe('المعماريون المثال', () => {
  const architects = examples.filter((e) => e.trade === 'architecte')
  const interior = examples.filter((e) => e.trade === 'architecteinterieur')

  it('ثلاثة معماريين وثلاثة معماريين داخليين، بأعمالهم واختصاصاتهم', () => {
    expect(architects.length).toBeGreaterThanOrEqual(3)
    expect(interior.length).toBeGreaterThanOrEqual(3)
    for (const e of [...architects, ...interior]) {
      expect((e.photos ?? []).length, e.slug).toBeGreaterThanOrEqual(4)
      expect((e.specialties ?? []).length, e.slug).toBeGreaterThan(0)
      for (const sp of e.specialties ?? []) expect((SPECIALTIES as readonly string[]).includes(sp), `${e.slug}: ${sp}`).toBe(true)
      expect(e.experience ?? 0, e.slug).toBeGreaterThan(0)
    }
  })

  it('التصاميم للمعماري وحده، ونموذج لا يُنسب لمكتبين', () => {
    for (const e of interior) expect(e.designs ?? [], e.slug).toEqual([])
    const all = architects.flatMap((e) => e.designs ?? [])
    expect(all.length).toBeGreaterThan(0)
    expect(new Set(all).size).toBe(all.length)
    const models: { slug: string }[] = JSON.parse(readFileSync(join('content', 'modeles', 'models.json'), 'utf8'))
    for (const slug of all) expect(models.some((m) => m.slug === slug), slug).toBe(true)
    // لا يُؤخذ نموذج له معماري، و«--retirer» يرجع التصاميم بلا معماري
    expect(seed.includes("update({ architect_id: row.id }).in('slug', c.designs).is('architect_id', null)")).toBe(true)
    expect(seed.includes("update({ architect_id: null }).in('architect_id', ids)")).toBe(true)
  })
})

describe('شركة المثال لا تدخل في حسابات الباكات', () => {
  it('اشتراكها بثمن صفر، وبلا فاتورة', () => {
    expect(seed.includes("monthly_price: 0, status: 'active'")).toBe(true)
    expect(/subscribe_partner\(|from\('pack_invoices'\)/.test(seed)).toBe(false)
  })
})

describe('التحميل محروس', () => {
  it('محلّي افتراضاً؛ على قاعدة أخرى بطلب صريح فقط', () => {
    expect(seed.includes("if (!local && process.env.ALLOW_REMOTE_SEED !== '1')")).toBe(true)
  })

  it('«--retirer» يوقف ويؤرشف، ولا يمحو شريكاً ولا قطعة ولا صورة', () => {
    expect(/from\('(suppliers|partner_articles|partner_media|partner_subscriptions|house_models|users)'\)[^\n]*\.delete\(/.test(seed)).toBe(false)
    // المحو الوحيد: إشعارات «شريك جديد» التي يولّدها التحميل نفسه، لأسماء المثال وحدها
    expect((seed.match(/\.delete\(/g) ?? []).length).toBe(1)
    expect(seed.includes("from('notifications').delete().eq('kind', 'staff.partner_signup').in('payload->>name', names)")).toBe(true)
    expect(seed.includes("update({ status: 'suspended', banner_status: 'none' })")).toBe(true)
    expect(seed.includes("update({ status: 'archived' })")).toBe(true)
  })
})

describe('حسابات المعماريين المثال على قاعدة حقيقية (scripts/example-accounts.mjs)', () => {
  const src = readFileSync('scripts/example-accounts.mjs', 'utf8')

  it('الكلمة تظهر في نافذة وحدها: لا تُكتب في أيّ مخرَج', () => {
    for (const line of src.split('\n')) {
      if (/console\.(log|error)\(/.test(line)) expect(/secret|LABINA_TEMP/.test(line), line.trim()).toBe(false)
    }
    expect(src.includes('if (!windowed)')).toBe(true)
    // تمرّ في متغيّر بيئة العملية الفرعية وحدها
    expect(src.includes('LABINA_TEMP: secret')).toBe(true)
    expect(/writeFileSync|appendFileSync/.test(src)).toBe(false)
    // النافذة تُجرَّب قبل أن يتبدّل شيء
    expect(src.indexOf("showWindow('essai', true)")).toBeGreaterThan(-1)
    expect(src.indexOf("showWindow('essai', true)")).toBeLessThan(src.indexOf('auth.admin.createUser'))
  })

  it('بطلب صريح، ولحسابات ‎.test لشركات المثال وحدها', () => {
    expect(src.includes("process.env.ALLOW_REMOTE_SEED !== '1'")).toBe(true)
    expect(src.includes("@labina\\.test$/.test(e.account.email) || !e.company.endsWith('(مثال)')")).toBe(true)
    // بريد المكتب في ملفّه (صندوق الفريق) لا يُمسّ من هنا
    expect(/from\('suppliers'\)\.update\(\{[^}]*email/.test(src)).toBe(false)
  })

  it('طلب حريفٍ لمعماري مثال يصل الفريق: بريد المكتب على قاعدة حقيقية هو صندوق الفريق', () => {
    expect(seed.includes('if (!local && DIRECT_TRADES.includes(c.trade)) fields.email = TEAM_INBOX')).toBe(true)
    expect(seed.includes("const TEAM_INBOX = 'contact@allabina.site'")).toBe(true)
  })
})
