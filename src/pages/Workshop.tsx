import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  ArrowLeft,
  BookOpenText,
  History,
  Loader2,
  Save,
  Wand2,
} from 'lucide-react'
import { toast } from 'sonner'
import { formatDate } from '@/components/NovelCard'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import {
  generateNovelContent,
  getAiStatus,
  getProject,
  listGenerationRecords,
  listProjects,
  saveGenerationRecord,
  saveProject,
  type AiServiceStatus,
} from '@/services/novelService'
import type { GenerationRecord, GenerationType, NovelCharacter, NovelProject } from '@/types/novel'
import { getThemeForProject, themeBackgroundStyle, themeVars } from '@/themes'

type PolishTarget = 'chapter' | 'character'

const POLISH_TARGETS: { value: PolishTarget; label: string }[] = [
  { value: 'chapter', label: '章节正文修改' },
  { value: 'character', label: '角色设定修改' },
]

const TYPE_META: Record<GenerationType, { label: string; placeholder: string }> = {
  worldview: {
    label: '世界观构思',
    placeholder: '例如：一座用记忆当货币的城市，主角发现了记忆的伪造痕迹……',
  },
  character: {
    label: '角色设定',
    placeholder: '例如：增加一个知道城市秘密、却靠说谎保护自己的孩子……',
  },
  continuation: {
    label: '小说续写',
    placeholder: '例如：让主角在渡口遇到追踪者，结尾留下新的悬念……',
  },
  polish: {
    label: '文本修改',
    placeholder: '例如：润色得更有文学感，节奏更紧凑，保留原有情节……',
  },
}

function parseCharacterResult(text: string) {
  const character = { name: '新角色', identity: '', goal: '', weakness: '', description: '' }

  for (const line of text.split('\n')) {
    const match = line.match(/^\s*(姓名|名字|身份|目标|弱点|简介|描述)\s*[:：]\s*(.+?)\s*$/)
    if (!match) continue
    const [, field, value] = match
    if ((field === '姓名' || field === '名字') && value) character.name = value
    if (field === '身份') character.identity = value
    if (field === '目标') character.goal = value
    if (field === '弱点') character.weakness = value
    if (field === '简介' || field === '描述') character.description = value
  }

  if (!character.description) character.description = text.trim()
  return character
}

/** 按 Character 的现有字段拼出可编辑、可回写的设定文本。 */
function formatCharacterProfile(character: NovelCharacter) {
  return [
    `姓名：${character.name}`,
    `身份：${character.identity}`,
    `目标：${character.goal}`,
    `弱点：${character.weakness}`,
    `简介：${character.description}`,
  ].join('\n')
}

/** 解析 AI 返回的角色设定；只提取可修改字段，id 与 name 不参与覆盖。 */
function parseCharacterProfile(text: string) {
  const profile: Partial<Pick<NovelCharacter, 'identity' | 'goal' | 'weakness' | 'description'>> = {}

  for (const line of text.split('\n')) {
    const match = line.match(/^\s*(?:[-*]\s*)?(?:\*\*)?(身份|目标|弱点|简介|描述)(?:\*\*)?\s*[:：]\s*(.+?)(?:\*\*)?\s*$/)
    if (!match) continue
    const [, field, value] = match
    if (field === '身份') profile.identity = value
    if (field === '目标') profile.goal = value
    if (field === '弱点') profile.weakness = value
    if (field === '简介' || field === '描述') profile.description = value
  }

  // 模型没有按字段输出时，整体作为简介写回，其余字段保持不变。
  if (!profile.identity && !profile.goal && !profile.weakness && !profile.description) {
    profile.description = text.trim()
  }
  return profile
}

function ContextPanel({ title, text }: { title: string; text: string }) {
  return (
    <section className="rounded-xl border border-stone-200 bg-white/80 p-4">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-teal-900">
        <BookOpenText className="size-4" aria-hidden="true" />
        {title}
      </h3>
      <p className="max-h-36 overflow-y-auto whitespace-pre-wrap text-sm leading-7 text-stone-600">
        {text.trim() || '（暂无内容）'}
      </p>
    </section>
  )
}

function RequirementBox({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (next: string) => void
  placeholder: string
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-stone-700">创作要求</span>
      <Textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        rows={3}
        className="resize-y border-stone-300 bg-white text-base leading-7"
      />
    </label>
  )
}

