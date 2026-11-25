/**
 * «ثبّت التطبيق» (25/11/2026) — صاحب المشروع: «any one that come from the ads first we want max conversion so all of them
 * install the pwa depend on the client phone ios or android … add a nice instruction for android users and ios users».
 *
 * دوال صافية (بلا متصفّح) باش تتحرس بالاختبارات: شنوّا التليفون، هل هو داخل فيسبوك/إنستغرام، وهل جا من الإشهار.
 */

export type Device = 'android' | 'ios' | 'desktop'
export type Browser = 'safari' | 'chrome' | 'in-app' | 'other'

/** آيفون/آيباد (والآيباد الجديد يقول «Macintosh» مع اللمس) */
export function deviceOf(ua: string, touchPoints = 0): Device {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) return 'ios'
  if (/Android/i.test(ua)) return 'android'
  return 'desktop'
}

/** المتصفّح: داخل تطبيق (فيسبوك، إنستغرام، تيك توك…) ما ينجّمش يثبّت — لازم يحلّ Safari ولّا Chrome */
export function browserOf(ua: string): Browser {
  if (/FBAN|FBAV|FB_IAB|FBIOS|Instagram|musical_ly|TikTok|Bytedance|Snapchat|Line\//i.test(ua)) return 'in-app'
  if (/CriOS|FxiOS|EdgiOS|OPiOS|SamsungBrowser|Firefox/i.test(ua)) return /CriOS|Chrome/i.test(ua) && !/SamsungBrowser/i.test(ua) ? 'chrome' : 'other'
  if (/Android/i.test(ua) && /Chrome/i.test(ua)) return 'chrome'
  if (/Safari/i.test(ua) && /iPhone|iPad|iPod|Macintosh/i.test(ua)) return 'safari'
  return 'other'
}

/** أثر الإشهار في الرابط: Google (gclid…)، Meta (fbclid)، TikTok (ttclid)، Microsoft (msclkid)، ولّا utm مدفوع */
const AD_IDS = ['gclid', 'gbraid', 'wbraid', 'fbclid', 'ttclid', 'msclkid', 'twclid', 'li_fat_id']
const PAID_MEDIUMS = /^(cpc|ppc|paid|paid[_-]?social|social[_-]?paid|paidsocial|ads?|cpm|cpv|display|retargeting|sponsored)$/i

export function fromAd(search: string): boolean {
  const params = new URLSearchParams(search)
  if (AD_IDS.some((key) => params.has(key))) return true
  return PAID_MEDIUMS.test(params.get('utm_medium') ?? '')
}

/** الإطار اللي ما نورّيوش فيه «ثبّت» وحدو: الإدارة، فضاء الشريك، الدخول — وصفحة /application (التعليمات فيها) */
export const quietPath = (pathname: string): boolean => /^\/(ar|fr)\/(admin|fournisseur|connexion|interdit|application)(\/|$)/.test(pathname)
