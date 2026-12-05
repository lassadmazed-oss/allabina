/**
 * «Béton» = «beton» = «BETON»، والتشكيل العربي ما يمنعش البحث. NFD يفرّق «أ» لـ«ا» + همزة فوق (U+0654): الهمزات
 * والمدّة (U+0653–U+0655) تتنحّى مع التشكيل، باش «أحمد» = «احمد».
 */
export const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .trim()