function ResultPanel({
  value,
  onChange,
  onSave,
  saveLabel,
  busy,
  extra,
}: {
  value: string
  onChange: (next: string) => void
  onSave: () => void
  saveLabel: string
  busy: boolean
  extra?: ReactNode
}) {
  return (
    <section
      className="space-y-3 rounded-xl border border-teal-900/20 p-4"
      style={{ background: 'var(--t-card)' }}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-serif-zh text-lg font-semibold text-teal-900">生成结果</h3>
        <p className="text-xs text-stone-500">可以直接编辑后再保存</p>
      </div>
      <Textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={11}
        className="min-h-64 resize-y border-stone-300 bg-white font-serif-zh text-base leading-8 text-stone-800"
      />
      {extra}
      <div className="flex justify-end">
        <Button
          type="button"
          onClick={onSave}
          disabled={busy || !value.trim()}
          className="bg-teal-900 text-white hover:bg-teal-800 disabled:opacity-40"
        >
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
          {saveLabel}
        </Button>
      </div>
    </section>
  )
}

export default function Workshop() {
  const { projectId = '' } = useParams()
  const navigate = useNavigate()
  const [project, setProject] = useState<NovelProject | undefined>(() => getProject(projectId))
  const [aiStatus, setAiStatus] = useState<AiServiceStatus | null>(null)
  const [activeType, setActiveType] = useState<GenerationType>('worldview')
  const [requirement, setRequirement] = useState('')
  const [result, setResult] = useState('')
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selectedChapterId, setSelectedChapterId] = useState(project?.chapters.at(-1)?.id ?? '')
  const [polishTarget, setPolishTarget] = useState<PolishTarget>('chapter')
  const [selectedCharacterId, setSelectedCharacterId] = useState(project?.characters[0]?.id ?? '')
  const [newChapterTitle, setNewChapterTitle] = useState('')
  const [records, setRecords] = useState<GenerationRecord[]>(() => listGenerationRecords(projectId))

  useEffect(() => {
    let alive = true
    getAiStatus().then((status) => {
      if (alive) setAiStatus(status)
    })
    return () => {
      alive = false
    }
  }, [])

  // 在工作台内切换作品时，重新载入对应作品的数据与状态。
  useEffect(() => {
    const nextProject = getProject(projectId)
    setProject(nextProject)
    setSelectedChapterId(nextProject?.chapters.at(-1)?.id ?? '')
    setSelectedCharacterId(nextProject?.characters[0]?.id ?? '')
    setPolishTarget('chapter')
    setActiveType('worldview')
    setRequirement('')
    setResult('')
    setRecords(listGenerationRecords(projectId))
  }, [projectId])

  const selectedChapter = useMemo(
    () => project?.chapters.find((chapter) => chapter.id === selectedChapterId),
    [project, selectedChapterId],
  )

  const selectedCharacter = useMemo(
    () => project?.characters.find((character) => character.id === selectedCharacterId),
    [project, selectedCharacterId],
  )

  const projectOptions = useMemo(() => listProjects(), [projectId])

  if (!project) {
    return (
      <main className="paper-texture flex min-h-screen items-center justify-center bg-[#f4f0e7] px-5 text-stone-900">
        <section className="w-full max-w-lg rounded-2xl border border-stone-300/80 bg-white/75 p-8 text-center shadow-sm">
          <BookOpenText className="mx-auto size-10 text-teal-900" aria-hidden="true" />
          <h1 className="font-serif-zh mt-5 text-3xl font-semibold">没有找到这部作品</h1>
          <p className="mt-3 text-sm leading-7 text-stone-600">作品可能已被删除，或者当前链接不完整。</p>
          <Button asChild className="mt-6 bg-teal-900 text-white hover:bg-teal-800">
            <Link to="/">
              <ArrowLeft className="size-4" aria-hidden="true" />
              返回作品库
            </Link>
          </Button>
        </section>
      </main>
    )
  }

  const characterSummary =
    project.characters
      .map(
        (character) =>
          `${character.name}：${character.identity}。目标：${character.goal}。弱点：${character.weakness}。${character.description}`,
      )
      .join('\n') || '（暂无角色）'

  const refreshRecords = () => setRecords(listGenerationRecords(projectId))

  const handleGenerate = async () => {
    setGenerating(true)
    try {
      const isCharacterPolish = activeType === 'polish' && polishTarget === 'character'
      const previousText = isCharacterPolish
        ? selectedCharacter
          ? formatCharacterProfile(selectedCharacter)
          : ''
        : activeType === 'continuation' || activeType === 'polish'
          ? selectedChapter?.content ?? ''
          : ''

      const response = await generateNovelContent({
        type: activeType,
        projectId: project.id,
        worldview: project.worldview,
        characters: characterSummary,
        previousText,
        requirement: isCharacterPolish
          ? `${requirement.trim()}\n\n请保留「姓名 / 身份 / 目标 / 弱点 / 简介」的字段格式输出修改后的角色设定，直接输出结果，不要额外解释。`
          : requirement.trim(),
      })

      if (!response.ok || !response.content) {
        toast.error(response.error ?? '生成失败，请稍后重试')
        return
      }

      setResult(response.content)
      saveGenerationRecord({
        id: crypto.randomUUID(),
        projectId: project.id,
        type: activeType,
        prompt:
          isCharacterPolish && selectedCharacter
            ? `角色设定修改｜${selectedCharacter.name}：${requirement.trim()}`
            : requirement.trim(),
        result: response.content,
        createdAt: new Date().toISOString(),
      })
      refreshRecords()
      toast.success('生成完成，可以直接编辑后再保存')
    } finally {
      setGenerating(false)
    }
  }

  const persistProject = (next: NovelProject, message: string) => {
    setSaving(true)
    try {
      const saved = saveProject({ ...next, updatedAt: new Date().toISOString() })
      setProject(saved)
      toast.success(message)
    } finally {
      setSaving(false)
    }
  }

  const saveWorldview = () => {
    persistProject({ ...project, worldview: result.trim() }, '世界观已保存')
  }

  const saveCharacter = () => {
    const parsed = parseCharacterResult(result)
    const character = { id: crypto.randomUUID(), ...parsed }
    persistProject(
      {
        ...project,
        characters: [...project.characters, character],
      },
      `角色「${parsed.name}」已保存`,
    )
    setSelectedCharacterId(character.id)
  }

  const saveContinuation = () => {
    const title = newChapterTitle.trim() || `第${project.chapters.length + 1}章`
    const chapter = {
      id: crypto.randomUUID(),
      title,
      content: result.trim(),
      updatedAt: new Date().toISOString(),
    }
    persistProject({ ...project, chapters: [...project.chapters, chapter] }, `新章节「${title}」已保存`)
    setSelectedChapterId(chapter.id)
    setNewChapterTitle('')
  }

  const savePolish = () => {
    if (!selectedChapter) return
    const chapters = project.chapters.map((chapter) =>
      chapter.id === selectedChapter.id
        ? { ...chapter, content: result.trim(), updatedAt: new Date().toISOString() }
        : chapter,
    )
    persistProject({ ...project, chapters }, '已替换所选章节正文')
  }

  const saveCharacterPolish = () => {
    if (!selectedCharacter) return
    const profile = parseCharacterProfile(result)
    const characters = project.characters.map((character) =>
      character.id === selectedCharacter.id ? { ...character, ...profile } : character,
    )
    persistProject({ ...project, characters }, `角色「${selectedCharacter.name}」的设定已更新`)
  }

  const generateDisabled =
    generating ||
    (activeType === 'polish' &&
      (polishTarget === 'chapter'
        ? !selectedChapter
        : !selectedCharacter || !requirement.trim()))

  const chapterSelect = (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-stone-700">
        {activeType === 'polish' ? '选择要修改的章节' : '参考章节（作为续写起点）'}
      </span>
      <select
        value={selectedChapterId}
        onChange={(event) => setSelectedChapterId(event.target.value)}
        className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-900 outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
      >
        {project.chapters.map((chapter) => (
          <option key={chapter.id} value={chapter.id}>{chapter.title}</option>
        ))}
      </select>
    </label>
  )

  const workshopTheme = getThemeForProject(project)

  return (
    <main
      className="paper-texture min-h-screen text-stone-900"
      style={{ ...themeBackgroundStyle(workshopTheme), ...themeVars(workshopTheme) }}
    >
      <header
        className="border-b border-stone-300/70"
        style={{ background: 'rgba(255, 255, 255, 0.55)', backdropFilter: 'blur(10px)' }}
      >
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-1">
            <Button asChild variant="ghost" className="px-2 text-stone-600 hover:bg-white/70 hover:text-teal-950 sm:px-4">
              <Link to={`/read/${project.id}`}>
                <ArrowLeft className="size-4" aria-hidden="true" />
                返回阅读页
              </Link>
            </Button>
          </div>
          <div className="hidden text-center sm:block">
            <p className="font-serif-zh text-lg font-semibold">{project.title}</p>
            <p className="mt-0.5 text-xs text-stone-500">共创小说工坊 · AI 创作</p>
          </div>
          <Badge className="hidden border-teal-900/20 bg-teal-900/10 text-teal-950 sm:inline-flex">
            {project.category}
          </Badge>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-10">
        <label className="mb-6 flex items-center gap-2 text-sm text-stone-600">
          <span className="shrink-0">当前作品</span>
          <select
            value={project.id}
            onChange={(event) => navigate(`/write/${event.target.value}`)}
            className="h-10 min-w-0 max-w-[16rem] rounded-lg border border-stone-300 bg-white px-2 text-sm text-stone-900 outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            {projectOptions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </label>

        {aiStatus === null && (
          <div className="mb-6 rounded-xl border border-amber-300/80 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
            没能连上本地 AI 服务。先运行 <code className="rounded bg-amber-100 px-1">npm run dev:server</code>（或 <code className="rounded bg-amber-100 px-1">npm run dev:all</code>），再刷新本页面。
          </div>
        )}
        {aiStatus && !aiStatus.configured && (
          <div className="mb-6 rounded-xl border border-amber-300/80 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
            AI 服务已经启动，但还没配置 Key。把 <code className="rounded bg-amber-100 px-1">.env.example</code> 复制为 <code className="rounded bg-amber-100 px-1">.env</code>，填入 <code className="rounded bg-amber-100 px-1">AI_API_KEY</code> 后重启服务即可生成。
          </div>
        )}

        <section className="mb-7">
          <p className="text-sm tracking-[0.25em] text-teal-900">AI WORKSHOP</p>
          <h1 className="font-serif-zh mt-3 text-4xl font-semibold tracking-wide">创作工作台</h1>
          <p className="mt-4 max-w-3xl text-base leading-8 text-stone-600">
            让 AI 帮你构思世界观、设计角色、续写章节，以及修改章节正文或角色设定；生成结果都可以直接编辑，确认后再保存进作品。
          </p>
        </section>

        <Tabs
          value={activeType}
          onValueChange={(value) => {
            setActiveType(value as GenerationType)
            setRequirement('')
            setResult('')
          }}
        >
          <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl bg-white/70 p-1 sm:grid-cols-4">
            {(Object.keys(TYPE_META) as GenerationType[]).map((type) => (
              <TabsTrigger key={type} value={type} className="rounded-lg px-3 py-2">
                {TYPE_META[type].label}
              </TabsTrigger>
            ))}
          </TabsList>

          <div className="mt-6 rounded-2xl border border-stone-300/80 bg-white/70 p-5 shadow-sm sm:p-7">
            <TabsContent value="worldview" className="space-y-5">
              <ContextPanel title="当前世界观（将作为参考）" text={project.worldview} />
              {!project.worldview.trim() && (
                <p className="rounded-xl border border-stone-200 bg-white/80 px-4 py-3 text-sm leading-7 text-stone-600">
                  这部作品还没有世界观。在下方写下题材、风格和想要的核心冲突，AI 会帮你写出第一版设定。
                </p>
              )}
              <RequirementBox
                value={requirement}
                onChange={setRequirement}
                placeholder={TYPE_META.worldview.placeholder}
              />
              <div>
                <Button
                  type="button"
                  onClick={handleGenerate}
                  disabled={generateDisabled}
                  className="bg-teal-900 text-white hover:bg-teal-800 disabled:opacity-40"
                >
                  {generating ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Wand2 className="size-4" aria-hidden="true" />
                  )}
                  {generating ? 'AI 正在创作…' : '开始生成'}
                </Button>
              </div>
              {result && (
                <ResultPanel
                  value={result}
                  onChange={setResult}
                  onSave={saveWorldview}
                  saveLabel="保存为世界观"
                  busy={saving}
                />
              )}
            </TabsContent>

            <TabsContent value="character" className="space-y-5">
              <div className="grid gap-4 lg:grid-cols-2">
                <ContextPanel title="当前世界观" text={project.worldview} />
                <ContextPanel title="已有角色（生成时会避开重复）" text={characterSummary} />
              </div>
              {project.characters.length === 0 && (
                <p className="rounded-xl border border-stone-200 bg-white/80 px-4 py-3 text-sm leading-7 text-stone-600">
                  这部作品还没有角色。填写角色要求，AI 会生成第一个角色；保存后会同步显示在阅读页。
                </p>
              )}
              <RequirementBox
                value={requirement}
                onChange={setRequirement}
                placeholder={TYPE_META.character.placeholder}
              />
              <div>
                <Button
                  type="button"
                  onClick={handleGenerate}
                  disabled={generateDisabled}
                  className="bg-teal-900 text-white hover:bg-teal-800 disabled:opacity-40"
                >
                  {generating ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Wand2 className="size-4" aria-hidden="true" />
                  )}
                  {generating ? 'AI 正在创作…' : '生成角色'}
                </Button>
              </div>
              {result && (
                <ResultPanel
                  value={result}
                  onChange={setResult}
                  onSave={saveCharacter}
                  saveLabel="保存为新角色"
                  busy={saving}
                />
              )}
            </TabsContent>

            <TabsContent value="continuation" className="space-y-5">
              <div className="grid gap-4 lg:grid-cols-2">
                <ContextPanel title="世界观（作为续写背景）" text={project.worldview} />
                <ContextPanel title="主要角色（保持口吻一致）" text={characterSummary} />
              </div>
              {project.chapters.length > 0 ? (
                chapterSelect
              ) : (
                <p className="rounded-xl border border-stone-200 bg-white/80 px-4 py-3 text-sm leading-7 text-stone-600">
                  这部作品还没有章节，AI 会根据世界观和要求直接写第一章。
                </p>
              )}
              <RequirementBox
                value={requirement}
                onChange={setRequirement}
                placeholder={TYPE_META.continuation.placeholder}
              />
              <div>
                <Button
                  type="button"
                  onClick={handleGenerate}
                  disabled={generateDisabled}
                  className="bg-teal-900 text-white hover:bg-teal-800 disabled:opacity-40"
                >
                  {generating ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Wand2 className="size-4" aria-hidden="true" />
                  )}
                  {generating ? 'AI 正在创作…' : '续写下一章'}
                </Button>
              </div>
              {result && (
                <ResultPanel
                  value={result}
                  onChange={setResult}
                  onSave={saveContinuation}
                  saveLabel="添加为新章节"
                  busy={saving}
                  extra={
                    <label className="block">
                      <span className="mb-2 block text-sm font-medium text-stone-700">新章节标题</span>
                      <Input
                        value={newChapterTitle}
                        onChange={(event) => setNewChapterTitle(event.target.value)}
                        placeholder={`第${project.chapters.length + 1}章`}
                        className="border-stone-300 bg-white"
                      />
                    </label>
                  }
                />
              )}
            </TabsContent>

            <TabsContent value="polish" className="space-y-5">
              <div>
                <span className="mb-2 block text-sm font-medium text-stone-700">修改对象</span>
                <div
                  role="group"
                  aria-label="修改对象"
                  className="inline-flex w-full gap-1 rounded-xl border border-stone-300 bg-white/70 p-1 sm:w-auto"
                >
                  {POLISH_TARGETS.map((target) => (
                    <button
                      key={target.value}
                      type="button"
                      aria-pressed={polishTarget === target.value}
                      onClick={() => {
                        if (target.value === polishTarget) return
                        setPolishTarget(target.value)
                        setRequirement('')
                        setResult('')
                      }}
                      className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 sm:flex-none ${
                        polishTarget === target.value
                          ? 'bg-teal-900 text-white shadow-sm'
                          : 'text-stone-600 hover:bg-white hover:text-teal-950'
                      }`}
                    >
                      {target.label}
                    </button>
                  ))}
                </div>
              </div>

              {polishTarget === 'chapter' ? (
                <>
                  {project.chapters.length > 0 ? (
                    chapterSelect
                  ) : (
                    <p className="rounded-xl border border-stone-200 bg-white/80 px-4 py-3 text-sm leading-7 text-stone-600">
                      这部作品还没有章节可修改。
                    </p>
                  )}
                  <ContextPanel
                    title="所选章节原文"
                    text={selectedChapter?.content ?? ''}
                  />
                </>
              ) : project.characters.length > 0 ? (
                <>
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-stone-700">选择要修改的角色</span>
                    <select
                      value={selectedCharacterId}
                      onChange={(event) => {
                        setSelectedCharacterId(event.target.value)
                        setResult('')
                      }}
                      className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-900 outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                    >
                      <option value="" disabled>请选择角色</option>
                      {project.characters.map((character) => (
                        <option key={character.id} value={character.id}>
                          {character.identity ? `${character.name} · ${character.identity}` : character.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <ContextPanel
                    title="当前角色设定（将作为修改原文）"
                    text={selectedCharacter ? formatCharacterProfile(selectedCharacter) : ''}
                  />
                  {!selectedCharacter && (
                    <p className="text-sm leading-6 text-amber-800">请先选择一个要修改的角色。</p>
                  )}
                </>
              ) : (
                <p className="rounded-xl border border-amber-300/80 bg-amber-50 px-4 py-3 text-sm leading-7 text-amber-900">
                  这部作品还没有角色设定。可以先在「角色设定」里生成并保存一个角色，再回来修改。
                </p>
              )}

              <RequirementBox
                value={requirement}
                onChange={setRequirement}
                placeholder={
                  polishTarget === 'chapter'
                    ? TYPE_META.polish.placeholder
                    : '例如：把弱点写得更具体，让动机更可信，保留姓名和身份不变……'
                }
              />
              {polishTarget === 'character' && !requirement.trim() && (
                <p className="text-sm leading-6 text-amber-800">请填写修改要求后再开始修改。</p>
              )}
              <div>
                <Button
                  type="button"
                  onClick={handleGenerate}
                  disabled={generateDisabled}
                  className="bg-teal-900 text-white hover:bg-teal-800 disabled:opacity-40"
                >
                  {generating ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Wand2 className="size-4" aria-hidden="true" />
                  )}
                  {generating ? 'AI 正在修改…' : '开始修改'}
                </Button>
              </div>
              {result && (
                <ResultPanel
                  value={result}
                  onChange={setResult}
                  onSave={polishTarget === 'chapter' ? savePolish : saveCharacterPolish}
                  saveLabel={polishTarget === 'chapter' ? '替换所选章节正文' : '保存角色新设定'}
                  busy={saving}
                />
              )}
            </TabsContent>
          </div>
        </Tabs>

        <section className="mt-8">
          <Accordion type="single" collapsible className="rounded-2xl border border-stone-300/80 bg-white/65 px-5">
            <AccordionItem value="history" className="border-none">
              <AccordionTrigger className="font-serif-zh text-xl font-semibold hover:no-underline">
                <span className="flex items-center gap-2">
                  <History className="size-5" aria-hidden="true" />
                  生成记录
                  <span className="text-sm font-normal text-stone-500">{records.length} 条</span>
                </span>
              </AccordionTrigger>
              <AccordionContent>
                {records.length === 0 ? (
                  <p className="pb-4 text-sm leading-7 text-stone-500">还没有生成记录。每次 AI 生成成功都会自动记录在这里。</p>
                ) : (
                  <div className="space-y-3 pb-4">
                    {records.map((record) => (
                      <article key={record.id} className="rounded-xl border border-stone-200 bg-white/85 p-4">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                          <Badge variant="outline" className="border-teal-900/25 text-teal-900">
                            {TYPE_META[record.type].label}
                          </Badge>
                          <time>{formatDate(record.createdAt)}</time>
                        </div>
                        {record.prompt && (
                          <p className="mt-2 text-sm text-stone-600">要求：{record.prompt}</p>
                        )}
                        <p className="mt-2 line-clamp-4 whitespace-pre-wrap text-sm leading-7 text-stone-700">
                          {record.result}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </section>
      </div>
    </main>
  )
}
