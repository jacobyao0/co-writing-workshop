/**
 * 阅读页自动氛围：方向 A —— 抽象情绪 / 色调氛围。
 *
 * 只从 title + summary + theme（分类/标签）+ 章节情绪 提取「色调 + 抽象天气 + 抽象底景」，
 * 不再还原书名里的鲸鱼、钟楼、古寺、灯塔、码头、高楼等具象物体。
 * 所有规则都是通用关键词，不含书名或 bookId 写死分支。
 */

import type { Emotion } from '@/lib/emotion'
import type { NovelProject } from '@/types/novel'
import type { WallpaperRecipe } from '@/lib/wallpaper'

export type SceneTone =
  | 'deepsea'
  | 'wasteland'
  | 'harbor'
  | 'ancient'
  | 'scifi'
  | 'urban'
  | 'classroom'
  | 'bookstore'
  | 'generic'

/** 底色结构：深海 / 水面 / 山野 / 星空 / 室内 / 暮色。 */
export type BackdropKind = 'deep' | 'water' | 'land' | 'space' | 'indoor' | 'dusk'

export interface ScenePalette {
  skyTop: string
  skyBottom: string
  water: string
  deep: string
  mist: string
  silhouette: string
  glow: string
  glowSoft: string
}

export interface SceneSpec {
  tone: SceneTone
  backdrop: BackdropKind
  /** 抽象图层：fog / rain / snow / stars / petals / bubbles / glow / mountains / horizon / waves / cloud */
  motifs: string[]
  palette: ScenePalette
  opacity: number
  /** 由作品文字派生的稳定种子，让同题材作品也有细微差异。 */
  seed: number
  /** 只压暗、加雾，不改变抽象主体。 */
  chill: boolean
}

const TONE_PRESETS: Record<SceneTone, ScenePalette> = {
  deepsea: {
    skyTop: '#7fa3ae',
    skyBottom: '#426c7b',
    water: '#224b59',
    deep: '#091e28',
    mist: '#b6d3d9',
    silhouette: '#0c2732',
    glow: '#7fd4cf',
    glowSoft: '#c4efe9',
  },
  wasteland: {
    skyTop: '#aab8bd',
    skyBottom: '#879aa2',
    water: '#667a83',
    deep: '#334148',
    mist: '#ccd6d9',
    silhouette: '#3a4950',
    glow: '#dcccae',
    glowSoft: '#f0e6d3',
  },
  harbor: {
    skyTop: '#dfe9f4',
    skyBottom: '#b0c5d8',
    water: '#7e9bb2',
    deep: '#354f62',
    mist: '#e9f1f7',
    silhouette: '#2c4253',
    glow: '#e0a66c',
    glowSoft: '#f7ddbe',
  },
  ancient: {
    skyTop: '#e2ebe6',
    skyBottom: '#b2c7c0',
    water: '#7c9790',
    deep: '#2b413b',
    mist: '#eaf2ed',
    silhouette: '#2b3e37',
    glow: '#e8dfb4',
    glowSoft: '#f7efcf',
  },
  scifi: {
    skyTop: '#dfe9f6',
    skyBottom: '#a6bcd6',
    water: '#6d89a6',
    deep: '#243a53',
    mist: '#e6eef8',
    silhouette: '#28405a',
    glow: '#a9d9e8',
    glowSoft: '#e3f5f9',
  },
  urban: {
    skyTop: '#e7e2db',
    skyBottom: '#b7b3ab',
    water: '#8a867e',
    deep: '#3b3934',
    mist: '#f0ece5',
    silhouette: '#383631',
    glow: '#e2b57c',
    glowSoft: '#f6dfbd',
  },
  classroom: {
    skyTop: '#e3eae9',
    skyBottom: '#b6c7c5',
    water: '#748b88',
    deep: '#293937',
    mist: '#eaf1ef',
    silhouette: '#263634',
    glow: '#e6f2f4',
    glowSoft: '#f4fafb',
  },
  bookstore: {
    skyTop: '#f1e8d9',
    skyBottom: '#ddcdb2',
    water: '#a58c70',
    deep: '#3b2e23',
    mist: '#f9f2e6',
    silhouette: '#4b382a',
    glow: '#e2a75f',
    glowSoft: '#f9e2ba',
  },
  generic: {
    skyTop: '#eae6df',
    skyBottom: '#c6c1b7',
    water: '#a29d91',
    deep: '#47453f',
    mist: '#f2efe8',
    silhouette: '#393832',
    glow: '#d5b58a',
    glowSoft: '#f3e1c8',
  },
}

