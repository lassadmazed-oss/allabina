import Icon, { type IconName } from '@/components/Icon'

/**
 * أيقونة باب في الفضاءات (الدفعة 5، 07/12/2026): الأيقونات ثلاثية الأبعاد متاع التصميم (icons/ai) فوق قرص فاتح —
 * «AI icons always sit on a light disc» (auth.css .ax-tile، style.css .dd-ic). الاسم من أيقونات الواجهة (Icon.tsx)،
 * وكي ما يكونش عندها توأم ثلاثي الأبعاد ترجع الأيقونة المرسومة. زينة بجنب التسمية: الصورة alt فارغ.
 * نفس الصورة متاع Ic3d (components/ds/parts.tsx) بنسخها الأربعة، أمّا بلا ما نجيبو شريحة التصميم معاها (تتستعمل حتّى
 * في قطع المتصفّح).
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

/** `size`: عرض الصورة بالبكسل داخل القرص؛ `ai`: اسم صورة من icons/ai بلاصة اللي يجي من `name` */
export function SpaceIcon({ name, ai: own, size = 26, className = '' }: { name: IconName; ai?: string; size?: number; className?: string }) {
  const ai = own ?? AI[name]
  if (!ai) return <Icon name={name} className={`size-5 text-ink ${className}`} />
  const base = `/ds/icons/ai/${ai}`
  return (
    <span className={`sp-ic3d grid place-items-center ${className}`} style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- أيقونات التصميم بنسخها الأربعة، كيما Ic3d */}
      <img src={`${base}-128.webp`} alt="" width={size} height={size} loading="lazy" decoding="async" srcSet={`${base}-64.webp 64w, ${base}-128.webp 128w, ${base}-192.webp 192w, ${base}.webp 256w`} sizes={`${size}px`} />
    </span>
  )
}
