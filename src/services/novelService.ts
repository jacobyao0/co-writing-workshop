import { sampleProjects } from '@/data/sampleData'
import { scheduleCloudSync } from '@/services/syncService'
import { DEFAULT_CATEGORIES } from '@/types/novel'
import type { AiGenerateResult, GenerationRecord, GenerationRequest, NovelProject } from '@/types/novel'

const PROJECT_STORAGE_KEY = 'co-writing-workshop.projects.v1'
const GENERATION_STORAGE_KEY = 'co-writing-workshop.generations.v1'
const CUSTOM_CATEGORY_STORAGE_KEY = 'co-writing-workshop.categories.v1'

const presetCategorySet = new Set<string>(DEFAULT_CATEGORIES)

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
  scheduleCloudSync()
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

/** 更新作品的阅读主题；themeId 传 undefined 表示恢复自动匹配。 */
export function updateProjectTheme(projectId: string, themeId: string | undefined) {
  const projects = readProjects()
  const project = projects.find((item) => item.id === projectId)
  if (!project) return

  if (themeId) {
    project.themeId = themeId
  } else {
    delete project.themeId
  }
  project.updatedAt = new Date().toISOString()
  writeProjects(projects)
}

/** 删除作品，并同步清理该作品关联的生成记录。 */
export function deleteProject(projectId: string) {
  writeProjects(readProjects().filter((project) => project.id !== projectId))

  try {
    const raw = window.localStorage.getItem(GENERATION_STORAGE_KEY)
    if (!raw) return

    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return

    const records = (parsed as GenerationRecord[]).filter(
      (record) => record.projectId !== projectId,
    )
    window.localStorage.setItem(GENERATION_STORAGE_KEY, JSON.stringify(records))
  } catch {
    // 生成记录清理失败不影响作品删除。
  }

  scheduleCloudSync()
}

function readCustomCategories(): string[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_CATEGORY_STORAGE_KEY)
    if (!raw) {
      // 首次使用：把已有作品中使用过的自定义分类迁移进来。
      const migrated = Array.from(
        new Set(
          readProjects()
            .map((project) => project.category.trim())
            .filter((category) => category && !presetCategorySet.has(category)),
        ),
      )
      window.localStorage.setItem(CUSTOM_CATEGORY_STORAGE_KEY, JSON.stringify(migrated))
      return migrated
    }

    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    return Array.from(
      new Set(
        parsed
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter((item) => item && !presetCategorySet.has(item)),
      ),
    )
  } catch {
    return []
  }
}

export function listCustomCategories(): string[] {
  return readCustomCategories()
}

export function addCustomCategory(name: string): string[] {
  const trimmed = name.trim()
  if (!trimmed || presetCategorySet.has(trimmed)) return readCustomCategories()

  const categories = new Set(readCustomCategories())
  categories.add(trimmed)
  const result = Array.from(categories)

  try {
    window.localStorage.setItem(CUSTOM_CATEGORY_STORAGE_KEY, JSON.stringify(result))
  } catch {
    // 分类登记失败不阻断作品保存。
  }
  scheduleCloudSync()
  return result
}

export function removeCustomCategory(name: string): string[] {
  const trimmed = name.trim()
  if (!trimmed || presetCategorySet.has(trimmed)) return readCustomCategories()

  const used = readProjects().some((project) => project.category.trim() === trimmed)
  if (used) return readCustomCategories()

  const result = readCustomCategories().filter((category) => category !== trimmed)
  try {
    window.localStorage.setItem(CUSTOM_CATEGORY_STORAGE_KEY, JSON.stringify(result))
  } catch {
    // 写入失败时保持原状。
  }
  scheduleCloudSync()
  return result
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

  scheduleCloudSync()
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

/**
 * 续写流式生成：正文增量通过 onDelta 即时回传，用于逐字展示。
 * 只使用 /api/ai/generate/stream，其他生成类型仍走 generateNovelContent。
 */
export async function generateContinuationStream(
  request: GenerationRequest,
  handlers: { onDelta?: (delta: string) => void; signal?: AbortSignal } = {},
): Promise<AiGenerateResult> {
  try {
    const response = await fetch('/api/ai/generate/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: handlers.signal,
    })

    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      return { ok: false, error: data.error ?? `AI 服务返回错误（${response.status}）` }
    }
    if (!response.body) {
      return { ok: false, error: 'AI 服务没有返回内容，请稍后重试。' }
    }

    let content = ''
    let streamError = ''
    let buffer = ''
    const reader = response.body.getReader()
    const decoder = new TextDecoder()

    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const events = buffer.split('\n\n')
      buffer = events.pop() ?? ''
      for (const event of events) {
        for (const line of event.split('\n')) {
          const trimmed = line.trim()
          if (!trimmed.startsWith('data:')) continue
          const payload = trimmed.slice(5).trim()
          if (!payload) continue
          try {
            const data = JSON.parse(payload) as { delta?: string; done?: boolean; error?: string }
            if (data.error) streamError = data.error
            if (typeof data.delta === 'string' && data.delta) {
              content += data.delta
              handlers.onDelta?.(data.delta)
            }
          } catch {
            // 忽略不完整的行
          }
        }
      }
    }

    if (streamError) return { ok: false, error: streamError }
    if (!content.trim()) return { ok: false, error: 'AI 服务没有返回内容，请稍后重试。' }
    return { ok: true, content }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return { ok: false, error: '已取消生成。' }
    }
    return {
      ok: false,
      error: '无法连接 AI 服务。请确认本地服务已启动（npm run dev:server），再刷新页面重试。',
    }
  }
}
