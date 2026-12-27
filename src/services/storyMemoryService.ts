/**
 * 故事记忆服务：调用独立 /api/ai/memory 生成摘要/台账，失败时静默降级为本地提取。
 * 所有写入都通过作品 memory 字段，随现有 saveProject 与云端同步，不新增外部存储。
 */

import {
  buildLocalChapterMemory,
  createEmptyMemory,
  hashChapterContent,
  memoryNeedsUpdate,
  mergeMemoryUpdate,
} from '@/lib/storyMemory'
import { getProject, saveProject } from '@/services/novelService'
import type {
  ChapterSummary,
  CharacterLedgerEntry,
  FactEntry,
  ForeshadowingEntry,
  NovelChapter,
  NovelProject,
  StoryBible,
} from '@/types/novel'

interface MemoryApiPayload {
  projectTitle: string
  category: string
  worldview: string
  characters: string
  styleHint: string
  existingBible?: StoryBible
  chapters: Array<{ id: string; title: string; content: string }>
}

const pendingByProject = new Map<string, Promise<void>>()
const ensureByProject = new Map<string, Promise<NovelProject | undefined>>()

function enqueue(projectId: string, task: () => Promise<void>): Promise<void> {
  const previous = pendingByProject.get(projectId) ?? Promise.resolve()
  const next = previous.then(task, task)
  const tracked = next.finally(() => {
    if (pendingByProject.get(projectId) === tracked) pendingByProject.delete(projectId)
  })
  pendingByProject.set(projectId, tracked)
  return tracked
}

function characterSummary(project: NovelProject): string {
  return project.characters
    .map((character) => `${character.name}：${character.identity}。目标：${character.goal}。${character.description}`)
    .join('\n')
}

function chapterForApi(chapter: NovelChapter) {
  // 单章送入时保留开头与结尾，避免超长章节挤占接口预算。
  const content = chapter.content.trim()
  const clipped =
    content.length <= 6_000 ? content : `${content.slice(0, 2_000)}\n……\n${content.slice(-4_000)}`
  return { id: chapter.id, title: chapter.title, content: clipped }
}

async function requestMemoryBatch(
  project: NovelProject,
  chapters: NovelChapter[],
): Promise<unknown | null> {
  if (chapters.length === 0) return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 85_000)
  try {
    const payload: MemoryApiPayload = {
      projectTitle: project.title,
      category: [project.category, ...(project.categories ?? []), ...project.tags].filter(Boolean).join(' '),
      worldview: project.worldview,
      characters: characterSummary(project),
      styleHint: project.description,
      existingBible: project.memory?.storyBible,
      chapters: chapters.map(chapterForApi),
    }
    const response = await fetch('/api/ai/memory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })
    if (!response.ok) return null
    const data = (await response.json().catch(() => null)) as { memory?: unknown } | null
    return data?.memory ?? null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

/** 模型偶尔漏掉 chapterId，这里按批次顺序对齐，避免摘要写错章节。 */
function normalizeAiUpdate(raw: unknown, chapters: NovelChapter[]) {
  const record = asRecord(raw)
  if (!record) return null
  const rawSummaries = Array.isArray(record.chapterSummaries) ? record.chapterSummaries : []
  const chapterSummaries: Array<Partial<ChapterSummary>> = []
  rawSummaries.forEach((item, index) => {
    const summary = asRecord(item)
    if (!summary) return
    const summaryChapterId = typeof summary.chapterId === 'string' ? summary.chapterId : ''
    const chapterId = chapters.some((chapter) => chapter.id === summaryChapterId)
      ? summaryChapterId
      : chapters[index]?.id
    if (!chapterId) return
    chapterSummaries.push({ ...(summary as Partial<ChapterSummary>), chapterId })
  })

  const ledger = asRecord(record.ledger) ?? {}
  const lastChapterId = chapters.at(-1)?.id
  const characters = (Array.isArray(ledger.characters) ? ledger.characters : [])
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item))
    .map((item) => item as Partial<CharacterLedgerEntry>)
  const facts = (Array.isArray(ledger.facts) ? ledger.facts : [])
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item))
    .map((item) => {
      const fact = item as Partial<FactEntry>
      return { ...fact, chapterId: fact.chapterId || lastChapterId }
    })
  const foreshadowing = (Array.isArray(ledger.foreshadowing) ? ledger.foreshadowing : [])
    .map((item) => asRecord(item))
    .filter((item): item is Record<string, unknown> => Boolean(item))
    .map((item) => {
      const clue = item as Partial<ForeshadowingEntry>
      return { ...clue, chapterId: clue.chapterId || lastChapterId }
    })

  return {
    storyBible: record.storyBible ? (record.storyBible as Partial<StoryBible>) : undefined,
    chapterSummaries,
    ledger: { characters, facts, foreshadowing },
  }
}

