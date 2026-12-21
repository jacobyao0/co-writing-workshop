import type { CSSProperties } from 'react'
import type { NovelProject } from '@/types/novel'
import bgPaper from '@/assets/theme-bg/paper.jpg'
import bgFantasy from '@/assets/theme-bg/fantasy.jpg'
import bgWuxia from '@/assets/theme-bg/wuxia.jpg'
import bgMystery from '@/assets/theme-bg/mystery.jpg'
import bgCampus from '@/assets/theme-bg/campus.jpg'
import bgScifi from '@/assets/theme-bg/scifi.jpg'
import bgUrban from '@/assets/theme-bg/urban.jpg'

/**
 * 阅读主题库：每个主题定义一张背景壁纸和一套配色。
 * image —— 背景壁纸（构建时由 Vite 处理路径）
 * bg    —— 页面底色（同时用作壁纸上方的遮罩色，保证文字可读）
 * card  —— 正文卡片 / 面板底色
 * panel —— 顶栏等横条面板底色
 * accent —— 点缀色（小标题、装饰线）
 */
export interface ReaderTheme {
  id: string
  name: string
  image: string
  bg: string
  card: string
  panel: string
  accent: string
  keywords: string[]
}

export const DEFAULT_THEME_ID = 'paper'

export const READER_THEMES: ReaderTheme[] = [
  {
    id: DEFAULT_THEME_ID,
    name: '纸墨默认',
    image: bgPaper,
    bg: '#f4f0e7',
    card: '#fffdf7',
    panel: '#f4f0e7',
    accent: '#134e4a',
    keywords: [],
  },
  {
    id: 'fantasy',
    name: '仙侠玄幻',
    image: bgFantasy,
    bg: '#f2ecfa',
    card: '#fbf9ff',
    panel: '#f2ecfa',
    accent: '#6d4fc2',
    keywords: ['仙', '玄幻', '修真', '魔法', '奇幻', '妖', '魔道', '灵力', '异世', '幻想'],
  },
  {
    id: 'wuxia',
    name: '武侠古风',
    image: bgWuxia,
    bg: '#edf1e8',
    card: '#fbfdf6',
    panel: '#edf1e8',
    accent: '#3f6b4f',
    keywords: ['古', '侠', '江湖', '王朝', '将军', '宫廷', '穿越', '王爷', '殿下', '修行'],
  },
  {
    id: 'mystery',
    name: '悬疑推理',
    image: bgMystery,
    bg: '#e9edf1',
    card: '#f7f9fb',
    panel: '#e9edf1',
    accent: '#46566a',
    keywords: ['悬疑', '谜', '案', '凶', '罪', '侦', '惊悚', '诡异', '恐怖', '怪谈', '推理'],
  },
  {
    id: 'campus',
    name: '校园青春',
    image: bgCampus,
    bg: '#edf5f9',
    card: '#fafeff',
    panel: '#edf5f9',
    accent: '#3a7ca5',
    keywords: ['校园', '青春', '大学', '高中', '少年', '同学', '毕业季', '教室'],
  },
  {
    id: 'scifi',
    name: '科幻未来',
    image: bgScifi,
    bg: '#e8edf6',
    card: '#f8fafd',
    panel: '#e8edf6',
    accent: '#4a5fa5',
    keywords: ['科幻', '未来', '星际', '机械', 'AI', '人工智能', '末日', '赛博', '太空', '机器人', '银河'],
  },
  {
    id: 'urban',
    name: '都市情感',
    image: bgUrban,
    bg: '#f7f1ec',
    card: '#fffaf5',
    panel: '#f7f1ec',
    accent: '#b0593a',
    keywords: ['都市', '职场', '爱情', '恋爱', '情感', '婚', '现言', '豪门', '逆袭'],
  },
]

export function findTheme(themeId: string | undefined): ReaderTheme | undefined {
  return READER_THEMES.find((theme) => theme.id === themeId)
}

/**
 * 根据分类 + 标题 + 简介的关键词自动匹配主题。
 * 分类完全命中主题名的权重最高，其次按关键词出现次数取最多者。
 */
export function matchThemeId(project: Pick<NovelProject, 'title' | 'category' | 'categories' | 'description'>): string {
  const categories = [project.category, ...(project.categories ?? [])].filter(Boolean)
  const text = `${project.title} ${project.description}`

  let bestId = DEFAULT_THEME_ID
  let bestScore = 0
  for (const theme of READER_THEMES) {
    if (theme.id === DEFAULT_THEME_ID) continue
    let score = 0
    for (const category of categories) {
      if (theme.name.includes(category) || category.includes(theme.name.slice(0, 2))) score += 3
    }
    for (const keyword of theme.keywords) {
      if (text.includes(keyword)) score += 1
    }
    if (score > bestScore) {
      bestScore = score
      bestId = theme.id
    }
  }
  return bestId
}

/** 作品的主题：手动选过就用选中的，否则自动匹配。 */
export function getThemeForProject(project: NovelProject): ReaderTheme {
  const manual = findTheme(project.themeId)
  if (manual) return manual
  return findTheme(matchThemeId(project)) ?? READER_THEMES[0]
}

/** 把 #rrggbb 转成带透明度的 rgba()。 */
function hexToRgba(hex: string, alpha: number): string {
  const value = hex.replace('#', '')
  const r = parseInt(value.slice(0, 2), 16)
  const g = parseInt(value.slice(2, 4), 16)
  const b = parseInt(value.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/** 生成页面背景样式：主题壁纸 + 同色系半透明遮罩，保证正文可读。 */
export function themeBackgroundStyle(theme: ReaderTheme): CSSProperties {
  return {
    backgroundImage: `linear-gradient(${hexToRgba(theme.bg, 0.78)}, ${hexToRgba(theme.bg, 0.9)}), url(${theme.image})`,
    backgroundSize: 'cover',
    backgroundPosition: 'center 25%',
    backgroundAttachment: 'scroll',
  }
}

/** 生成挂在容器上的 CSS 变量样式。 */
export function themeVars(theme: ReaderTheme): CSSProperties {
  return {
    '--t-bg': theme.bg,
    '--t-card': theme.card,
    '--t-panel': theme.panel,
    '--t-accent': theme.accent,
  } as CSSProperties
}
