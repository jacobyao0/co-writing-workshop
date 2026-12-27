import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import {
  ArrowLeft,
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Globe2,
  Users,
  Wand2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import ShareDialog from '@/components/ShareDialog'
import ReaderWallpaper from '@/components/ReaderWallpaper'
import { countCharacters, formatDate } from '@/components/NovelCard'
import { getProject, updateProjectTheme } from '@/services/novelService'
import type { NovelChapter, NovelProject } from '@/types/novel'
import { getThemeForProject, READER_THEMES, themeBackgroundStyle, themeVars } from '@/themes'

function ProjectDetails({ project }: { project: NovelProject }) {
  const solidCard = { background: 'rgba(255, 253, 248, 0.97)' }

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-3 flex items-center gap-2 text-teal-900">
          <Globe2 className="size-4" aria-hidden="true" />
          <h2 className="font-serif-zh text-lg font-semibold">世界观</h2>
        </div>
        <p className="text-sm leading-7 text-stone-600">
          {project.worldview.trim() || '（尚未设定世界观）'}
        </p>
      </section>

      <section>
        <div className="mb-3 flex items-center gap-2 text-teal-900">
          <Users className="size-4" aria-hidden="true" />
          <h2 className="font-serif-zh text-lg font-semibold">主要角色</h2>
        </div>
        {project.characters.length === 0 ? (
          <p
            className="rounded-xl border border-stone-300/80 px-4 py-3 text-sm leading-6 text-stone-600"
            style={solidCard}
          >
            （暂无角色设定）
          </p>
        ) : (
          <div className="space-y-4">
            {project.characters.map((character) => (
              <details
                key={character.id}
                className="group rounded-xl border border-stone-300/80 px-4 py-3"
                style={solidCard}
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700">
                  <span>{character.name}</span>
                  <span className="text-xs font-normal text-stone-500 group-open:hidden">展开</span>
                  <span className="hidden text-xs font-normal text-stone-500 group-open:inline">收起</span>
                </summary>
                <div className="mt-3 space-y-2 border-t border-stone-200 pt-3 text-sm leading-6 text-stone-600">
                  <p><strong className="font-medium text-stone-800">身份：</strong>{character.identity}</p>
                  <p><strong className="font-medium text-stone-800">目标：</strong>{character.goal}</p>
                  <p><strong className="font-medium text-stone-800">弱点：</strong>{character.weakness}</p>
                  <p>{character.description}</p>
                </div>
              </details>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function ReaderHeader({
  project,
  onThemeChange,
}: {
  project: NovelProject
  onThemeChange: (themeId: string) => void
}) {
  return (
    <header
      className="border-b border-stone-300/70"
      style={{ background: 'rgba(255, 253, 248, 0.95)', backdropFilter: 'blur(10px)' }}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <Button asChild variant="ghost" className="text-stone-600 hover:bg-white/70 hover:text-teal-950">
          <Link to="/">
            <ArrowLeft className="size-4" aria-hidden="true" />
            返回作品库
          </Link>
        </Button>
        <div className="hidden text-center sm:block">
          <p className="font-serif-zh text-lg font-semibold">{project.title}</p>
          <p className="mt-0.5 text-xs text-stone-500">共创小说工坊 · 阅读模式</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="hidden items-center gap-1.5 md:flex">
            <span className="text-xs text-stone-500">主题</span>
            <select
              value={project.themeId ?? 'auto'}
              onChange={(event) => onThemeChange(event.target.value)}
              className="h-9 rounded-lg border border-stone-300 bg-white/80 px-2 text-sm text-stone-700 outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              <option value="auto">自动匹配</option>
              {READER_THEMES.map((theme) => (
                <option key={theme.id} value={theme.id}>{theme.name}</option>
              ))}
            </select>
          </label>
          <Badge className="hidden border-teal-900/20 bg-teal-900/10 text-teal-950 sm:inline-flex">
            {project.category}
          </Badge>
          <Button
            asChild
            variant="outline"
            className="hidden border-stone-300 bg-white/70 text-stone-700 hover:bg-white sm:inline-flex"
          >
            <Link to={`/write/${project.id}`}>
              <Wand2 className="size-4" aria-hidden="true" />
              AI 创作
            </Link>
          </Button>
          <ShareDialog project={project} />
        </div>
      </div>
    </header>
  )
}

function ChapterNavigation({
  chapters,
  activeChapterId,
  onSelect,
}: {
  chapters: NovelChapter[]
  activeChapterId: string
  onSelect: (chapterId: string) => void
}) {
  return (
    <nav aria-label="章节列表" className="space-y-2">
      {chapters.map((chapter, index) => {
        const active = chapter.id === activeChapterId
        return (
          <button
            key={chapter.id}
            type="button"
            onClick={() => onSelect(chapter.id)}
            aria-current={active ? 'page' : undefined}
            className={`w-full rounded-xl border px-4 py-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 ${
              active
                ? 'border-teal-900 bg-teal-900 text-white shadow-sm'
                : 'border-transparent text-stone-600 hover:border-teal-900/25 hover:text-teal-950'
            }`}
            style={active ? undefined : { background: 'rgba(255, 253, 248, 0.96)' }}
          >
            <span className={`block text-xs ${active ? 'text-teal-100' : 'text-stone-400'}`}>
              第 {index + 1} 章
            </span>
            <span className="mt-1 block text-sm font-medium leading-6">{chapter.title.replace(/^第.+?章\s*/, '')}</span>
          </button>
        )
      })}
    </nav>
  )
}

export default function Reader() {
  const { projectId = '' } = useParams()
  const [refreshTick, setRefreshTick] = useState(0)
  const project = useMemo(() => getProject(projectId), [projectId, refreshTick])
  const [activeChapterId, setActiveChapterId] = useState(project?.chapters[0]?.id ?? '')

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

  const theme = getThemeForProject(project)
  const handleThemeChange = (value: string) => {
    updateProjectTheme(project.id, value === 'auto' ? undefined : value)
    setRefreshTick((tick) => tick + 1)
  }

  const activeChapterIndex = Math.max(
    0,
    project.chapters.findIndex((chapter) => chapter.id === activeChapterId),
  )
  const activeChapter = project.chapters[activeChapterIndex]

  const selectChapter = (chapterId: string) => {
    setActiveChapterId(chapterId)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (!activeChapter) {
    return (
      <main className="paper-texture relative min-h-screen text-stone-900" style={{ ...themeBackgroundStyle(theme), ...themeVars(theme) }}>
        <ReaderWallpaper key={project.id} project={project} theme={theme} />
        <div className="relative z-10">
          <ReaderHeader project={project} onThemeChange={handleThemeChange} />
          <div className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-14">
            <section
              className="rounded-2xl border border-stone-300/70 px-6 py-12 text-center shadow-[0_16px_45px_rgba(62,62,47,0.08)]"
              style={{ background: 'var(--t-card)' }}
            >
              <BookOpenText className="mx-auto size-10 text-teal-900" aria-hidden="true" />
              <p className="mt-4 text-sm tracking-[0.3em]" style={{ color: 'var(--t-accent)' }}>尚未开篇</p>
              <h1 className="font-serif-zh mt-3 text-3xl font-semibold sm:text-4xl">
                《{project.title}》还没有章节
              </h1>
              <p className="mx-auto mt-4 max-w-xl text-sm leading-7 text-stone-600">
                先去创作工作台生成世界观、角色和第一章，保存后回到这里就能正常阅读；也可以先分享当前设定。
              </p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <Button asChild className="bg-teal-900 text-white hover:bg-teal-800">
                  <Link to={`/write/${project.id}`}>
                    <Wand2 className="size-4" aria-hidden="true" />
                    去创作工作台
                  </Link>
                </Button>
                <Button asChild variant="outline" className="border-stone-300 bg-white/70 text-stone-700 hover:bg-white">
                  <Link to="/">返回作品库</Link>
                </Button>
              </div>
            </section>

            <section
              className="mt-8 rounded-2xl border border-stone-300/80 p-5 shadow-[0_12px_32px_rgba(62,62,47,0.08)]"
              style={{ background: 'rgba(255, 253, 248, 0.97)' }}
            >
              <ProjectDetails project={project} />
            </section>
          </div>
        </div>
      </main>
    )
  }

  const previousChapter = project.chapters[activeChapterIndex - 1]
  const nextChapter = project.chapters[activeChapterIndex + 1]

  return (
    <main className="paper-texture relative min-h-screen text-stone-900" style={{ ...themeBackgroundStyle(theme), ...themeVars(theme) }}>
      <ReaderWallpaper key={project.id} project={project} theme={theme} chapter={activeChapter} />
      <div className="relative z-10">
        <ReaderHeader project={project} onThemeChange={handleThemeChange} />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
        <section className="mb-8 border-b border-stone-300/70 pb-7">
          <p className="text-sm tracking-[0.25em]" style={{ color: 'var(--t-accent)' }}>正在阅读</p>
          <h1 className="font-serif-zh mt-3 text-4xl font-semibold tracking-wide sm:text-5xl">{project.title}</h1>
          <p className="mt-4 max-w-3xl text-base leading-8 text-stone-600">
            {project.description.trim() || '（暂无简介）'}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-stone-500">
            <span>{project.author}</span>
            <span className="flex items-center gap-1.5">
              <Clock3 className="size-4" aria-hidden="true" />
              更新于 {formatDate(project.updatedAt)}
            </span>
            <span>{project.chapters.length} 个章节</span>
          </div>
        </section>

        <div className="grid min-w-0 gap-8 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)_280px]">
          <aside className="relative z-10 hidden lg:block">
            <div className="sticky top-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-serif-zh text-xl font-semibold">目录</h2>
                <span className="text-xs text-stone-500">{activeChapterIndex + 1} / {project.chapters.length}</span>
              </div>
              <ChapterNavigation
                chapters={project.chapters}
                activeChapterId={activeChapter.id}
                onSelect={selectChapter}
              />
            </div>
          </aside>

          <div className="min-w-0">
            <label className="mb-5 block lg:hidden">
              <span className="mb-2 block text-sm font-medium text-stone-700">选择章节</span>
              <select
                value={activeChapter.id}
                onChange={(event) => selectChapter(event.target.value)}
                className="h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-900 outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
              >
                {project.chapters.map((chapter) => (
                  <option key={chapter.id} value={chapter.id}>{chapter.title}</option>
                ))}
              </select>
            </label>

            <article
              className="relative z-10 rounded-2xl border border-stone-300/70 px-5 py-8 shadow-[0_16px_45px_rgba(62,62,47,0.08)] sm:px-10 sm:py-12"
              style={{ background: 'var(--t-card)' }}
            >
              <div className="mx-auto max-w-[42rem]">
                <p className="text-center text-sm tracking-[0.3em]" style={{ color: 'var(--t-accent)' }}>
                  CHAPTER {String(activeChapterIndex + 1).padStart(2, '0')}
                </p>
                <h2 className="font-serif-zh mt-4 text-center text-3xl font-semibold tracking-wide sm:text-4xl">
                  {activeChapter.title}
                </h2>
                <div className="mx-auto mt-6 h-px w-16" style={{ background: 'var(--t-accent)', opacity: 0.35 }} />

                <div className="chapter-content font-serif-zh mt-9 space-y-7 text-[1.125rem] leading-[2.05] tracking-[0.025em] text-stone-800">
                  {activeChapter.content.split(/\n\n+/).map((paragraph, index) => (
                    <p key={`${activeChapter.id}-${index}`}>{paragraph}</p>
                  ))}
                </div>

                <div className="mt-12 border-t border-stone-300/70 pt-6 text-center text-xs tracking-widest text-stone-400">
                  本章约 {countCharacters(activeChapter.content)} 字 · 本章完
                </div>
              </div>
            </article>

            <div className="mt-6 flex items-center justify-between gap-3">
              <Button
                type="button"
                variant="outline"
                disabled={!previousChapter}
                onClick={() => previousChapter && selectChapter(previousChapter.id)}
                className="min-h-11 border-stone-300 bg-white text-stone-700 hover:bg-stone-50 disabled:opacity-40"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
                上一章
              </Button>
              <p className="text-center text-xs leading-5 text-stone-500">
                {activeChapterIndex + 1} / {project.chapters.length}
              </p>
              <Button
                type="button"
                disabled={!nextChapter}
                onClick={() => nextChapter && selectChapter(nextChapter.id)}
                className="min-h-11 bg-teal-900 text-white hover:bg-teal-800 disabled:opacity-40"
              >
                下一章
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
            </div>

            <details className="mt-8 rounded-2xl border border-stone-300/80 p-5 xl:hidden" style={{ background: 'rgba(255, 253, 248, 0.97)' }}>
              <summary className="cursor-pointer font-serif-zh text-xl font-semibold text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700">
                查看世界观与角色设定
              </summary>
              <div className="mt-6">
                <ProjectDetails project={project} />
              </div>
            </details>
          </div>

          <aside className="relative z-10 hidden xl:block">
            <div
              className="sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto rounded-2xl border border-stone-300/80 p-5"
              style={{ background: 'rgba(255, 253, 248, 0.97)' }}
            >
              <ProjectDetails project={project} />
            </div>
          </aside>
        </div>
      </div>
    </main>
  )
}
