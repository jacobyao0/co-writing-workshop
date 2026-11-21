export type NovelCategory = '幻想' | '悬疑' | '校园' | '科幻'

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
  description: string
  worldview: string
  tags: string[]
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