type ShapeMotif = 'mountains' | 'horizon' | 'waves' | 'cloud'
type WeatherMotif = 'fog' | 'rain' | 'snow' | 'stars' | 'petals' | 'bubbles' | 'glow'

const ABSTRACT_MOTIFS = new Set<string>([
  'mountains',
  'horizon',
  'waves',
  'cloud',
  'fog',
  'rain',
  'snow',
  'stars',
  'petals',
  'bubbles',
  'glow',
])

interface MoodRule {
  tone: SceneTone
  test: RegExp
  shapes: ShapeMotif[]
  weather: WeatherMotif[]
}

/** 题材只决定色调与天气倾向，不再决定具象物体。 */
const MOOD_RULES: MoodRule[] = [
  {
    tone: 'deepsea',
    test: /鲸落|鲸|深海|海沟|海底|远洋|海渊/,
    shapes: ['horizon', 'cloud'],
    weather: ['bubbles', 'glow', 'fog'],
  },
  {
    tone: 'wasteland',
    test: /荒原|废土|废墟|末世|孤城|钟楼|遗迹|荒漠|戈壁/,
    shapes: ['horizon', 'mountains'],
    weather: ['fog', 'glow'],
  },
  {
    tone: 'classroom',
    test: /教室|校园|学校|走廊|黑板|课桌|晚自习|宿舍|操场|上课|放学/,
    shapes: ['horizon'],
    weather: ['fog', 'glow'],
  },
  {
    tone: 'bookstore',
    test: /书店|图书馆|书架|书页|旧书|藏书|书房|风铃/,
    shapes: ['horizon'],
    weather: ['glow', 'fog'],
  },
  {
    tone: 'harbor',
    test: /灯塔|海港|港口|码头|栈桥|潮汐|帆船|渔村|海边|海岸|漩涡|暗流|风暴|海浪|渡口/,
    shapes: ['waves', 'horizon'],
    weather: ['fog', 'glow'],
  },
  {
    tone: 'ancient',
    test: /仙侠|武侠|修真|江湖|古寺|寺院|铜铃|钟声|远山|云海|剑|侠|王朝|客栈|山门/,
    shapes: ['mountains', 'cloud'],
    weather: ['fog', 'glow'],
  },
  {
    tone: 'scifi',
    test: /科幻|星际|太空|赛博|未来城市|飞船|空间站|机器人|银河|量子|机甲/,
    shapes: ['horizon', 'cloud'],
    weather: ['stars', 'glow', 'fog'],
  },
  {
    tone: 'urban',
    test: /都市|职场|爱情|恋爱|公司|地铁|公寓|咖啡|写字楼|城市|街道|高楼|霓虹/,
    shapes: ['horizon'],
    weather: ['glow', 'fog'],
  },
]

/** 文字里的天气暗示：只提取抽象粒子，不提取具体物体。 */
const WEATHER_RULES: Array<{ test: RegExp; motifs: WeatherMotif[] }> = [
  { test: /雨|雷|暴雨|细雨|雨夜/, motifs: ['rain'] },
  { test: /雪|霜|冰|寒/, motifs: ['snow'] },
  { test: /雾气|薄雾|浓雾|迷雾|烟雾|水汽|雾/, motifs: ['fog'] },
  { test: /星空|星辰|星座|星海|群星|夜星|星/, motifs: ['stars'] },
  { test: /花瓣|落花|樱花|桃花|落英|花雨/, motifs: ['petals'] },
  { test: /气泡|深海|海底|鲸|海沟/, motifs: ['bubbles'] },
  { test: /月光|月色|灯|烛|火|光线|暖光|铃/, motifs: ['glow'] },
]

/** 题材底色之外，再从标题/简介提取柔和底景。 */
const SHAPE_RULES: Array<{ test: RegExp; motifs: ShapeMotif[] }> = [
  { test: /远山|山岭|山峰|群山|山影|云海|山/, motifs: ['mountains'] },
  { test: /海|湖|河|江|荒原|地平线|天际|远方/, motifs: ['horizon'] },
  { test: /海浪|潮汐|浪|水面|波纹|漩涡|暗流/, motifs: ['waves'] },
  { test: /云|雾|烟/, motifs: ['cloud'] },
]

