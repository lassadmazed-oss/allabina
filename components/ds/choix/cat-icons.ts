/** أيقونات أصناف الكاتالوج كيما choix-data.js في التصميم (public/ds/icons/ai) — الكاتالوج وصفحة القطعة */
const CAT_IC: Readonly<Record<string, string>> = {
  peinture: 'paint',
  'revetement-sol': 'floor',
  faience: 'wall',
  portes: 'door',
  fenetres: 'shop',
  eclairage: 'bulb',
  cuisine: 'faucet',
  sanitaire: 'bathtub',
  mobilier: 'sofa',
  jardin: 'olive',
}
/** صنف جديد زادتو الإدارة: صندوق العدّة */
export const catIc = (code: string) => CAT_IC[code] ?? 'toolbox'
