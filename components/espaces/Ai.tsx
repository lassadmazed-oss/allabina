/**
 * A 3D icon from the design's AI-made set (public/ds/icons/ai), in its four sizes. Decoration next to a label:
 * empty alt. Only names that exist in the set are allowed, so a typo fails the type check, not the page.
 */
export const AI_ICONS = [
  'addressbook', 'avatar', 'bathtub', 'blueprint', 'brick-dark', 'brick-grey', 'brick-yellow', 'bricks', 'bulb', 'calculator',
  'coins', 'compass', 'crane', 'door', 'extension', 'factory', 'faucet', 'flag', 'floor', 'globe', 'handshake', 'hardhat',
  'headset', 'house', 'key', 'key-gold', 'laptop', 'magnifier', 'mail', 'medal', 'megaphone', 'olive', 'paint', 'palette',
  'phone', 'pin', 'pricetag', 'roadmap', 'shield', 'shop', 'site-mini', 'sofa', 'stopwatch', 'team', 'toolbox', 'tree',
  'trophy', 'trowel', 'upload', 'wall', 'wallet', 'wardrobe',
] as const

export type AiName = (typeof AI_ICONS)[number]

export function Ai({ name, size = 28, className = '' }: { name: AiName; size?: number; className?: string }) {
  const base = `/ds/icons/ai/${name}`
  return (
    <span className={`es-ai ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- the design's icons in their four sizes, like Ic3d */}
      <img
        src={`${base}-128.webp`}
        srcSet={`${base}-64.webp 64w, ${base}-128.webp 128w, ${base}-192.webp 192w, ${base}.webp 256w`}
        sizes={`${size}px`}
        width={size}
        height={size}
        alt=""
        loading="lazy"
        decoding="async"
      />
    </span>
  )
}
