import Icon, { type IconName } from '@/components/Icon'
import { Ic3d } from '@/components/ds/parts'

/**
 * أيقونة باب في الفضاءات (الدفعة 5، 07/12/2026): الأيقونات ثلاثية الأبعاد متاع التصميم (icons/ai) فوق قرص فاتح —
 * «AI icons always sit on a light disc» (auth.css .ax-tile، style.css .dd-ic). الاسم من أيقونات الواجهة (Icon.tsx)،
 * وكي ما يكونش عندها توأم ثلاثي الأبعاد ترجع الأيقونة المرسومة. زينة بجنب التسمية: الصورة alt فارغ.
 */
const AI: Partial<Record<IconName, string>> = {
  home: 'house',
  grid: 'laptop',
  file: 'addressbook',
  camera: 'site-mini',
  basket: 'shop',
  star: 'medal',
  box: 'toolbox',
  tag: 'pricetag',
  users: 'team',
  user: 'avatar',
  building: 'factory',
  store: 'shop',
  choices: 'palette',
  plus: 'handshake',
  helmet: 'hardhat',
  coins: 'coins',
  calc: 'calculator',
  megaphone: 'megaphone',
  kanban: 'roadmap',
  chat: 'mail',
  mail: 'mail',
  briefcase: 'toolbox',
  layers: 'bricks',
  bricks: 'bricks',
  phone: 'phone',
  clock: 'stopwatch',
  key: 'key',
  settings: 'toolbox',
  pin: 'pin',
  shield: 'shield',
  globe: 'globe',
  bulb: 'bulb',
  tree: 'tree',
  plan: 'blueprint',
  architect: 'compass',
  bank: 'wallet',
  sofa: 'sofa',
}

/** `size`: عرض الصورة بالبكسل داخل القرص */
export function SpaceIcon({ name, size = 26, className = '' }: { name: IconName; size?: number; className?: string }) {
  const ai = AI[name]
  if (!ai) return <Icon name={name} className={`size-5 text-ink ${className}`} />
  return (
    <span className={`sp-ic3d grid place-items-center ${className}`} style={{ width: size, height: size }}>
      <Ic3d name={ai} size={size} />
    </span>
  )
}
