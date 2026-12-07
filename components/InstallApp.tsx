'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import Icon from '@/components/Icon'
import { APK_PATH, inApp } from '@/lib/in-app'
import { browserOf, deviceOf, fromAd, quietPath, type Browser, type Device } from '@/lib/install-prompt'

/**
 * «ثبّت التطبيق» (25/11/2026) — «any one that come from the ads first we want max conversion so all of them install the
 * pwa depend on the client phone ios or android + add a nice instruction for android users and ios users».
 *
 * - في التخطيط (mode="auto"): يسجّل عامل الخدمة (/sw.js). على التليفون، الجاي من الإشهار (gclid، fbclid، utm مدفوع…)
 *   تتحلّلو الورقة وحدها بعد ثواني، ومن بعد «موش توّا» يقعدلو شريط صغير فوق الأبواب طول الزيارة. غيرو يلقى «التطبيق على
 *   تليفونك» في القائمة. ما يتحفظ حتّى شيء على الجهاز (سياسة الخصوصية: الكعكة الوحيدة هي الجلسة) — ذاكرة الزيارة برك
 *   (sessionStorage، تتفسخ كي تتسكّر الصفحة).
 * - في صفحة /application (mode="inline"): زرّ التثبيت والتعليمات الزوز ديما ظاهرة.
 * أندرويد (06/12/2026، «ما عادش PWA… زيد زرّ تثبيت في الموقع كان الجهاز أندرويد»): زرّ «حمّل التطبيق» يجيب الـAPK
 * (lib/in-app.ts APK_PATH) والخطوات متاعو — موش نافذة Chrome. آيفون: خطوات Safari الجديدة («⋯» ← مشاركة ← الشاشة
 * الرئيسية). داخل فيسبوك/إنستغرام: «حلّ في المتصفّح» ونسخ الرابط. داخل التطبيق ولّا مثبّت من قبل: ما يبان شيء.
 */

export type InstallTexts = {
  sheetTitle: string
  sheetBody: string
  installNow: string
  install: string
  later: string
  close: string
  installed: string
  android: string
  iphone: string
  apk: string
  androidTitle: string
  androidSteps: readonly string[]
  iosTitle: string
  iosSteps: readonly string[]
  iosOther: string
  inApp: string
  copyLink: string
  copied: string
  desktop: string
}

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

// نافذة التثبيت متاع Chrome تجي مرّة: نحفظوها للزوز (الورقة وصفحة /application)
let deferred: InstallEvent | null = null
const waiting = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferred = event as InstallEvent
    waiting.forEach((notify) => notify())
  })
}

/** ذاكرة الزيارة برك: تتفسخ كي تتسكّر الصفحة، وما تمشي لحتّى بلاصة */
const visit = {
  get(key: string): string | null {
    try {
      return sessionStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key: string, value: string): void {
    try {
      sessionStorage.setItem(key, value)
    } catch {
      /* وضع خاصّ */
    }
  },
}

function standalone(): boolean {
  return inApp() || window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

/** زرّ المشاركة متاع الآيفون: مربّع وسهم للفوق */
function ShareGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="inline size-5 align-text-bottom text-brand" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden>
      <path d="M12 3v12" strokeLinecap="round" />
      <path d="m8 7 4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" strokeLinecap="round" />
    </svg>
  )
}

