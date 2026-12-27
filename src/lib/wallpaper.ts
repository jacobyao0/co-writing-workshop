/**
 * 阅读页自动氛围壁纸：独立的数据类型、请求与缓存。
 * 只服务于阅读页的附加氛围层，失败时不向外抛错。
 */

export interface WallpaperRecipe {
  scene: string
  keywords: string[]
  palette: string[]
  /** 抽象氛围图层：fog / rain / snow / stars / petals / bubbles / glow / mountains /
   *  horizon / waves / cloud。任何具象物体都会被前端降级或忽略。 */
  motifs: string[]
  opacity: number
  image_prompt: string
}

export interface WallpaperRequest {
  title: string
  summary: string
  theme: string
}

export const WALLPAPER_CACHE_VERSION = 'v6'
export const WALLPAPER_CACHE_PREFIX = `co-writing-workshop.wallpaper.${WALLPAPER_CACHE_VERSION}.`

const LEGACY_CACHE_PREFIXES = [
  'co-writing-workshop.wallpaper.v1.',
  'co-writing-workshop.wallpaper.v2.',
  'co-writing-workshop.wallpaper.v3.',
  'co-writing-workshop.wallpaper.v4.',
  'co-writing-workshop.wallpaper.v5.',
]

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
const CLIENT_TIMEOUT_MS = 8000

function isStringArray(value: unknown, limit: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= limit &&
    value.every((item) => typeof item === 'string')
  )
}

export function isWallpaperRecipe(value: unknown): value is WallpaperRecipe {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const recipe = value as Partial<WallpaperRecipe>

  if (typeof recipe.scene !== 'string' || typeof recipe.image_prompt !== 'string') return false
  if (!isStringArray(recipe.keywords, 6) || !isStringArray(recipe.motifs, 10)) return false
  if (!isStringArray(recipe.palette, 5)) return false
  if (!recipe.palette.every((color) => HEX_COLOR.test(color))) return false
  if (typeof recipe.opacity !== 'number' || !Number.isFinite(recipe.opacity)) return false

  return recipe.opacity > 0 && recipe.opacity <= 1
}

/** 缓存键 = 版本号 + hash(title + summary + theme)，不同作品绝不共享同一份配方。 */
export function wallpaperCacheKey(request: WallpaperRequest): string {
  const source = `${WALLPAPER_CACHE_VERSION}\u0000${request.title}\u0000${request.summary}\u0000${request.theme}`
  let first = 2166136261
  let second = 5381
  for (let index = 0; index < source.length; index += 1) {
    const code = source.charCodeAt(index)
    first = Math.imul(first ^ code, 16777619)
    second = (Math.imul(second, 33) ^ code) >>> 0
  }
  return `${WALLPAPER_CACHE_PREFIX}${(first >>> 0).toString(36)}${(second >>> 0).toString(36)}`
}

export function readWallpaperCache(request: WallpaperRequest): WallpaperRecipe | null {
  try {
    const raw = window.localStorage.getItem(wallpaperCacheKey(request))
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isWallpaperRecipe(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function writeWallpaperCache(request: WallpaperRequest, recipe: WallpaperRecipe) {
  try {
    window.localStorage.setItem(wallpaperCacheKey(request), JSON.stringify(recipe))
  } catch {
    // 缓存写入失败不影响阅读，最多下次重新请求。
  }
}

/** 旧版本（v1/v2）配置已不可用，挂载时顺手清理，避免继续命中旧配色。 */
export function cleanupLegacyWallpaperCache() {
  try {
    for (let index = window.localStorage.length - 1; index >= 0; index -= 1) {
      const key = window.localStorage.key(index)
      if (key && LEGACY_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        window.localStorage.removeItem(key)
      }
    }
  } catch {
    // 清理失败不影响当前页面。
  }
}

/** 调用独立后端接口；未配置 Key、超时、网络错误或数据不合法时统一返回 null。 */
export async function fetchWallpaperRecipe(
  request: WallpaperRequest,
): Promise<WallpaperRecipe | null> {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS)

  try {
    const response = await fetch('/api/wallpaper-recipe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: request.title,
        summary: request.summary,
        theme: request.theme,
      }),
      signal: controller.signal,
    })

    if (!response.ok) return null

    const data: unknown = await response.json().catch(() => null)
    return isWallpaperRecipe(data) ? data : null
  } catch {
    return null
  } finally {
    window.clearTimeout(timer)
  }
}
