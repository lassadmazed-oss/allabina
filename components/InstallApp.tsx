'use client'

import { useEffect, useState } from 'react'
import { inApp } from '@/lib/in-app'
import { browserOf, deviceOf, type Browser, type Device } from '@/lib/install-prompt'

/**
 * «ثبّت التطبيق»: كلّ شيء في صفحة /application (components/ds/v4/InstallV4.tsx، بالكشف اللي هنا: useInstallState). الزائر
 * يوصلها من أسفل الصفحة ومن «تحبّ تشوف زادة؟» تحت التقدير.
 *
 * سيف 28/12/2026 («نحّي شريط ثبّت»): الشريط العايم والورقة اللي تتحلّ وحدها تنحّاو. الشريط كان يغطّي الزرّ الأصفر في
 * الصفحة الأولى، والورقة كانت تغطّي الشاشة الكلّ بعد ثانيتين ونصف للّي جاي من فيسبوك (fbclid في كلّ رابط). ما ترجّعهمش.
 *
 * هنا يبقاو: تسجيل عامل الخدمة (/sw.js)، وحفظ نافذة التثبيت متاع Chrome (`beforeinstallprompt` تجي مرّة وحدة).
 * أندرويد (06/12/2026): التثبيت بالـAPK (lib/in-app.ts APK_PATH). ما يتحفظ حتّى شيء على الجهاز (سياسة الخصوصية).
 */

export type InstallTexts = {
  installNow: string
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

// نافذة التثبيت متاع Chrome تجي مرّة: نحفظوها لصفحة /application
let deferred: InstallEvent | null = null
const waiting = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferred = event as InstallEvent
    waiting.forEach((notify) => notify())
  })
}

function standalone(): boolean {
  return inApp() || window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

/** في التخطيط (app/[locale]/layout.tsx): ما يرسم شيء، يسجّل عامل الخدمة برك */
export default function InstallApp() {
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  }, [])
  return null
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