function localUpdate(project: NovelProject, chapter: NovelChapter) {
  const local = buildLocalChapterMemory(project, chapter)
  return {
    chapterSummaries: [local.summary] as Partial<ChapterSummary>[],
    ledger: {
      characters: local.characters.map((name) => ({
        name,
        location: local.place !== '未明确' ? local.place : '',
        present: true,
      })),
      facts: local.facts,
      foreshadowing: local.foreshadowing,
    },
  }
}

function saveMemory(projectId: string, nextMemory: NovelProject['memory']) {
  const latest = getProject(projectId)
  if (!latest || !nextMemory) return
  saveProject({ ...latest, memory: nextMemory })
}

function applyBatch(project: NovelProject, chapters: NovelChapter[], raw: unknown): NovelProject {
  const normalized = normalizeAiUpdate(raw, chapters)
  let memory = project.memory ?? createEmptyMemory(project)
  if (normalized) {
    memory = mergeMemoryUpdate(project, memory, normalized)
  }
  // 接口失败或漏章时用本地提取补齐，保证每章都有摘要。
  for (const chapter of chapters) {
    const summary = memory.chapterSummaries.find((item) => item.chapterId === chapter.id)
    if (!summary || summary.contentHash !== hashChapterContent(chapter.content)) {
      memory = mergeMemoryUpdate(project, memory, localUpdate(project, chapter))
    }
  }
  return { ...project, memory }
}

function finalizeBible(project: NovelProject): NovelProject {
  if (!project.memory) return project
  const bible = project.memory.storyBible
  const next: StoryBible = {
    mainline: bible.mainline || project.description.trim(),
    coreSettings: bible.coreSettings || project.worldview.trim(),
    style: bible.style || [...project.tags, project.category].filter(Boolean).join('、'),
    hardRules: bible.hardRules.length ? bible.hardRules : [],
  }
  return { ...project, memory: { ...project.memory, storyBible: next } }
}

/**
 * 首次续写前补全所有缺失/过期章节的摘要与台账；已有缓存时直接复用。
 * 返回包含最新 memory 的作品；任何失败都会回退到本地摘要，不阻塞续写。
 */
export function ensureStoryMemory(projectId: string): Promise<NovelProject | undefined> {
  const running = ensureByProject.get(projectId)
  if (running) return running

  const task = (async () => {
    await (pendingByProject.get(projectId) ?? Promise.resolve())
    let project = getProject(projectId)
    if (!project) return undefined

    if (!memoryNeedsUpdate(project)) {
      if (!project.memory) {
        project = finalizeBible({ ...project, memory: createEmptyMemory(project) })
        saveMemory(projectId, project.memory)
      }
      return project
    }

    const summaryMap = new Map(
      (project.memory?.chapterSummaries ?? []).map((summary) => [summary.chapterId, summary]),
    )
    const pendingChapters = project.chapters.filter((chapter) => {
      const summary = summaryMap.get(chapter.id)
      return !summary || summary.contentHash !== hashChapterContent(chapter.content)
    })
    const batches: NovelChapter[][] = []
    for (let index = 0; index < pendingChapters.length; index += 3) {
      batches.push(pendingChapters.slice(index, index + 3))
    }

    for (const batch of batches) {
      const raw = await requestMemoryBatch(project, batch)
      project = applyBatch(project, batch, raw)
      saveMemory(projectId, project.memory)
    }

    project = finalizeBible(project)
    saveMemory(projectId, project.memory)
    return project
  })()

  ensureByProject.set(projectId, task)
  return task.finally(() => {
    ensureByProject.delete(projectId)
  })
}

/**
 * 章节保存/确认后异步刷新该章记忆；不提示、不阻塞保存。
 * 同一作品的更新串行执行，避免后写覆盖先写。
 */
export function refreshChapterMemory(projectId: string, chapterId: string): Promise<void> {
  return enqueue(projectId, async () => {
    const project = getProject(projectId)
    const chapter = project?.chapters.find((item) => item.id === chapterId)
    if (!project || !chapter) return

    const raw = await requestMemoryBatch(project, [chapter])
    const next = finalizeBible(applyBatch(project, [chapter], raw))
    saveMemory(projectId, next.memory)
  }).catch(() => {
    // 记忆更新失败不影响章节保存与后续写作。
  })
}
