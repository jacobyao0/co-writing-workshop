import { sampleProjects } from '@/data/sampleData'
import type { AiGenerateResult, GenerationRecord, GenerationRequest, NovelProject } from '@/types/novel'

const PROJECT_STORAGE_KEY = 'co-writing-workshop.projects.v1'
const GENERATION_STORAGE_KEY = 'co-writing-workshop.generations.v1'

function cloneSampleProjects() {
  return sampleProjects.map((project) => ({
    ...project,
    tags: [...project.tags],
    characters: project.characters.map((character) => ({ ...character })),
    chapters: project.chapters.map((chapter) => ({ ...chapter })),
  }))
}

function isNovelProject(value: unknown): value is NovelProject {
  if (!value || typeof value !== 'object') return false

  const project = value as Partial<NovelProject>
  return (
    typeof project.id === 'string' &&
    typeof project.title === 'string' &&
    typeof project.description === 'string' &&
    typeof project.worldview === 'string' &&
    Array.isArray(project.tags) &&
    Array.isArray(project.characters) &&
    Array.isArray(project.chapters)
  )
}

function readProjects(): NovelProject[] {
  try {
    const raw = window.localStorage.getItem(PROJECT_STORAGE_KEY)
    if (!raw) {
      const samples = cloneSampleProjects()
      window.localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(samples))
      return samples
    }

    const parsed: unknown = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.every(isNovelProject)) {
      return parsed
    }

    const samples = cloneSampleProjects()
    window.localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(samples))
    return samples
  } catch {
    return cloneSampleProjects()
  }
}

function writeProjects(projects: NovelProject[]) {
  window.localStorage.setItem(PROJECT_STORAGE_KEY, JSON.stringify(projects))
}

export function listProjects(): NovelProject[] {
  return readProjects().sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
}

export function getProject(projectId: string): NovelProject | undefined {
  return readProjects().find((project) => project.id === projectId)
}

export function saveProject(project: NovelProject) {
  const projects = readProjects()
  const index = projects.findIndex((item) => item.id === project.id)

  if (index >= 0) {
    projects[index] = project
  } else {
    projects.unshift(project)
  }

  writeProjects(projects)
  return project
}

export function listGenerationRecords(projectId: string): GenerationRecord[] {
  try {
    const raw = window.localStorage.getItem(GENERATION_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    if (!Array.isArray(parsed)) return []

    return (parsed as GenerationRecord[]).filter((record) => record.projectId === projectId)
  } catch {
    return []
  }
}

export function saveGenerationRecord(record: GenerationRecord) {
  try {
    const raw = window.localStorage.getItem(GENERATION_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    const records = Array.isArray(parsed) ? (parsed as GenerationRecord[]) : []
    window.localStorage.setItem(GENERATION_STORAGE_KEY, JSON.stringify([record, ...records]))
  } catch {
    // 写入失败时不阻断阅读功能；真实存储方案由数据模块统一处理。
  }
}

export interface AiServiceStatus {
  ok: boolean
  configured: boolean
  model?: string
}

/** 查询本地 AI 服务状态；后端未启动时返回 null。 */
export async function getAiStatus(): Promise<AiServiceStatus | null> {
  try {
    const response = await fetch('/api/health')
    if (!response.ok) return null
    const data = (await response.json()) as { aiConfigured?: boolean; model?: string }
    return { ok: true, configured: Boolean(data.aiConfigured), model: data.model }
  } catch {
    return null
  }
}

/** 调用本地后端的 POST /api/ai/generate，由服务端持有 API Key 并请求真实模型。 */
export async function generateNovelContent(request: GenerationRequest): Promise<AiGenerateResult> {
  try {
    const response = await fetch('/api/ai/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    })

    const data = (await response.json().catch(() => ({}))) as { content?: string; error?: string }

    if (!response.ok) {
      return { ok: false, error: data.error ?? `AI 服务返回错误（${response.status}）` }
    }
    if (!data.content) {
      return { ok: false, error: 'AI 服务没有返回内容，请稍后重试。' }
    }
    return { ok: true, content: data.content }
  } catch {
    return {
      ok: false,
      error: '无法连接 AI 服务。请确认本地服务已启动（npm run dev:server），再刷新页面重试。',
    }
  }
}
