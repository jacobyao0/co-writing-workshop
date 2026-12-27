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

/** 长篇续写的轻量故事记忆，挂在作品上随作品保存与同步。 */
export interface StoryBible {
  mainline: string
  coreSettings: string
  style: string
  hardRules: string[]
}

export interface ChapterSummary {
  chapterId: string
  chapterTitle: string
  /** 章节正文哈希，用于判断摘要是否过期。 */
  contentHash: string
  time: string
  place: string
  characters: string[]
  events: string
  outcome: string
  cliffhanger: string
  summary: string
  updatedAt: string
}

export interface CharacterLedgerEntry {
  name: string
  location: string
  goal: string
  abilities: string
  relationships: string
  alive: boolean
  present: boolean
  /** 角色已经知道的信息。 */
  known: string
  /** 角色尚不知道、续写不得让其说破的信息。 */
  unknown: string
  updatedAt: string
}

export interface FactEntry {
  id: string
  text: string
  type: 'event' | 'place' | 'timeline' | 'rule'
  chapterId: string
  createdAt: string
}

export interface ForeshadowingEntry {
  id: string
  content: string
  chapterId: string
  status: 'open' | 'resolved'
  resolvedChapterId?: string
  updatedAt: string
}

export interface StoryLedger {
  characters: CharacterLedgerEntry[]
  facts: FactEntry[]
  foreshadowing: ForeshadowingEntry[]
}

export interface StoryMemory {
  version: number
  storyBible: StoryBible
  chapterSummaries: ChapterSummary[]
  ledger: StoryLedger
  /** 上一章结尾 2-4 段原文。 */
  lastChapterTail: string
  meta: {
    version: number
    updatedAt: string
    lastChapterId: string
    lastChapterTitle: string
  }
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
  /** 长篇续写记忆；旧作品首次续写时懒创建。 */
  memory?: StoryMemory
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
  /** 续写时由前端组装并裁剪过的长期记忆上下文。 */
  memoryContext?: string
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
