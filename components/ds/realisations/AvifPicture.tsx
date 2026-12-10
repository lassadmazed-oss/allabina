import { avifSet } from '@/lib/file-image'

/**
 * صورة «قصص النجاح» بنسخة AVIF قبل (السرعة S2، المدير 10/12/2026): نفس الـ<img> (WebP) كيما هي، في <picture> فيه
 * <source type="image/avif"> بنفس المقاسات. المتصفّح اللي يقبل AVIF ياخو صورة أخفّ بـ24–30%، والآخر نفس WebP اليوم.
 * `display: contents`: الـ<picture> ما يعملش حتّى صندوق، فالـ<img> يقعد في بلاصتو كيما قبل (نفس التخطيط ونفس الـCSS).
 *
 * `set`: srcSet متاع الـ<img> (ولّا الـsrc كي ما عندوش)، `sizes`: نفس sizes متاعو.
 */
export default function AvifPicture({ set, sizes, children }: { set: string; sizes?: string; children: React.ReactNode }) {
  return (
    <picture style={{ display: 'contents' }}>
      <source type="image/avif" srcSet={avifSet(set)} sizes={sizes} />
      {children}
    </picture>
  )
}