const CHILL_RULE = /恐怖|惊悚|悬疑|诡异|灵异|鬼|血腥|阴森|黑暗|噩梦|诅咒|绝望/

/** AI 配方里的具象 motif 一律降级成抽象图层，避免任何地标/高楼被画出来。 */
const AI_MOTIF_MAP: Record<string, string> = {
  fog: 'fog',
  mist: 'fog',
  rain: 'rain',
  snow: 'snow',
  star: 'stars',
  stars: 'stars',
  petals: 'petals',
  flower: 'petals',
  bubble: 'bubbles',
  bubbles: 'bubbles',
  glow: 'glow',
  lightshaft: 'glow',
  lightbeam: 'glow',
  lighthouse: 'glow',
  lamp: 'glow',
  streetlight: 'glow',
  moon: 'glow',
  mountains: 'mountains',
  mountain: 'mountains',
  horizon: 'horizon',
  cloud: 'cloud',
  clouds: 'cloud',
  wave: 'waves',
  waves: 'waves',
  pier: 'waves',
  boat: 'waves',
  vortex: 'waves',
  city: 'glow',
  tower: 'glow',
  window: 'glow',
  bookshelf: 'glow',
  book: 'glow',
  signboard: 'glow',
  whale: 'bubbles',
  seabed: 'horizon',
  plankton: 'stars',
}

const EMOTION_WEATHER: Partial<Record<Emotion, WeatherMotif[]>> = {
  tense: ['rain', 'fog'],
  intense: ['rain'],
  mysterious: ['fog'],
  sad: ['fog'],
  warm: ['glow'],
  calm: ['glow'],
}

/** 低落章节只在室外气质题材补充细雨，室内/深海不硬塞雨丝。 */
const RAIN_TONES = new Set<SceneTone>(['harbor', 'urban', 'wasteland', 'ancient', 'generic'])

function projectText(project: NovelProject): string {
  return [
    project.title,
    project.description,
    project.category,
    ...(project.categories ?? []),
    ...(project.tags ?? []),
  ]
    .filter(Boolean)
    .join(' ')
}

function uniq(list: string[]): string[] {
  const result: string[] = []
  for (const item of list) {
    if (item && !result.includes(item)) result.push(item)
  }
  return result
}

function toAbstractMotifs(motifs: readonly string[]): string[] {
  const result: string[] = []
  for (const raw of motifs) {
    if (typeof raw !== 'string') continue
    const mapped = AI_MOTIF_MAP[raw.trim().toLowerCase()]
    if (mapped && !result.includes(mapped)) result.push(mapped)
  }
  return result
}

const TONE_SHAPES: Record<SceneTone, ShapeMotif[]> = {
  deepsea: ['horizon', 'cloud'],
  wasteland: ['horizon', 'mountains'],
  harbor: ['waves', 'horizon'],
  ancient: ['mountains', 'cloud'],
  scifi: ['horizon', 'cloud'],
  urban: ['horizon'],
  classroom: ['horizon'],
  bookstore: ['horizon'],
  generic: ['mountains', 'cloud'],
}

const TONE_WEATHER: Record<SceneTone, WeatherMotif[]> = {
  deepsea: ['bubbles', 'glow', 'fog'],
  wasteland: ['fog', 'glow'],
  harbor: ['fog', 'glow'],
  ancient: ['fog', 'glow'],
  scifi: ['stars', 'glow', 'fog'],
  urban: ['glow', 'fog'],
  classroom: ['fog', 'glow'],
  bookstore: ['glow', 'fog'],
  generic: ['fog', 'glow'],
}

const TONE_BACKDROP: Record<SceneTone, BackdropKind> = {
  deepsea: 'deep',
  wasteland: 'land',
  harbor: 'water',
  ancient: 'land',
  scifi: 'space',
  urban: 'dusk',
  classroom: 'indoor',
  bookstore: 'indoor',
  generic: 'land',
}

