/**
 * 长篇续写记忆：摘要 / 台账的归一化、增量合并、相关检索与上下文预算。
 * 纯本地逻辑，不依赖向量库或外部服务；作品数据中 memory 字段可缺省。
 */

import type {
  ChapterSummary,
  CharacterLedgerEntry,
  FactEntry,
  ForeshadowingEntry,
  NovelChapter,
  NovelProject,
  StoryBible,
  StoryMemory,
} from '@/types/novel'

export const STORY_MEMORY_VERSION = 1

/** 续写上下文预算（按字符计，约等于中文 0.6-0.8 token/字）。 */
export const CONTEXT_BUDGET = {
  total: 12_000,
  storyBible: 1_400,
  characters: 1_800,
  facts: 1_600,
  summaries: 3_000,
  tail: 1_200,
  current: 1_200,
  requirement: 600,
} as const

const MAX_FACTS = 80
const MAX_FORESHADOWING = 40
const MAX_SUMMARIES = 240

export function createStoryBible(project: NovelProject): StoryBible {
  return {
    mainline: project.description.trim(),
    coreSettings: project.worldview.trim(),
    style: '',
    hardRules: [],
  }
}

export function createEmptyMemory(project: NovelProject): StoryMemory {
  return {
    version: STORY_MEMORY_VERSION,
    storyBible: createStoryBible(project),
    chapterSummaries: [],
    ledger: { characters: [], facts: [], foreshadowing: [] },
    lastChapterTail: '',
    meta: {
      version: STORY_MEMORY_VERSION,
      updatedAt: new Date(0).toISOString(),
      lastChapterId: '',
      lastChapterTitle: '',
    },
  }
}

export function hashChapterContent(content: string): string {
  let hash = 2166136261
  const source = content.trim()
  for (let index = 0; index < source.length; index += 1) {
    hash = Math.imul(hash ^ source.charCodeAt(index), 16777619)
  }
  return (hash >>> 0).toString(36)
}

function cleanText(value: unknown, max = 600): string {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, max)
}

function cleanStringArray(value: unknown, maxItems = 8): string[] {
  if (!Array.isArray(value)) return []
  const result: string[] = []
  for (const item of value) {
    const text = cleanText(item, 80)
    if (text && !result.includes(text)) result.push(text)
    if (result.length >= maxItems) break
  }
  return result
}

export function extractChapterTail(content: string, maxChars = CONTEXT_BUDGET.tail): string {
  const text = content.trim()
  if (!text) return ''
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((item) => item.trim())
    .filter(Boolean)
  const tail = paragraphs.slice(-3).join('\n\n')
  return (tail || text).slice(-maxChars)
}

function sentencesOf(content: string): string[] {
  return content
    .replace(/\s+/g, ' ')
    .split(/(?<=[。！？!?])/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 4)
}

function findTime(text: string): string {
  const match = text.match(
    /(清晨|黎明|早晨|上午|中午|午后|黄昏|傍晚|夜晚|深夜|凌晨|雨夜|雪夜|第二天|次日|三日后|数日后|多年后|那年|当时)/,
  )
  return match?.[1] ?? '未明确'
}

function findPlace(text: string): string {
  const patterns = [
    /(?:在|来到|抵达|回到|走进|进入|站在|停在)([\u4e00-\u9fa5A-Za-z0-9]{2,12}?)(?:里|中|上|下|前|后|边|旁|内|外|的)/,
    /([\u4e00-\u9fa5]{2,10}(?:码头|车站|教室|书店|医院|港口|山谷|城堡|小镇|街区|公寓|大楼|废墟|荒原|海面|海底|森林|村庄))/,
  ]
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match?.[1]) return match[1]
  }
  return '未明确'
}

function buildLocalSummary(content: string): string {
  const text = content.replace(/\s+/g, ' ').trim()
  if (!text) return ''
  if (text.length <= 240) return text
  const sentences = sentencesOf(text)
  const head = sentences.slice(0, 2).join('')
  const tail = sentences.slice(-2).join('')
  const combined = `${head}……${tail}`.slice(0, 240)
  return combined.length >= 150 ? combined : `${head}${tail}`.slice(0, 240)
}

