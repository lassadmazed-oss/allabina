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
