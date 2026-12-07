import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { PenLine, RotateCcw, Search, Sparkles } from 'lucide-react'
import NovelCard, { countCharacters } from '@/components/NovelCard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { listProjects } from '@/services/novelService'
import type { NovelCategory } from '@/types/novel'

const categories: Array<'全部' | NovelCategory> = ['全部', '幻想', '悬疑', '校园', '科幻']

export default function Home() {
  const [activeCategory, setActiveCategory] = useState<'全部' | NovelCategory>('全部')
  const [keyword, setKeyword] = useState('')

  const projects = useMemo(() => listProjects(), [])

  const filteredProjects = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase()

    return projects.filter((project) => {
      const matchCategory = activeCategory === '全部' || project.category === activeCategory
      const searchTarget = [
        project.title,
        project.description,
        project.worldview,
        project.author,
        ...project.tags,
      ]
        .join(' ')
        .toLowerCase()

      return matchCategory && (!normalizedKeyword || searchTarget.includes(normalizedKeyword))
    })
  }, [activeCategory, keyword, projects])

  const totalChapters = projects.reduce((total, project) => total + project.chapters.length, 0)
  const totalCharacters = projects.reduce(
    (total, project) =>
      total + project.chapters.reduce((sum, chapter) => sum + countCharacters(chapter.content), 0),
    0,
  )

  const resetFilters = () => {
    setActiveCategory('全部')
    setKeyword('')
  }

  return (
    <main className="min-h-screen bg-[#f4f0e7] text-stone-900">
      <div className="paper-texture min-h-screen">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-full border border-teal-900/25 bg-white/70 text-teal-900">
              <Sparkles className="size-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-serif-zh text-xl font-semibold tracking-wide">共创小说工坊</p>
              <p className="text-xs text-stone-500">AI 创意与智能体类 · D1</p>
            </div>
          </div>
          <Button asChild className="hidden bg-teal-900 text-white hover:bg-teal-800 sm:inline-flex">
            <Link to={projects[0] ? `/write/${projects[0].id}` : '/'}>
              <PenLine className="size-4" aria-hidden="true" />
              进入创作
            </Link>
          </Button>
        </header>

        <section className="mx-auto max-w-6xl px-5 pt-8 sm:px-8 sm:pt-14">
          <div className="grid gap-8 lg:grid-cols-[1fr_280px] lg:items-end">
            <div>
              <p className="mb-4 text-sm font-medium tracking-[0.3em] text-teal-900">CO-WRITING WORKSHOP</p>
              <h1 className="font-serif-zh max-w-3xl text-4xl font-semibold leading-tight tracking-wide text-stone-950 sm:text-5xl">
                把世界观交给 AI，
                <br />
                把故事的方向留给自己。
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-8 text-stone-600 sm:text-lg">
                从世界观构思、角色设定，到章节续写和文本修改，全流程都可以和 AI 一起完成。
              </p>
            </div>

            <div className="rounded-2xl border border-stone-300/80 bg-white/65 p-5 shadow-[0_10px_30px_rgba(68,64,52,0.08)]">
              <p className="text-sm text-stone-500">当前素材库</p>
              <div className="mt-3 grid grid-cols-3 gap-3 text-center">
                <div>
                  <p className="font-serif-zh text-3xl font-semibold text-teal-900">{projects.length}</p>
                  <p className="mt-1 text-xs text-stone-500">部作品</p>
                </div>
                <div>
                  <p className="font-serif-zh text-3xl font-semibold text-teal-900">{totalChapters}</p>
                  <p className="mt-1 text-xs text-stone-500">个章节</p>
                </div>
                <div>
                  <p className="font-serif-zh text-3xl font-semibold text-teal-900">{Math.round(totalCharacters / 1000)}k</p>
                  <p className="mt-1 text-xs text-stone-500">字素材</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
          <div className="rounded-2xl border border-stone-300/80 bg-white/70 p-4 shadow-sm sm:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap gap-2" aria-label="按分类筛选作品">
                {categories.map((category) => {
                  const active = category === activeCategory
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setActiveCategory(category)}
                      className={`h-10 rounded-full border px-4 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 ${
                        active
                          ? 'border-teal-900 bg-teal-900 text-white'
                          : 'border-stone-300 bg-white/80 text-stone-600 hover:border-teal-800/50 hover:text-teal-900'
                      }`}
                    >
                      {category}
                    </button>
                  )
                })}
              </div>

              <label className="relative w-full lg:w-72">
                <span className="sr-only">搜索作品、标签或简介</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" aria-hidden="true" />
                <Input
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  placeholder="搜索作品、标签或简介"
                  className="h-10 border-stone-300 bg-white/90 pl-9 text-stone-800 placeholder:text-stone-400"
                />
              </label>
            </div>
          </div>

          <div className="mt-6 flex items-end justify-between gap-4">
            <div>
              <h2 className="font-serif-zh text-2xl font-semibold text-stone-950">作品库</h2>
              <p className="mt-1 text-sm text-stone-500">
                {filteredProjects.length === projects.length
                  ? `共 ${projects.length} 部作品`
                  : `筛选出 ${filteredProjects.length} 部作品`}
              </p>
            </div>
          </div>

          {filteredProjects.length > 0 ? (
            <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {filteredProjects.map((project) => (
                <NovelCard key={project.id} project={project} />
              ))}
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border border-dashed border-stone-400/70 bg-white/55 px-6 py-16 text-center">
              <p className="font-serif-zh text-2xl text-stone-800">没有找到匹配的作品</p>
              <p className="mt-2 text-sm leading-6 text-stone-500">
                试试更换关键词，或者清空分类条件。
              </p>
              <Button onClick={resetFilters} variant="outline" className="mt-5 border-teal-900/25 bg-white text-teal-950 hover:bg-teal-950 hover:text-white">
                <RotateCcw className="size-4" aria-hidden="true" />
                清空筛选
              </Button>
            </div>
          )}
        </section>

        <footer className="mx-auto max-w-6xl px-5 pb-8 pt-4 text-xs leading-6 text-stone-500 sm:px-8">
          <p>当前进度：作品库首页。阅读页、分享导出、创作工作台将按模块逐步接入。</p>
        </footer>
      </div>
    </main>
  )
}
