export const SITE: string
export const ROUTES: string[]
export const REACT_PATCH: RegExp
export function reachesSite(file: string): boolean
export function routeProblems<T extends { live: number; fresh: number }>(rows: T[]): T[]
export function tagName(date?: Date): string