function parseHex(hex: string): [number, number, number] | null {
  const value = hex.replace('#', '')
  if (!/^[0-9a-f]{6}$/i.test(value)) return null
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ]
}

function toHex([r, g, b]: [number, number, number]): string {
  const clamp = (value: number) => Math.max(0, Math.min(255, Math.round(value)))
  return `#${[r, g, b]
    .map((value) => clamp(value).toString(16).padStart(2, '0'))
    .join('')}`
}

export function mixHex(from: string, to: string, amount: number): string {
  const a = parseHex(from)
  const b = parseHex(to)
  if (!a || !b) return from
  const ratio = Math.max(0, Math.min(1, amount))
  return toHex([
    a[0] + (b[0] - a[0]) * ratio,
    a[1] + (b[1] - a[1]) * ratio,
    a[2] + (b[2] - a[2]) * ratio,
  ])
}

function rgbToHsl(hex: string): { h: number; s: number; l: number } | null {
  const rgb = parseHex(hex)
  if (!rgb) return null
  const [r, g, b] = rgb.map((value) => value / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  const l = (max + min) / 2
  if (delta === 0) return { h: 0, s: 0, l }

  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min)
  let h = 0
  if (max === r) h = ((g - b) / delta + (g < b ? 6 : 0)) * 60
  else if (max === g) h = ((b - r) / delta + 2) * 60
  else h = ((r - g) / delta + 4) * 60

  return { h, s, l }
}

function luminance(hex: string): number {
  const rgb = parseHex(hex)
  if (!rgb) return 0.5
  return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255
}

function isViolet(hex: string): boolean {
  const hsl = rgbToHsl(hex)
  if (!hsl) return false
  return hsl.h >= 242 && hsl.h <= 336 && hsl.s > 0.16
}

function findWarmColor(colors: string[]): string | undefined {
  return colors.find((color) => {
    const hsl = rgbToHsl(color)
    if (!hsl) return false
    return (hsl.h <= 55 || hsl.h >= 344) && hsl.s >= 0.12 && hsl.l > 0.25 && hsl.l < 0.88
  })
}

function isWarmHue(hex: string): boolean {
  const hsl = rgbToHsl(hex)
  if (!hsl) return false
  return (hsl.h <= 58 || hsl.h >= 342) && hsl.s > 0.2
}

/**
 * 把 AI 的低饱和配色与题材预设融合；深海强制使用预设，保持幽暗蓝青。
 */
