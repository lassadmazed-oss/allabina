import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ar } from '@/lib/i18n/ar'
import { fr } from '@/lib/i18n/fr'

/**
 * فرضيات السور تحت نتيجة الحاسبة — التقرير الخارجي («أظهر نوع السياج والارتفاع والفرضيات والاستثناءات»)،
 * وسيف (28/11/2026): «بالنسبة لفرضية السور دونك المعمول به». نفس تركيبة البند 10.1 في مكتبة البنود.
 */

const SIM = readFileSync('app/[locale]/simulateur/simulateur-view.tsx', 'utf8')

describe('السور: على شنوّة مبني الحساب، وشنوّة موش داخل', () => {
  it('الفرضيات تحت الرقم، بالعربي والفرنسي', () => {
    // التصميم (07/12/2026): «التقدير المفصّل» متاع السور — اللوط «على شنوّة مبني الحساب» بسطورو وشنوّة موش داخل، والمجموع جنبو
    const fence = SIM.slice(SIM.indexOf('const clotureSheet = () =>'), SIM.indexOf('const shopSheet = () =>'))
    expect(fence).toContain("{lot(0, w.clotureBasisTitle, w.clotureExcluded, clotureTotal, clotureTotal ?? 0, w.clotureBasis.map((x): [string, ReactNode] => [x, <Ico key=\"c\" id=\"check\" className=\"i ds-lot-check\" />]), 'sim-cloture-basis', true)}")
    expect(fence).toContain("{totals(clotureTotal, { id: 'sim-cloture-total', otherId: 'sim-cloture-other' })}")
    expect(fence).not.toContain('w.clotureNote')
  })

  it('المعمول بيه: حيط 2 متر بالآجر، قاعدة وأعمدة بالخرسانة المسلّحة، تلبيس من الزوز وجهات؛ البورتاي موش داخل', () => {
    expect(ar.works.clotureBasis).toEqual(['حيط بعلو 2 متر، بالآجر 12 ثقب', 'قاعدة وأعمدة بالخرسانة المسلّحة (بالحديد)', 'تلبيس من الزوز وجهات', 'الموادّ واليد العاملة'])
    expect(ar.works.clotureExcluded).toContain('البورتاي')
    expect(fr.works.clotureBasis).toHaveLength(ar.works.clotureBasis.length)
  })
})
