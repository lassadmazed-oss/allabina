/**
 * تطبيق أندرويد (06/12/2026) — «ما عادش نعملو PWA: يلزمنا مدخل للتطبيق… APK صغير ونظيف بمدخل، يحلّ الموقع… وزيد زرّ
 * تثبيت في الموقع كان الجهاز أندرويد».
 *
 * التطبيق (android/ في المشروع) يورّي المدخل ومن بعد يحلّ allabina.site في Chrome كتطبيق (Trusted Web Activity): الموقع
 * هو نفسو، كلّ نشرة تبان فيه في الحين. الـAPK يتبنى بـ`npm run apk` (scripts/build-apk.mjs) ويتحطّ في APK_PATH.
 */

/** اسم التطبيق عند أندرويد — نفس applicationId في android/app/build.gradle.kts وفي public/.well-known/assetlinks.json */
export const ANDROID_PACKAGE = 'site.allabina.app'

/** الملفّ اللي يتحمّل من زرّ «حمّل التطبيق» (public/app/) */
export const APK_PATH = '/app/allabina.apk'

/** على <html> كي الصفحة محلولة داخل التطبيق (ولّا كتطبيق مثبّت): app/globals.css يقفل التكبير */
export const IN_APP_CLASS = 'in-app'

/** التطبيق بلا تكبير: التكبير بالإصبعين وبالضغطتين، والتكبير وحدو كي تضغط على خانة كتيبة في الآيفون */
export const APP_VIEWPORT = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover'

/**
 * «في التطبيق نحّي الزوم في التابلات والتليفون، خايب برشا» (06/12/2026). الموقع في المتصفّح يقعد يتكبّر (الوصول، وغوغل
 * يحسبها): `viewport` في app/[locale]/layout.tsx ما يتبدّلش، والقفل يصير هنا برك، في <body> قبل ما تتصوّر الصفحة:
 * - داخل التطبيق: Chrome يحلّو «standalone»، وأوّل صفحة تجي من `android-app://site.allabina.app`.
 * - يزيد IN_APP_CLASS على <html> (أندرويد: `touch-action` في app/globals.css)، ويبدّل الـviewport (الآيفون المثبّت)،
 *   ويمنع `gesturestart` (Safari).
 * - Next يعاود يكتب الـviewport كي تتنقّل من صفحة لصفحة: MutationObserver يرجّعو في الحين.
 * الخرائط (Leaflet) تكبّر وحدها بالإصبعين: ما يمسّهاش.
 */
export const IN_APP_SCRIPT =
  `(function(){try{var d=document.documentElement,r=document.referrer||'';` +
  `if(!(matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches||navigator.standalone===true||r.indexOf('android-app://${ANDROID_PACKAGE}')===0))return;` +
  `d.classList.add('${IN_APP_CLASS}');` +
  `var fix=function(){var m=document.querySelector('meta[name="viewport"]');if(m&&m.getAttribute('content')!=='${APP_VIEWPORT}')m.setAttribute('content','${APP_VIEWPORT}')};` +
  `fix();new MutationObserver(fix).observe(document.head,{childList:true,subtree:true,attributes:true,attributeFilter:['content']});` +
  `document.addEventListener('gesturestart',function(e){e.preventDefault()})}catch(e){}})()`

/** في المتصفّح (بعد ما يخدم السكريبت): الصفحة داخل التطبيق؟ */
export const inApp = (): boolean => document.documentElement.classList.contains(IN_APP_CLASS)