function Steps({ title, steps, glyph }: { title: string; steps: readonly string[]; glyph?: boolean }) {
  return (
    <div>
      <p className="mb-2 text-sm font-bold text-brand">
        {title} {glyph && <ShareGlyph />}
      </p>
      <ol className="grid gap-2">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-3 text-sm leading-6 text-ink">
            <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-white">{i + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** المحتوى حسب التليفون: نفسو في الورقة وفي صفحة /application */
function InstallBody({ texts, device, browser, canPrompt, onInstall, both }: { texts: InstallTexts; device: Device; browser: Browser; canPrompt: boolean; onInstall: () => void; both?: boolean }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.href.replace(/[?#].*$/, ''))
      setCopied(true)
    } catch {
      /* ما فمّاش حافظة */
    }
  }
  if (browser === 'in-app') {
    return (
      <div className="grid gap-3">
        <p className="rounded-xl bg-gold-soft px-3 py-2.5 text-sm leading-7 text-ink">{texts.inApp}</p>
        <button type="button" onClick={copy} className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line-strong bg-surface px-4 text-sm font-semibold text-brand">
          {copied ? texts.copied : texts.copyLink}
        </button>
      </div>
    )
  }
  // أندرويد: الـAPK متاع التطبيق (بالمدخل)، موش نافذة Chrome
  const android = (
    <div className="grid gap-3">
      <a id="install-apk" href={APK_PATH} download="allabina.apk" className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand px-5 text-base font-semibold text-white hover:bg-brand-deep">
        <Icon name="phone" className="size-5" />
        {texts.apk}
      </a>
      <Steps title={texts.androidTitle} steps={texts.androidSteps} />
    </div>
  )
  const ios = (
    <div className="grid gap-2">
      <Steps title={texts.iosTitle} steps={texts.iosSteps} glyph />
      <p className="text-xs leading-6 text-muted">{texts.iosOther}</p>
    </div>
  )
  return (
    <div className="grid gap-4">
      {canPrompt && device !== 'android' && (
        <button id="install-now" type="button" onClick={onInstall} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand px-5 text-base font-semibold text-white hover:bg-brand-deep">
          <Icon name="phone" className="size-5" />
          {texts.installNow}
        </button>
      )}
      {both ? (
        <div className="grid gap-5 md:grid-cols-2">
          {android}
          {ios}
        </div>
      ) : device === 'ios' ? (
        ios
      ) : device === 'android' ? (
        android
      ) : (
        <p className="text-sm leading-7 text-ink-soft">{texts.desktop}</p>
      )}
    </div>
  )
}

export default function InstallApp({ texts, mode = 'auto' }: { texts: InstallTexts; mode?: 'auto' | 'inline' }) {
  const pathname = usePathname() ?? ''
  const [ready, setReady] = useState(false)
  const [device, setDevice] = useState<Device>('desktop')
  const [browser, setBrowser] = useState<Browser>('other')
  const [canPrompt, setCanPrompt] = useState(false)
  const [installed, setInstalled] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [banner, setBanner] = useState(false)

  useEffect(() => {
    if (mode === 'auto' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined)
    const ua = navigator.userAgent
    const dev = deviceOf(ua, navigator.maxTouchPoints ?? 0)
    setDevice(dev)
    setBrowser(browserOf(ua))
    const isInstalled = standalone()
    setInstalled(isInstalled)
    setCanPrompt(deferred !== null)
    const notify = () => setCanPrompt(true)
    waiting.add(notify)
    const done = () => {
      setInstalled(true)
      setSheet(false)
      setBanner(false)
    }
    window.addEventListener('appinstalled', done)
    if (fromAd(location.search)) visit.set('labina-ad', '1')
    setReady(true)

    const timers: number[] = []
    if (mode === 'auto' && !isInstalled && dev !== 'desktop' && !quietPath(location.pathname)) {
      // الجاي من الإشهار: الورقة وحدها مرّة في الزيارة، ومن بعد شريط صغير (كان ما سكّروش)
      if (visit.get('labina-ad') === '1') {
        if (visit.get('labina-install-shown') !== '1') {
          timers.push(
            window.setTimeout(() => {
              setSheet(true)
              visit.set('labina-install-shown', '1')
            }, 2500),
          )
        } else if (visit.get('labina-install-later') !== '1') {
          timers.push(window.setTimeout(() => setBanner(true), 1500))
        }
      } else if (dev === 'android' && visit.get('labina-install-later') !== '1') {
        // أندرويد (06/12/2026): كلّ زائر يلقى زرّ «ثبّت» للتطبيق، حتّى اللي ما جاش من الإشهار — حتّى يسكّرو
        timers.push(window.setTimeout(() => setBanner(true), 1500))
      }
    }
    return () => {
      waiting.delete(notify)
      window.removeEventListener('appinstalled', done)
      timers.forEach((id) => window.clearTimeout(id))
    }
  }, [mode])

  const install = async () => {
    if (!deferred) return
    const event = deferred
    deferred = null
    setCanPrompt(false)
    await event.prompt()
    const choice = await event.userChoice.catch(() => ({ outcome: 'dismissed' as const }))
    if (choice.outcome === 'accepted') {
      setInstalled(true)
      setSheet(false)
      setBanner(false)
    }
  }
  // «موش توّا» على الورقة: يقعد الشريط الصغير؛ على الشريط: يتسكّر طول الزيارة
  const later = () => {
    if (!sheet) visit.set('labina-install-later', '1')
    setSheet(false)
    setBanner(!sheet ? false : visit.get('labina-install-later') !== '1')
  }

  if (mode === 'inline') {
    if (!ready) return null
    if (installed) return <p className="rounded-xl bg-ok-soft px-4 py-3 text-sm font-semibold text-ok">{texts.installed}</p>
    return <InstallBody texts={texts} device={device} browser={browser} canPrompt={canPrompt} onInstall={install} both />
  }

  if (!ready || installed || quietPath(pathname)) return null
  return (
    <>
      {banner && !sheet && (
        <div
          id="install-banner"
          // التابلات أندرويد بالعرض (lg) ما عندهمش أبواب من تحت: الشريط في الركن، موش مخبّي
          className={`no-print fixed inset-x-3 bottom-[calc(3.5rem+env(safe-area-inset-bottom)+0.75rem)] z-40 flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 shadow-lg ${device === 'android' ? 'lg:inset-x-auto lg:end-4 lg:bottom-4 lg:w-[26rem]' : 'lg:hidden'}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/labina-192.png" alt="" className="size-11 shrink-0 rounded-xl" />
          <p className="min-w-0 flex-1 text-sm leading-6 font-semibold text-ink">{texts.sheetTitle}</p>
          <button type="button" onClick={() => setSheet(true)} className="inline-flex min-h-10 items-center rounded-lg bg-brand px-4 text-sm font-semibold text-white">
            {texts.install}
          </button>
          <button type="button" onClick={later} aria-label={texts.later} title={texts.later} className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2">
            <Icon name="close" className="size-5" />
          </button>
        </div>
      )}
      {sheet && (
        <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center" onClick={later}>
          <div
            id="install-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-sheet-title"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl"
          >
            <div className="mb-4 flex items-start gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons/labina-192.png" alt="" className="size-14 shrink-0 rounded-2xl" />
              <div className="min-w-0 flex-1">
                <p id="install-sheet-title" className="display text-lg font-extrabold text-brand-deep">
                  {texts.sheetTitle}
                </p>
                <p className="text-sm leading-6 text-ink-soft">{texts.sheetBody}</p>
              </div>
              <button type="button" onClick={later} aria-label={texts.close} className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2">
                <Icon name="close" className="size-5" />
              </button>
            </div>
            <InstallBody texts={texts} device={device} browser={browser} canPrompt={canPrompt} onInstall={install} />
            <button type="button" onClick={later} className="mt-4 w-full text-center text-sm font-semibold text-muted underline-offset-4 hover:underline">
              {texts.later}
            </button>
          </div>
        </div>
      )}
    </>
  )
}

/**
 * صفحة /application بشكل التصميم الجديد (الدفعة 6، 07/12/2026، components/ds/b6/InstallDs.tsx): نفس الكشف (التليفون،
 * المتصفّح، مثبّت ولّا لا) ونفس نافذة Chrome المحفوظة هنا (`deferred`)، والشكل في ملفّها. `ready`: الكشف صار (في المتصفّح).
 */
export function useInstallState(): { ready: boolean; device: Device; browser: Browser; canPrompt: boolean; installed: boolean; install: () => Promise<void> } {
  const [ready, setReady] = useState(false)
  const [device, setDevice] = useState<Device>('desktop')
  const [browser, setBrowser] = useState<Browser>('other')
  const [canPrompt, setCanPrompt] = useState(false)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    const ua = navigator.userAgent
    setDevice(deviceOf(ua, navigator.maxTouchPoints ?? 0))
    setBrowser(browserOf(ua))
    setInstalled(standalone())
    setCanPrompt(deferred !== null)
    const notify = () => setCanPrompt(true)
    waiting.add(notify)
    const done = () => setInstalled(true)
    window.addEventListener('appinstalled', done)
    if (fromAd(location.search)) visit.set('labina-ad', '1')
    setReady(true)
    return () => {
      waiting.delete(notify)
      window.removeEventListener('appinstalled', done)
    }
  }, [])

  const install = async () => {
    if (!deferred) return
    const event = deferred
    deferred = null
    setCanPrompt(false)
    await event.prompt()
    const choice = await event.userChoice.catch(() => ({ outcome: 'dismissed' as const }))
    if (choice.outcome === 'accepted') setInstalled(true)
  }

  return { ready, device, browser, canPrompt, installed, install }
}
