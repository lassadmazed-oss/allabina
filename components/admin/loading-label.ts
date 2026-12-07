import 'server-only'
import { getDict } from '@/lib/i18n'

/** loading.tsx gets no params, so the screen reader hears both languages (texts in lib/i18n/v4/admin.ts) */
export const LOADING_LABEL = `${getDict('ar').v4admin.loading} · ${getDict('fr').v4admin.loading}`