export function buildScenePalette(
  recipe: WallpaperRecipe | null | undefined,
  tone: SceneTone,
): ScenePalette {
  const preset = TONE_PRESETS[tone]
  if (tone === 'deepsea') return preset

  const source = (recipe?.palette ?? [])
    .filter((color) => /^#[0-9a-f]{6}$/i.test(color))
    .filter((color) => !isViolet(color))

  if (source.length < 3) return preset

  const coolSource = source.filter((color) => !isWarmHue(color))
  const structural = coolSource.length >= 3 ? coolSource : source
  const sorted = [...structural].sort((a, b) => luminance(a) - luminance(b))
  const dark = sorted[0]
  const mid = sorted[Math.floor((sorted.length - 1) / 2)]
  const light = sorted[sorted.length - 1]
  const warm = findWarmColor(source) ?? preset.glow

  const mixToPreset = (aiValue: string, presetValue: string, amount = 0.5) =>
    mixHex(aiValue, presetValue, amount)

  return {
    skyTop: mixToPreset(mixHex(light, mid, 0.4), preset.skyTop),
    skyBottom: mixToPreset(mixHex(mid, '#ffffff', 0.12), preset.skyBottom),
    water: mixToPreset(mixHex(mid, dark, 0.36), preset.water),
    deep: mixToPreset(mixHex(dark, '#151a1e', 0.18), preset.deep),
    mist: mixToPreset(mixHex(light, '#ffffff', 0.52), preset.mist),
    silhouette: mixToPreset(mixHex(dark, '#101619', 0.24), preset.silhouette),
    glow: mixToPreset(warm, preset.glow, 0.4),
    glowSoft: mixToPreset(mixHex(warm, '#ffffff', 0.55), preset.glowSoft, 0.4),
  }
}

function applyChill(palette: ScenePalette, chill: boolean): ScenePalette {
  if (!chill) return palette
  return {
    skyTop: mixHex(palette.skyTop, '#c3ced6', 0.24),
    skyBottom: mixHex(palette.skyBottom, '#81909b', 0.26),
    water: mixHex(palette.water, '#3d4e59', 0.28),
    deep: mixHex(palette.deep, '#101a21', 0.3),
    mist: mixHex(palette.mist, '#d9e2e8', 0.22),
    silhouette: mixHex(palette.silhouette, '#16222b', 0.28),
    glow: mixHex(palette.glow, '#c0a273', 0.2),
    glowSoft: mixHex(palette.glowSoft, '#e5dcc9', 0.16),
  }
}

export function hashSceneText(source: string): number {
  let hash = 2166136261
  for (let index = 0; index < source.length; index += 1) {
    hash = Math.imul(hash ^ source.charCodeAt(index), 16777619)
  }
  return hash >>> 0
}

function collectWeather(text: string): WeatherMotif[] {
  const weather: WeatherMotif[] = []
  for (const rule of WEATHER_RULES) {
    if (rule.test.test(text)) {
      for (const motif of rule.motifs) {
        if (!weather.includes(motif)) weather.push(motif)
      }
    }
  }
  return weather
}

function collectShapes(text: string): ShapeMotif[] {
  const shapes: ShapeMotif[] = []
  for (const rule of SHAPE_RULES) {
    if (rule.test.test(text)) {
      for (const motif of rule.motifs) {
        if (!shapes.includes(motif)) shapes.push(motif)
      }
    }
  }
  return shapes
}

/**
 * 解析作品的抽象氛围：色调 + 天气粒子 + 边缘底景。
 * recipe 可为空；emotion 来自章节情绪轨道，用于补充雨/雾/光。
 */
export function buildSceneSpec(
  project: NovelProject,
  recipe?: WallpaperRecipe | null,
  emotion?: Emotion,
): SceneSpec {
  // 标题、简介、分类、标签一起提取；简介为空时仍能命中标题与题材。
  const text = projectText(project)
  const rule = MOOD_RULES.find((item) => item.test.test(text))
  const tone: SceneTone = rule?.tone ?? 'generic'
  const chill = CHILL_RULE.test(text) || emotion === 'mysterious' || emotion === 'sad'

  const shapes = uniq([...(rule?.shapes ?? TONE_SHAPES[tone]), ...collectShapes(text)]) as ShapeMotif[]
  const weather = uniq([
    ...(rule?.weather ?? TONE_WEATHER[tone]),
    ...collectWeather(text),
    ...(emotion ? (EMOTION_WEATHER[emotion] ?? []) : []),
  ]) as WeatherMotif[]

  if (emotion === 'sad' && RAIN_TONES.has(tone) && !weather.includes('rain')) {
    weather.push('rain')
  }

  // AI 配方只取抽象映射，任何具象物体都会降级为光晕/水波/气泡等抽象层。
  const aiAbstract = toAbstractMotifs(recipe?.motifs ?? [])

  let motifs = uniq([...shapes, ...weather, ...aiAbstract]).filter((motif) =>
    ABSTRACT_MOTIFS.has(motif),
  )

  if (tone === 'deepsea') {
    // 深海只需要暗蓝青渐变 + 微光点 + 气泡感，不要雨丝、花瓣或任何地标。
    motifs = motifs.filter((motif) => motif !== 'rain' && motif !== 'petals' && motif !== 'snow')
    for (const motif of ['bubbles', 'glow', 'fog', 'horizon']) {
      if (!motifs.includes(motif)) motifs.push(motif)
    }
  }

  if (motifs.length === 0) {
    motifs = ['mountains', 'cloud', 'fog', 'glow']
  }

  const seedSource = [
    project.title,
    project.description,
    project.category,
    ...(project.categories ?? []),
    ...(project.tags ?? []),
  ].join('\u0000')

  return {
    tone,
    backdrop: TONE_BACKDROP[tone],
    motifs: motifs.slice(0, 7),
    palette: applyChill(buildScenePalette(recipe, tone), chill),
    opacity: Math.min(0.35, Math.max(0.1, recipe?.opacity ?? (tone === 'deepsea' ? 0.26 : 0.2))),
    seed: hashSceneText(seedSource),
    chill,
  }
}
