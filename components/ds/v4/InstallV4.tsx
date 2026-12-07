'use client'

import { useState } from 'react'
import { useInstallState, type InstallTexts } from '@/components/InstallApp'
import { Ic3d, Ico } from '@/components/ds/light'
import { APK_PATH } from '@/lib/in-app'

/** زرّ المشاركة متاع الآيفون كيف يبان في Safari (مربّع وسهم للفوق): باش الحريف يعرف وين يضغط — موش في الشريحة */
function ShareGlyph() {
  return (
    <svg className="b6-share" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12" />
      <path d="m8 7 4-4 4 4" />
      <path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  )
}

function Steps({ steps }: { steps: readonly string[] }) {
  return (
    <ol className="b6-steps">
      {steps.map((step, i) => (
        <li key={i}>
          <b aria-hidden="true">{i + 1}</b>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  )
}

export type InstallV4Texts = { iosCta: string; mine: string; free: string }

/**
 * الزرّ الوحيد في واجهة /application (V4، 07/12/2026): يتبدّل حسب التليفون — أندرويد: الـAPK مباشرة؛ آيفون: يهبط
 * للخطوات متاع Safari؛ الحاسوب: نافذة التثبيت كي تكون جاهزة؛ داخل فيسبوك/إنستغرام: «انسخ الرابط»؛ مثبّت: «مثبّت».
 * قبل ما يتعرف الجهاز (الصفحة مخبّية): «ثبّت التطبيق» يهبط للبطاقات — يخدم حتّى بلا جافاسكريبت.
 */
export function InstallMain({ texts, v4 }: { texts: InstallTexts; v4: InstallV4Texts }) {
  const { ready, device, browser, canPrompt, installed, install } = useInstallState()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.href.replace(/[?#].*$/, ''))
      setCopied(true)
    } catch {
      /* ما فمّاش حافظة */
    }
  }
  const arrow = <Ico id="arrow" className="i i-move b6-flip" />

  let main: React.ReactNode
  if (!ready) {
    main = (
      <a id="install-main" className="btn btn-primary btn-lg" href="#installer">
        {texts.installNow}
        {arrow}
      </a>
    )
  } else if (installed) {
    main = (
      <p id="install-done" className="v4-ok">
        <Ic3d name="medal" size={36} />
        <span>{texts.installed}</span>
      </p>
    )
  } else if (browser === 'in-app') {
    main = (
      <div id="install-inapp" className="v4-inapp">
        <p>{texts.inApp}</p>
        <button type="button" onClick={copy} className="btn btn-primary btn-lg">
          <Ico id={copied ? 'check' : 'copy'} className="i" />
          {copied ? texts.copied : texts.copyLink}
        </button>
      </div>
    )
  } else if (device === 'android') {
    main = (
      <a id="install-main" className="btn btn-primary btn-lg" href={APK_PATH} download="allabina.apk">
        {texts.apk}
        {arrow}
      </a>
    )
  } else if (device === 'ios') {
    main = (
      <a id="install-main" className="btn btn-primary btn-lg" href="#installer-ios">
        {v4.iosCta}
        {arrow}
      </a>
    )
  } else if (canPrompt) {
    main = (
      <button id="install-main" type="button" onClick={install} className="btn btn-primary btn-lg">
        <Ico id="mobile" className="i" />
        {texts.installNow}
      </button>
    )
  } else {
    main = (
      <a id="install-main" className="btn btn-primary btn-lg" href="#installer">
        {texts.installNow}
        {arrow}
      </a>
    )
  }

  return (
    <div className="v4-install">
      {main}
      {!installed && <p className="v4-install-meta">{ready && device === 'desktop' && !canPrompt ? texts.desktop : v4.free}</p>}
    </div>
  )
}

/**
 * البطاقتين (أندرويد بالـAPK وخطواتو، الآيفون بخطوات Safari): الزوز ديما ظاهرين، وتليفونك هو الأوّل وعليه «تليفونك».
 * مترسمين من الخادم بالترتيب العادي (الصفحة مخبّية)، ويتبدّلو كي يتعرف الجهاز.
 */
export function InstallCards({ texts, v4 }: { texts: InstallTexts; v4: InstallV4Texts }) {
  const { device } = useInstallState()
  const mine = <span className="b6-mine">{v4.mine}</span>
  const android = (
    <article key="android" id="installer-android" className={`b6-dev b6-dev--android${device === 'android' ? ' is-mine' : ''}`} aria-labelledby="install-android-t">
      <div className="b6-dev-top">
        <span className="b6-dev-ic" aria-hidden="true">
          <Ic3d name="phone" size={56} />
        </span>
        <div>
          <small>{texts.android}</small>
          <h3 id="install-android-t">{texts.androidTitle}</h3>
        </div>
        {device === 'android' && mine}
      </div>
      <a id="install-apk" href={APK_PATH} download="allabina.apk" className="btn btn-dark btn-lg b6-dev-go">
        {texts.apk}
        <Ico id="arrow" className="i i-move b6-flip" />
      </a>
      <Steps steps={texts.androidSteps} />
    </article>
  )
  const ios = (
    <article key="ios" id="installer-ios" className={`b6-dev${device === 'ios' ? ' is-mine' : ''}`} aria-labelledby="install-ios-t">
      <div className="b6-dev-top">
        <span className="b6-dev-ic" aria-hidden="true">
          <Ic3d name="globe" size={56} />
        </span>
        <div>
          <small>{texts.iphone}</small>
          <h3 id="install-ios-t">
            {texts.iosTitle} <ShareGlyph />
          </h3>
        </div>
        {device === 'ios' && mine}
      </div>
      <Steps steps={texts.iosSteps} />
      <p className="b6-dev-note">{texts.iosOther}</p>
    </article>
  )
  return <div className="b6-devs">{device === 'ios' ? [ios, android] : [android, ios]}</div>
}
