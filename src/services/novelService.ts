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

/**
 * 后半部分交接点：天驰把这里替换为真实的 POST /api/ai/generate 调用。
 * 当前只返回明确错误，避免在界面上伪造 AI 生成结果。
 */
export async function generateNovelContent(_request: GenerationRequest): Promise<AiGenerateResult> {
  return {
    ok: false,
    error: '创作工作台和 AI 接口还未接入，请由天驰完成该模块。',
  }
}
