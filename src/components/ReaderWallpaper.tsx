import { useEffect, useMemo, useState } from 'react'
import AmbientScene from '@/components/AmbientScene'
import { findTheme, type ReaderTheme } from '@/themes'
import type { NovelChapter, NovelProject } from '@/types/novel'
import { analyzeEmotion, type Emotion } from '@/lib/emotion'
import { buildSceneSpec, mixHex } from '@/lib/ambientScene'
import {
  cleanupLegacyWallpaperCache,
  fetchWallpaperRecipe,
  readWallpaperCache,
  writeWallpaperCache,
  type WallpaperRecipe,
  type WallpaperRequest,
} from '@/lib/wallpaper'

type WallpaperMode = 'paper' | 'ambient'

const SLOW = '2400ms ease'

const EMOTION_GLOW: Record<Emotion, string> = {
  calm: '#e5c08b',
  tense: '#efc38a',
  sad: '#c6d2d8',
  warm: '#f4c07c',
  mysterious: '#c9d6d2',
  intense: '#f2c186',
}

function hexToRgba(hex: string, alpha: number) {
  const value = hex.replace('#', '')
  if (value.length !== 6) return `rgba(244, 240, 231, ${alpha})`
  const r = Number.parseInt(value.slice(0, 2), 16)
  const g = Number.parseInt(value.slice(2, 4), 16)
  const b = Number.parseInt(value.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/**
 * 阅读页氛围壁纸：只要主题仍为“自动匹配”就启用，手动选过任意预设则让位给预设。
 * 场景层纯装饰、不拦截指针事件；正文卡片仍保持原有高不透明实底。
 */
export default function ReaderWallpaper({
  project,
  theme,
  chapter,
}: {
  project: NovelProject
  theme: ReaderTheme
  chapter?: NovelChapter
}) {
  const eligible = useMemo(() => !findTheme(project.themeId), [project.themeId])

  const wallpaperRequest = useMemo<WallpaperRequest>(() => {
    const themeText = [
      project.category,
      ...(project.categories ?? []),
      ...(project.tags ?? []),
    ]
      .filter(Boolean)
      .join(' ')
    return {
      title: project.title,
      summary: project.description.trim().slice(0, 400),
      theme: themeText,
    }
  }, [project.title, project.description, project.category, project.categories, project.tags])

  const [recipe, setRecipe] = useState<WallpaperRecipe | null>(() =>
    eligible ? readWallpaperCache(wallpaperRequest) : null,
  )
  const [mode, setMode] = useState<WallpaperMode>('ambient')

  useEffect(() => {
    cleanupLegacyWallpaperCache()
  }, [])

  useEffect(() => {
    if (!eligible || recipe) return

    let cancelled = false
    fetchWallpaperRecipe(wallpaperRequest).then((result) => {
      // 失败时保持 null，渲染会自动使用本地完整场景兜底。
      if (cancelled || !result) return
      writeWallpaperCache(wallpaperRequest, result)
      setRecipe(result)
    })

    return () => {
      cancelled = true
    }
  }, [eligible, recipe, wallpaperRequest])

  // 场景完全由书名/简介/题材 + AI 配方解析，新建作品无需改代码即可自动生效。

  const emotionSource = useMemo(() => {
    const content = chapter?.content?.trim()
    if (content) return `${chapter?.title ?? ''}\n\n${content}`
    return [
      project.title,
      project.description,
      project.category,
      ...(project.categories ?? []),
    ]
      .filter(Boolean)
      .join('\n\n')
  }, [chapter, project.title, project.description, project.category, project.categories])

  const emotion: Emotion = useMemo(() => analyzeEmotion(emotionSource), [emotionSource])

  // 章节情绪也参与氛围配方：补充雨/雾/光等抽象天气。
  const spec = useMemo(() => buildSceneSpec(project, recipe, emotion), [project, recipe, emotion])
  const scenePalette = useMemo(() => {
    const target = EMOTION_GLOW[emotion]
    // 深海保持蓝青冷光，只做很轻微的暖冷过渡。
    if (spec.tone === 'deepsea') {
      return {
        ...spec.palette,
        glow: mixHex(spec.palette.glow, target, 0.18),
        glowSoft: mixHex(spec.palette.glowSoft, target, 0.12),
      }
    }
    return {
      ...spec.palette,
      glow: mixHex(spec.palette.glow, target, 0.3),
      glowSoft: mixHex(spec.palette.glowSoft, target, 0.2),
    }
  }, [spec, emotion])
  const atmosphere = Math.min(0.9, Math.max(0.66, 0.68 + spec.opacity * 0.62))
  const quiet = !chapter?.content?.trim()

  if (!eligible) return null

  const ambient = mode === 'ambient'

  return (
    <>
      <div
        aria-hidden="true"
        style={{
          // 固定铺满视口：长章节滚动时氛围层仍然完整，不会被拉长到整页高度。
          position: 'fixed',
          inset: 0,
          zIndex: 0,
          pointerEvents: 'none',
          overflow: 'hidden',
        }}
      >
        {ambient && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              opacity: atmosphere,
              transition: `opacity ${SLOW}`,
            }}
          >
            <AmbientScene spec={spec} palette={scenePalette} emotion={emotion} quiet={quiet} />
          </div>
        )}

        {/* 只在正文卡片背后做局部提亮，顶部标题区、左右边缘和底部保持场景可见 */}
        {ambient && (
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: '300px',
              bottom: '110px',
              width: 'min(900px, 88vw)',
              transform: 'translateX(-50%)',
              background: `radial-gradient(ellipse 50% 48% at 50% 38%, ${hexToRgba(theme.bg, 0.88)} 0%, ${hexToRgba(theme.bg, 0.58)} 46%, ${hexToRgba(theme.bg, 0.12)} 72%, transparent 100%)`,
              filter: 'blur(8px)',
              transition: `opacity ${SLOW}`,
            }}
          />
        )}
      </div>

      <div className="fixed bottom-5 right-4 z-30 sm:bottom-6 sm:right-6">
        <div
          role="group"
          aria-label="阅读页背景切换"
          className="flex items-center gap-1 rounded-full border border-stone-300/80 bg-white/90 p-1 shadow-[0_6px_20px_rgba(62,62,47,0.12)] backdrop-blur"
        >
          <button
            type="button"
            aria-pressed={mode === 'paper'}
            onClick={() => setMode('paper')}
            className={`rounded-full px-3 py-1.5 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
              mode === 'paper'
                ? 'bg-teal-900 text-white'
                : 'text-stone-600 hover:bg-stone-100 hover:text-teal-950'
            }`}
          >
            纸墨
          </button>
          <button
            type="button"
            aria-pressed={mode === 'ambient'}
            onClick={() => setMode('ambient')}
            className={`rounded-full px-3 py-1.5 text-xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
              mode === 'ambient'
                ? 'bg-teal-900 text-white'
                : 'text-stone-600 hover:bg-stone-100 hover:text-teal-950'
            }`}
          >
            轻氛围
          </button>
        </div>
      </div>
    </>
  )
}
