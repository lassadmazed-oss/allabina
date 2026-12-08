import type { PhotoName } from '@/components/ds/v4/photos'
import { NEW_PROJECT_QUERY } from '@/lib/ds/journey-resume'
import { getDict, type Locale } from '@/lib/i18n'
import { PLAN_WORK_KINDS, WORK_KINDS, type PlanWorkKind, type WorkKind } from '@/lib/work-kinds'

/**
 * «كلّ أنواع المشاريع» (/projets، 08/12/2026): الصفحة اللي تعوّض قسم «مشاريعكم» في الصفحة الأولى — «a new page full of
 * the details». السبعة أنواع اللي يقترحهم «ابدأ مشروعك» (app/[locale]/commencer/commencer-view.tsx): الثلاثة المحسوبة في
 * الحين ثمّ الأربعة على البلان، كلّ واحد بتصويرتو، أيقونتو، وصفو، شنوّة فيه، ورابط «ابدأ من هنا» متاعو.
 *
 * الأسماء والأوصاف من lib/i18n (works.kinds / kindHints / planKinds / planKindHints، cloture: clotureBasis، المحلّ: spaces)؛
 * نقاط «شنوّة فيه» من أسئلة المعالج (components/ds/wizard/PlanWizard.tsx). الروابط نفسها اللي في الصفحة الأولى وفي
 * «ابدأ مشروعك»: الدار للحاسبة في شاشة وحدة، السور والمحلّ للمحاكي، والأربعة الأخرى لمعالج «ديفي على البلان».
 */

export type ProjectKind = WorkKind | PlanWorkKind

export type ProjectType = {
  key: ProjectKind
  /** المسار بلا اللغة: `/${locale}${path}` */
  path: string
  /** true: تقدير في الحين (المحاكي)؛ false: ديفي على البلان */
  calc: boolean
  photo: PhotoName
  pos: string
  icon: string
  title: string
  body: string
  points: string[]
}

const PHOTO: Record<ProjectKind, { photo: PhotoName; pos: string; icon: string }> = {
  construction: { photo: 'proj-villa', pos: '50% 62%', icon: 'house' },
  cloture: { photo: 'proj-house', pos: '50% 78%', icon: 'wall' },
  amenagement: { photo: 'proj-cafe', pos: '50% 62%', icon: 'shop' },
  immeuble: { photo: 'proj-immeuble', pos: '50% 42%', icon: 'blueprint' },
  usine: { photo: 'phase-structure', pos: '50% 50%', icon: 'factory' },
  extension: { photo: 'proj-extension', pos: '50% 40%', icon: 'extension' },
  existant: { photo: 'proj-renovation', pos: '50% 40%', icon: 'paint' },
}

/** وين يبدا كلّ نوع — نفس روابط الصفحة الأولى و«ابدأ مشروعك» */
export const START_PATH: Record<ProjectKind, string> = {
  construction: `/commencer/maison?${NEW_PROJECT_QUERY}`,
  cloture: '/simulateur?kind=cloture',
  amenagement: '/simulateur?kind=amenagement',
  immeuble: '/commencer?type=immeuble',
  usine: '/commencer?type=usine',
  extension: '/commencer?type=extension',
  existant: '/commencer?type=existant',
}

export function projectTypes(locale: Locale): ProjectType[] {
  const w = getDict(locale).works
  const L = (ar: string, fr: string) => (locale === 'fr' ? fr : ar)
  const points: Record<ProjectKind, string[]> = {
    construction: [L('الأشغال الكبرى', 'Le gros œuvre'), L('نصف جاهز', 'Le semi-fini'), L('التشطيبات', 'Les finitions')],
    cloture: [L('حيط بعلو 2 متر', 'Mur de 2 m de haut'), L('أعمدة بالخرسانة المسلّحة', 'Poteaux en béton armé'), w.clotureBasis[2]],
    amenagement: [w.spaces.cafe, w.spaces.commerce, w.spaces.bureau],
    immeuble: [L('حتّى أرضي + 8', 'Jusqu’à R + 8'), L('محلّات في الطابق الأرضي', 'Commerces au rez-de-chaussée'), L('مصعد', 'Ascenseur')],
    usine: [L('هيكل حديدي', 'Charpente métallique'), L('خرسانة مسلّحة', 'Béton armé'), L('مسبق الصنع', 'Préfabriqué')],
    extension: [L('طابق فوق الدار', 'Un étage au-dessus'), L('بيوت جنب الدار', 'Des pièces à côté'), L('نتثبّتو في الأساسات قبل', 'Les fondations vérifiées d’abord')],
    existant: [L('نكمّل بناء ما كملش', 'Achever un bâtiment inachevé'), L('نجدّد بناء قديم', 'Rénover un bâtiment ancien')],
  }
  return [
    ...WORK_KINDS.map((k) => ({ key: k, path: START_PATH[k], calc: true, ...PHOTO[k], title: w.kinds[k], body: w.kindHints[k], points: points[k] })),
    ...PLAN_WORK_KINDS.map((k) => ({ key: k, path: START_PATH[k], calc: false, ...PHOTO[k], title: w.planKinds[k], body: w.planKindHints[k], points: points[k] })),
  ]
}
