export const DEFAULT_CATEGORIES = ['幻想', '悬疑', '校园', '科幻'] as const

/** 分类保留预设值提示，同时允许用户自定义。 */
export type NovelCategory = (typeof DEFAULT_CATEGORIES)[number] | (string & {})

export interface NovelCharacter {
  id: string
  name: string
  identity: string
  goal: string
  weakness: string
  description: string
}

export interface NovelChapter {
  id: string
  title: string
  content: string
  updatedAt: string
}

export interface NovelProject {
  id: string
  title: string
  category: NovelCategory
  /** 作品选择的完整分类列表；category 仍是主分类，旧数据可缺省。 */
  categories?: string[]
  description: string
  worldview: string
  tags: string[]
  /** 是否收藏；旧数据和示例作品未定义时按 false 处理。 */
  isFavorite?: boolean
  /** 收藏时间戳；未收藏或历史收藏数据可能缺省。 */
  favoritedAt?: number
  /** 阅读主题 id（themes.ts 中的主题）；未设置时按分类和标题自动匹配。 */
  themeId?: string
  author: string
  characters: NovelCharacter[]
  chapters: NovelChapter[]
  createdAt: string
  updatedAt: string
}

export type GenerationType = 'worldview' | 'character' | 'continuation' | 'polish'

export interface GenerationRequest {
  type: GenerationType
  projectId: string
  worldview: string
  characters: string
  previousText: string
  requirement: string
}

export interface GenerationRecord {
  id: string
  projectId: string
  type: GenerationType
  prompt: string
  result: string
  createdAt: string
}

export interface AiGenerateResult {
  ok: boolean
  content?: string
  error?: string
}