function localForeshadow(content: string): string {
  const sentences = sentencesOf(content)
  const last = sentences.at(-1) ?? ''
  if (!last) return ''
  if (/[？?]|却|忽然|竟然|秘密|等待|未解|不知|似乎|仿佛/.test(last)) return last.slice(0, 120)
  return ''
}

/** 无 AI 时的本地章节摘要与台账，保证保存/续写不因接口失败而中断。 */
export function buildLocalChapterMemory(project: NovelProject, chapter: NovelChapter) {
  const text = chapter.content.trim()
  const summaryText = buildLocalSummary(text)
  const place = findPlace(text)
  const time = findTime(text)
  const characters = project.characters
    .map((character) => character.name)
    .filter((name) => name && text.includes(name))
  const sentences = sentencesOf(text)
  const events = sentences.slice(0, 2).join('').slice(0, 160)
  const outcome = sentences.at(-2)?.slice(0, 120) ?? ''
  const cliffhanger = sentences.at(-1)?.slice(0, 120) ?? ''
  const summary: ChapterSummary = {
    chapterId: chapter.id,
    chapterTitle: chapter.title,
    contentHash: hashChapterContent(text),
    time,
    place,
    characters,
    events,
    outcome,
    cliffhanger,
    summary: summaryText,
    updatedAt: new Date().toISOString(),
  }
  const facts: Partial<FactEntry>[] = []
  if (place !== '未明确') facts.push({ text: `地点：${place}`, type: 'place', chapterId: chapter.id })
  if (time !== '未明确') facts.push({ text: `时间：${time}`, type: 'timeline', chapterId: chapter.id })
  if (events) facts.push({ text: `事件：${events}`, type: 'event', chapterId: chapter.id })
  const clue = localForeshadow(text)
  const foreshadowing: Partial<ForeshadowingEntry>[] = clue
    ? [{ content: clue, chapterId: chapter.id, status: 'open' }]
    : []
  return { summary, facts, foreshadowing, characters, place }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

function factType(value: unknown): FactEntry['type'] {
  return value === 'place' || value === 'timeline' || value === 'rule' ? value : 'event'
}

function stableId(prefix: string, text: string): string {
  return `${prefix}-${hashChapterContent(text)}`
}

/**
 * 增量合并 AI 或本地的记忆更新：
 * 摘要按章节覆盖；角色只更新出现的字段；事实/伏笔去重追加，不覆盖未涉及角色。
 */
export function mergeMemoryUpdate(
  project: NovelProject,
  memory: StoryMemory | undefined,
  update: {
    storyBible?: Partial<StoryBible>
    chapterSummaries?: Array<Partial<ChapterSummary>>
    ledger?: {
      characters?: Array<Partial<CharacterLedgerEntry>>
      facts?: Array<Partial<FactEntry>>
      foreshadowing?: Array<Partial<ForeshadowingEntry>>
    }
  },
): StoryMemory {
  const base = memory ?? createEmptyMemory(project)
  const next: StoryMemory = {
    ...base,
    storyBible: {
      ...base.storyBible,
      hardRules: [...base.storyBible.hardRules],
    },
    chapterSummaries: [...base.chapterSummaries],
    ledger: {
      characters: base.ledger.characters.map((entry) => ({ ...entry })),
      facts: [...base.ledger.facts],
      foreshadowing: base.ledger.foreshadowing.map((entry) => ({ ...entry })),
    },
    meta: { ...base.meta },
  }

  if (isObject(update.storyBible)) {
    const bible = update.storyBible
    const mainline = cleanText(bible.mainline, 800)
    const coreSettings = cleanText(bible.coreSettings, 1000)
    const style = cleanText(bible.style, 300)
    if (mainline) next.storyBible.mainline = mainline
    if (coreSettings) next.storyBible.coreSettings = coreSettings
    if (style) next.storyBible.style = style
    const rules = cleanStringArray(bible.hardRules, 20)
    for (const rule of rules) {
      if (!next.storyBible.hardRules.includes(rule)) next.storyBible.hardRules.push(rule)
    }
    next.storyBible.hardRules = next.storyBible.hardRules.slice(-20)
  }

  const chapterById = new Map(project.chapters.map((chapter) => [chapter.id, chapter]))
  const summaryMap = new Map(next.chapterSummaries.map((summary) => [summary.chapterId, summary]))
  for (const raw of update.chapterSummaries ?? []) {
    if (!isObject(raw)) continue
    const chapterId = cleanText(raw.chapterId, 80)
    const chapter = chapterById.get(chapterId)
    if (!chapter) continue
    const previous = summaryMap.get(chapterId)
    const summary: ChapterSummary = {
      chapterId,
      chapterTitle: chapter.title,
      contentHash: hashChapterContent(chapter.content),
      time: cleanText(raw.time, 60) || previous?.time || '未明确',
      place: cleanText(raw.place, 80) || previous?.place || '未明确',
      characters: cleanStringArray(raw.characters, 8).length
        ? cleanStringArray(raw.characters, 8)
        : previous?.characters ?? [],
      events: cleanText(raw.events, 200) || previous?.events || '',
      outcome: cleanText(raw.outcome, 160) || previous?.outcome || '',
      cliffhanger: cleanText(raw.cliffhanger, 160) || previous?.cliffhanger || '',
      summary:
        cleanText(raw.summary, MAX_SUMMARIES) ||
        previous?.summary ||
        buildLocalSummary(chapter.content),
      updatedAt: new Date().toISOString(),
    }
    summaryMap.set(chapterId, summary)
  }
  next.chapterSummaries = project.chapters
    .map((chapter) => summaryMap.get(chapter.id))
    .filter((summary): summary is ChapterSummary => Boolean(summary))

  const characterMap = new Map(next.ledger.characters.map((entry) => [entry.name, entry]))
  for (const character of project.characters) {
    if (!characterMap.has(character.name)) {
      characterMap.set(character.name, {
        name: character.name,
        location: '未记录',
        goal: character.goal,
        abilities: '',
        relationships: '',
        alive: true,
        present: true,
        known: '',
        unknown: '',
        updatedAt: new Date().toISOString(),
      })
    }
  }
  for (const raw of update.ledger?.characters ?? []) {
    if (!isObject(raw)) continue
    const name = cleanText(raw.name, 40)
    if (!name) continue
    const previous = characterMap.get(name)
    const entry: CharacterLedgerEntry = {
      name,
      location: cleanText(raw.location, 80) || previous?.location || '未记录',
      goal: cleanText(raw.goal, 200) || previous?.goal || '',
      abilities: cleanText(raw.abilities, 200) || previous?.abilities || '',
      relationships: cleanText(raw.relationships, 240) || previous?.relationships || '',
      alive: asBoolean(raw.alive) ?? previous?.alive ?? true,
      present: asBoolean(raw.present) ?? previous?.present ?? true,
      known: cleanText(raw.known, 500) || previous?.known || '',
      unknown: cleanText(raw.unknown, 500) || previous?.unknown || '',
      updatedAt: new Date().toISOString(),
    }
    characterMap.set(name, entry)
  }
  next.ledger.characters = Array.from(characterMap.values()).slice(-30)

  const factMap = new Map(next.ledger.facts.map((entry) => [entry.text, entry]))
  for (const raw of update.ledger?.facts ?? []) {
    if (!isObject(raw)) continue
    const text = cleanText(raw.text, 300)
    if (!text || factMap.has(text)) continue
    const chapterId = cleanText(raw.chapterId, 80)
    factMap.set(text, {
      id: stableId('fact', text),
      text,
      type: factType(raw.type),
      chapterId,
      createdAt: new Date().toISOString(),
    })
  }
  next.ledger.facts = Array.from(factMap.values()).slice(-MAX_FACTS)

  const clueMap = new Map(next.ledger.foreshadowing.map((entry) => [entry.content, entry]))
  for (const raw of update.ledger?.foreshadowing ?? []) {
    if (!isObject(raw)) continue
    const content = cleanText(raw.content, 240)
    if (!content) continue
    const previous = clueMap.get(content)
    const status = raw.status === 'resolved' ? 'resolved' : previous?.status ?? 'open'
    clueMap.set(content, {
      id: previous?.id ?? stableId('clue', content),
      content,
      chapterId: cleanText(raw.chapterId, 80) || previous?.chapterId || '',
      status,
      resolvedChapterId: status === 'resolved' ? cleanText(raw.chapterId, 80) || previous?.resolvedChapterId : undefined,
      updatedAt: new Date().toISOString(),
    })
  }
  next.ledger.foreshadowing = Array.from(clueMap.values()).slice(-MAX_FORESHADOWING)

  const lastChapter = project.chapters.at(-1)
  if (lastChapter) {
    next.lastChapterTail = extractChapterTail(lastChapter.content)
    next.meta.lastChapterId = lastChapter.id
    next.meta.lastChapterTitle = lastChapter.title
  }
  next.meta.updatedAt = new Date().toISOString()
  next.meta.version = STORY_MEMORY_VERSION
  return next
}

function summaryText(summary: ChapterSummary): string {
  const parts = [
    `【${summary.chapterTitle}】`,
    summary.time && summary.time !== '未明确' ? `时间：${summary.time}` : '',
    summary.place && summary.place !== '未明确' ? `地点：${summary.place}` : '',
    summary.characters.length ? `人物：${summary.characters.join('、')}` : '',
    summary.events ? `事件：${summary.events}` : '',
    summary.outcome ? `结果：${summary.outcome}` : '',
    summary.cliffhanger ? `悬念：${summary.cliffhanger}` : '',
    summary.summary ? `摘要：${summary.summary}` : '',
  ]
  return parts.filter(Boolean).join('；')
}

function clamp(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`
}

function extractKeywords(text: string, names: string[]): string[] {
  const keywords = new Set<string>()
  for (const name of names) {
    if (name && text.includes(name)) keywords.add(name)
  }
  const tokens = text
    .split(/[^\u4e00-\u9fa5A-Za-z0-9]+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2 && token.length <= 12)
  for (const token of tokens) {
    if (!/^(然后|于是|但是|因为|所以|如果|已经|还是|这个|那个|他们|自己|时候|一个|没有|什么|起来|出来)$/.test(token)) {
      keywords.add(token)
    }
    if (keywords.size >= 30) break
  }
  return Array.from(keywords)
}

function scoreByKeywords(text: string, keywords: string[]): number {
  return keywords.reduce((score, keyword) => (text.includes(keyword) ? score + 1 : score), 0)
}

/**
 * 按“主线 / 相关角色 / 相关事实与伏笔 / 近期摘要 / 上一章结尾 / 当前内容”组装预算内上下文。
 * 超限时优先裁剪早期摘要与低相关台账，保留主线、相关角色、上一章结尾和本次要求。
 */
export function buildContinuationContext(
  project: NovelProject,
  memory: StoryMemory | undefined,
  requirement: string,
  selectedChapter?: NovelChapter,
): string {
  const data = memory ?? createEmptyMemory(project)
  const chapters = project.chapters
  const lastChapter = selectedChapter ?? chapters.at(-1)
  const lastIndex = lastChapter ? chapters.findIndex((chapter) => chapter.id === lastChapter.id) : chapters.length - 1
  const summariesBefore = data.chapterSummaries.filter((summary) => {
    const index = chapters.findIndex((chapter) => chapter.id === summary.chapterId)
    return index >= 0 && index <= lastIndex
  })
  const previousSummary = summariesBefore.at(-1)
  const focusText = [
    requirement,
    lastChapter?.content.slice(-1_500) ?? '',
    previousSummary ? summaryText(previousSummary) : '',
  ].join('\n')

  const allNames = Array.from(
    new Set([
      ...project.characters.map((character) => character.name),
      ...data.ledger.characters.map((character) => character.name),
    ]),
  ).filter(Boolean)
  const locationNames = data.ledger.facts
    .filter((fact) => fact.type === 'place')
    .map((fact) => fact.text.replace(/^地点[:：]\s*/, ''))
    .filter(Boolean)
  const keywords = extractKeywords(focusText, [...allNames, ...locationNames])

  const mentioned = new Set(previousSummary?.characters ?? [])
  for (const name of allNames) {
    if (focusText.includes(name)) mentioned.add(name)
  }
  let relevantEntries = data.ledger.characters.filter((entry) => mentioned.has(entry.name))
  if (relevantEntries.length === 0) {
    relevantEntries = data.ledger.characters.slice(0, 4)
  }
  if (relevantEntries.length === 0) {
    relevantEntries = project.characters.slice(0, 4).map((character) => ({
      name: character.name,
      location: '未记录',
      goal: character.goal,
      abilities: '',
      relationships: '',
      alive: true,
      present: true,
      known: '',
      unknown: '',
      updatedAt: '',
    }))
  }
  relevantEntries = relevantEntries.slice(0, 6)

  const definitionByName = new Map(project.characters.map((character) => [character.name, character]))
  const characterLines = relevantEntries.map((entry) => {
    const definition = definitionByName.get(entry.name)
    const alive = entry.alive ? '存活' : '已死亡'
    const present = entry.present ? '在场' : '不在场'
    return [
      `- ${entry.name}（${alive}，${present}）`,
      entry.location && entry.location !== '未记录' ? `位置：${entry.location}` : '',
      definition?.identity ? `身份：${definition.identity}` : '',
      definition?.goal || entry.goal ? `目标：${definition?.goal || entry.goal}` : '',
      entry.abilities ? `能力边界：${entry.abilities}` : '',
      entry.relationships ? `关系：${entry.relationships}` : '',
      entry.known ? `已知：${entry.known}` : '',
      entry.unknown ? `尚不知道（不得说破）：${entry.unknown}` : '',
    ]
      .filter(Boolean)
      .join('；')
  })
  const charactersText = clamp(characterLines.join('\n'), CONTEXT_BUDGET.characters)

  const scoredFacts = data.ledger.facts
    .map((fact, index) => {
      const score = scoreByKeywords(fact.text, keywords) + (fact.type === 'rule' ? 3 : 0)
      return { fact, score, index }
    })
    .sort((a, b) => b.score - a.score || b.index - a.index)
  const selectedFacts = scoredFacts
    .filter((item) => item.score > 0 || item.fact.type === 'rule' || item.fact.type === 'timeline')
    .slice(0, 14)
    .map((item) => `- [${item.fact.type}] ${item.fact.text}`)
  const factsText = clamp(selectedFacts.join('\n'), CONTEXT_BUDGET.facts)

  const clues = data.ledger.foreshadowing
    .filter((clue) => clue.status === 'open')
    .map((clue, index) => ({ clue, score: scoreByKeywords(clue.content, keywords), index }))
    .sort((a, b) => b.score - a.score || b.index - a.index)
    .slice(0, 8)
    .map((item) => `- ${item.clue.content}（埋设于 ${item.clue.chapterId || '前文'}）`)
  const cluesText = clamp(clues.join('\n'), 700)

  const mainline = [project.description.trim(), data.storyBible.mainline]
    .filter(Boolean)
    .filter((item, index, list) => list.indexOf(item) === index)
    .join('\n')
  const coreSettings = [project.worldview.trim(), data.storyBible.coreSettings]
    .filter(Boolean)
    .filter((item, index, list) => list.indexOf(item) === index)
    .join('\n')
  const bibleParts = [
    mainline,
    coreSettings,
    data.storyBible.style ? `文风：${data.storyBible.style}` : '',
    data.storyBible.hardRules.length ? `硬规则：${data.storyBible.hardRules.join('；')}` : '',
  ].filter(Boolean)
  const bibleText = clamp(bibleParts.join('\n'), CONTEXT_BUDGET.storyBible)

  const recentSummaries: string[] = []
  let summaryBudget = CONTEXT_BUDGET.summaries
  for (let index = summariesBefore.length - 1; index >= 0; index -= 1) {
    const line = summaryText(summariesBefore[index])
    if (line.length > summaryBudget) break
    recentSummaries.unshift(line)
    summaryBudget -= line.length
  }
  if (summariesBefore.length > recentSummaries.length) {
    const earlier = summariesBefore.slice(0, summariesBefore.length - recentSummaries.length)
    const compressed = earlier
      .map((summary) => `${summary.chapterTitle}：${summary.summary.slice(0, 90)}`)
      .join('；')
    if (compressed) recentSummaries.unshift(`早期总纲：${compressed}`)
  }
  const summariesText = clamp(recentSummaries.join('\n'), CONTEXT_BUDGET.summaries)

  const tailText = clamp(
    lastChapter ? extractChapterTail(lastChapter.content) : data.lastChapterTail,
    CONTEXT_BUDGET.tail,
  )
  const currentText = lastChapter?.content.trim()
    ? clamp(lastChapter.content.trim().slice(-CONTEXT_BUDGET.current), CONTEXT_BUDGET.current)
    : ''

  const sections = [
    ['一、故事主线', bibleText],
    ['二、当前相关角色状态（只可使用其已知信息）', charactersText],
    ['三、相关事实与地点', factsText],
    ['四、未回收伏笔', cluesText],
    ['五、前情摘要（由近及远）', summariesText],
    ['六、上一章结尾原文（必须自然承接）', tailText],
    ['七、当前章节已写内容（如有）', currentText],
    ['八、本次续写要求', clamp(requirement.trim() || '按主线自然推进，并留下新的悬念。', CONTEXT_BUDGET.requirement)],
  ].filter(([, content]) => content && content !== '（无）')

  let context = sections.map(([title, content]) => `【${title}】\n${content}`).join('\n\n')
  if (context.length > CONTEXT_BUDGET.total) {
    context = context.slice(0, CONTEXT_BUDGET.total)
  }
  return context
}

/** 连载作品是否缺少摘要/台账，或摘要已与正文不一致。 */
export function memoryNeedsUpdate(project: NovelProject): boolean {
  if (!project.memory) return project.chapters.length > 0
  const summaryMap = new Map(project.memory.chapterSummaries.map((summary) => [summary.chapterId, summary]))
  return project.chapters.some((chapter) => {
    const summary = summaryMap.get(chapter.id)
    return !summary || summary.contentHash !== hashChapterContent(chapter.content)
  })
}

const ACTION_AFTER = /^(?:[，,]?\s*)?(?:站在|走进|走入|走来|走向|推门|进门|坐在|坐进|起身|抬头|回头|伸手|点头|笑了|闯进|冲进|出现)/
const ACTION_BEFORE = /(?:看见|看到|发现|遇见|面对|盯着|跟着|走向|拦住|扶住|拉住)$/

/** 名字紧邻出场动作才算“上台”，用来区分“无线电/回忆里提到名字”和“人真的到场”。 */
function appearsOnStage(text: string, name: string): boolean {
  let index = text.indexOf(name)
  while (index >= 0) {
    const after = text.slice(index + name.length, index + name.length + 8)
    const before = text.slice(Math.max(0, index - 4), index)
    if (ACTION_AFTER.test(after) || ACTION_BEFORE.test(before)) return true
    index = text.indexOf(name, index + name.length)
  }
  return false
}

/** 轻量一致性检查：只报可证实的角色生死/在场冲突，不擅自重写正文。 */
export function checkContinuationConsistency(
  text: string,
  project: NovelProject,
  memory: StoryMemory | undefined,
): string[] {
  if (!memory) return []
  const issues: string[] = []
  for (const entry of memory.ledger.characters) {
    if (!entry.name || !text.includes(entry.name)) continue
    if (!appearsOnStage(text, entry.name)) continue
    if (!entry.alive) {
      issues.push(`「${entry.name}」台账标记为已死亡，但新正文再次出现`)
    } else if (!entry.present) {
      issues.push(`「${entry.name}」台账标记为不在场，但新正文直接出现`)
    }
  }
  if (issues.length === 0 && memory.chapterSummaries.length === 0 && project.chapters.length > 0) {
    issues.push('尚未建立章节摘要，建议先保存一次记忆后再续写')
  }
  return issues.slice(0, 3)
}
