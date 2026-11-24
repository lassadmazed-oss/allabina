import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { TRADE_ICONS } from '@/lib/catalogue'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'
import { DIRECT_CONTACT_TRADES, TRADES, getsClientPhone, packAudience, partnerSpaceOf } from '@/lib/partners'

/**
 * مهن جديدة في دليل الشركاء (24/11/2026) — «زيد لي زارتيكل هكوما اللي ديجا افيشيو كعملتهم لك انا
 * بالفير، كيما دي زارتيكل اخرين زيدهم» (صاحب المشروع، مع قائمة elbatima.tn اللي بعثها نهار 23/11).
 */
const read = (file: string) => readFileSync(file, 'utf8')
const SQL = read('supabase/migrations/20261228090000_metiers.sql')
// أسماء الإيكونات من الملفّ نفسه (فيه JSX: ما يتقراش كوحدة هنا)
const ICON_NAMES = [...read('components/Icon.tsx').matchAll(/^ {2}(\w+): \[/gm)].map((m) => m[1])
const NEW = [
  'entreprise', 'promotion', 'bureauetudes', 'maconnerie', 'terrassement', 'demolition', 'beton', 'metallique', 'charpente', 'couverture',
  'etancheite', 'isolation', 'acoustique', 'fauxplafond', 'plomberie', 'electricite', 'climatisation', 'solaire', 'alarme', 'ascenseur',
  'assainissement', 'debouchage', 'ferronnerie', 'serrurerie', 'ebenisterie', 'piscine', 'echafaudage', 'signalisation', 'literie', 'renovation',
] as const

describe('المهن الجديدة في الدليل', () => {
  it('اللي علّمهم بالأخضر موجودين (والمتشابه في اسم موجود)', () => {
    // Acoustique · Béton préfabriqué · Peinture routes · Échafaudage · Bureau d'étude · Entreprises de Bâtiment · Matelas
    for (const t of ['acoustique', 'beton', 'signalisation', 'echafaudage', 'bureauetudes', 'entreprise', 'literie', 'solaire', 'promotion']) expect(TRADES as readonly string[], t).toContain(t)
    // Aluminium · Architecte · Meuble · Sanitaire: كانوا عندنا
    for (const t of ['aluminium', 'architecte', 'mobilier', 'sanitaire']) expect(TRADES as readonly string[], t).toContain(t)
    expect(fr.partners.trades.jardin).toBe('Jardins et paysagisme')
    expect(fr.partners.trades.aluminium).toContain('fenêtres')
  })

  it('كلّ مهنة: اسم بالعربي والفرنسي، إيكونة مرسومة، وفي قيدي القاعدة', () => {
    for (const t of NEW) {
      expect((TRADES as readonly string[]).includes(t), t).toBe(true)
      expect(ar.partners.trades[t], t).toBeTruthy()
      expect(fr.partners.trades[t], t).toBeTruthy()
      expect(ICON_NAMES, t).toContain(TRADE_ICONS[t])
      expect(SQL.split('suppliers_trade_check check')[1], t).toContain(`'${t}'`)
      expect(SQL.split('partner_prospects_trade_check check')[1], t).toContain(`'${t}'`)
    }
    // «مهنة أخرى» والبنك ديما في الآخر
    expect(TRADES.slice(-2)).toEqual(['banque', 'autre'])
    // الباك المخصّص لمهن معيّنة يقبل القائمة الطويلة
    expect(SQL).toContain('cardinality(trades) between 1 and 60')
    // ولا شيء يُمحى: القيود تتوسّع وبس
    expect(SQL).not.toMatch(/\b(delete|drop table|update)\b/i)
  })

  it('المهن الجديدة شركاء مزوّدون: لا تليفون الحريف، ولا فضاء المعماري ولا البنك', () => {
    for (const t of NEW) {
      expect(packAudience(t), t).toBe('catalogue')
      expect(partnerSpaceOf(t), t).toBe('supplier')
      expect(getsClientPhone(t), t).toBe(false)
    }
    expect([...DIRECT_CONTACT_TRADES]).toEqual(['architecte', 'architecteinterieur', 'banque'])
  })

  it('الدليل يعرض كلّ المهن، حتّى بلا شريك، الأكثر فوق و«مهنة أخرى» في الآخر، والقائمة تتسحب', () => {
    const page = read('app/[locale]/partenaires/page.tsx')
    expect(page).not.toContain('.filter((x) => x.count > 0 || x.code === trade)')
    expect(page).toContain("Number(a.code === 'autre') - Number(b.code === 'autre') || b.count - a.count || collator.compare(a.label, b.label)")
    expect(read('components/CatalogueFilters.tsx')).toContain('lg:max-h-[30rem] lg:overflow-y-auto')
  })
})
