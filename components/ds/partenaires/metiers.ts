import type { Trade } from '@/lib/partners'

/**
 * الأصناف بترتيب التصميم (ALB_METIERS في partners-data.js) وأيقونة كلّ صنف ثلاثية الأبعاد (public/ds/icons/ai).
 * الترتيب يفصل بين الأصناف اللي عندها نفس العدد في عمود «الأصناف»، كيما partenaires.js.
 */
export const METIER_ICONS: readonly [Trade, string][] = [
  ['architecteinterieur', 'palette'],
  ['architecte', 'blueprint'],
  ['revetement', 'floor'],
  ['materiaux', 'bricks'],
  ['menuiserie', 'door'],
  ['mobilier', 'house'],
  ['aluminium', 'door'],
  ['eclairage', 'bulb'],
  ['vitrerie', 'shop'],
  ['jardin', 'tree'],
  ['peinture', 'paint'],
  ['sanitaire', 'faucet'],
  ['cuisine', 'faucet'],
  ['briques', 'bricks'],
  ['salledebain', 'faucet'],
  ['ciment', 'bricks'],
  ['incendie', 'shield'],
  ['electromenager', 'laptop'],
  ['domotique', 'laptop'],
  ['parquet', 'floor'],
  ['solaire', 'bulb'],
  ['fauxplafond', 'paint'],
  ['banque', 'wallet'],
  ['portails', 'door'],
  ['blindees', 'shield'],
  ['beton', 'crane'],
  ['chauffage', 'faucet'],
  ['assainissement', 'faucet'],
  ['ventilation', 'house'],
  ['tuyauterie', 'faucet'],
  ['fer', 'toolbox'],
  ['gardecorps', 'wall'],
  ['dressing', 'door'],
  ['decoration', 'paint'],
  ['marbre', 'floor'],
  ['carriere', 'bricks'],
  ['resine', 'floor'],
  ['volets', 'door'],
  ['chauffeeau', 'faucet'],
  ['clotures', 'wall'],
  ['pvc', 'door'],
  ['isolation', 'wall'],
  ['etancheite', 'shield'],
  ['couverture', 'house'],
  ['securite', 'shield'],
  ['climatisation', 'house'],
  ['piscine', 'tree'],
  ['prefabrique', 'crane'],
  ['ascenseur', 'crane'],
  ['pompes', 'faucet'],
  ['electricite', 'bulb'],
  ['adjuvants', 'toolbox'],
  ['fournisseur', 'toolbox'],
  ['autre', 'handshake'],
]

const ICON = new Map<string, string>(METIER_ICONS)
const ORDER = new Map<string, number>(METIER_ICONS.map(([trade], i) => [trade, i]))

/** أيقونة الصنف (handshake كي ما نعرفوهش، كيما met() في partenaires.js) */
export const metierIcon = (trade: string): string => ICON.get(trade) ?? 'handshake'
/** بلاصة الصنف في قائمة التصميم */
export const metierOrder = (trade: string): number => ORDER.get(trade) ?? METIER_ICONS.length
