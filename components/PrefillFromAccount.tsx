'use client'
import { useEffect } from 'react'
import { useHeaderAccount } from '@/components/HeaderAccount'

/**
 * الصفحات المخبّية (نفس الصفحة لكلّ زائر): خانات النموذج لصاحب الحساب تتعمّر في المتصفّح من حسابو
 * (/api/session، اللي يجيبو الرأس مرّة)، كيف كانت تتعمّر في الخادم. الخانة اللي كتب فيها ما تتمسّش.
 * `fields`: id الخانة ← المعلومة. الاسم والإيميل لصاحب ملفّ حريف برك (كيف قبل).
 */
export default function PrefillFromAccount({ fields }: { fields: Record<string, 'fullName' | 'email'> }) {
  const user = useHeaderAccount()?.user
  useEffect(() => {
    if (!user?.citizen) return
    for (const [id, from] of Object.entries(fields)) {
      const input = document.getElementById(id) as HTMLInputElement | null
      const value = user[from]
      if (input && !input.value && value) input.value = value
    }
  }, [user, fields])
  return null
}
