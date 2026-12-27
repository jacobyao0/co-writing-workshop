import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowUpRight, PenLine, RotateCcw, Search, Settings2, Sparkles, Trash2 } from 'lucide-react'
import NewProjectDialog from '@/components/NewProjectDialog'
import NovelCard, { countCharacters, formatDate } from '@/components/NovelCard'
import AuthButton from '@/components/AuthButton'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  deleteProject,
  listCustomCategories,
  listProjects,
  removeCustomCategory,
  saveProject,
} from '@/services/novelService'
import { DEFAULT_CATEGORIES } from '@/types/novel'
import type { NovelProject } from '@/types/novel'
import { toast } from 'sonner'

const VISIBLE_CATEGORY_LIMIT = 6

export default function Home() {
  const navigate = useNavigate()
  const [activeCategory, setActiveCategory] = useState('全部')
  const [keyword, setKeyword] = useState('')
  const [customCategories, setCustomCategories] = useState<string[]>(() => listCustomCategories())
  const [managerOpen, setManagerOpen] = useState(false)
  const [managerNotice, setManagerNotice] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)

  const [projects, setProjects] = useState<NovelProject[]>(() => listProjects())

  const categoryUsage = useMemo(() => {
    const usage = new Map<string, number>()

    for (const project of projects) {
      const category = project.category.trim()
      if (category) usage.set(category, (usage.get(category) ?? 0) + 1)
    }

    return usage
  }, [projects])

  const categoryFilters = useMemo(() => {
    return ['全部', ...Array.from(categoryUsage.keys())]
  }, [categoryUsage])

  const visibleCategories = categoryFilters.slice(0, VISIBLE_CATEGORY_LIMIT + 1)
  const hiddenCategories = categoryFilters.slice(VISIBLE_CATEGORY_LIMIT + 1)
  const activeHiddenCategory = hiddenCategories.includes(activeCategory) ? activeCategory : ''

  const presetCategorySet = useMemo(() => new Set<string>(DEFAULT_CATEGORIES), [])

  const managedCategories = useMemo(() => {
    const names = new Set<string>([...DEFAULT_CATEGORIES, ...customCategories])
    for (const category of categoryUsage.keys()) names.add(category)
    return Array.from(names)
  }, [categoryUsage, customCategories])

  useEffect(() => {
    if (activeCategory !== '全部' && !categoryFilters.includes(activeCategory)) {
      setActiveCategory('全部')
    }
  }, [activeCategory, categoryFilters])

  const filteredProjects = useMemo(() => {
    const normalizedKeyword = keyword.trim().toLowerCase()

    const matched = projects.filter((project) => {
      const matchCategory =
        activeCategory === '全部' || project.category === activeCategory
      const searchTarget = [
        project.title,
        project.category,
        project.description,
        project.worldview,
        project.author,
        ...project.tags,
      ]
        .join(' ')
        .toLowerCase()

      return matchCategory && (!normalizedKeyword || searchTarget.includes(normalizedKeyword))
    })

    // 展示层排序：收藏优先，收藏内按 favoritedAt 倒序，其余保持原有顺序。
    return [...matched].sort((a, b) => {
      const aFav = Boolean(a.isFavorite)
      const bFav = Boolean(b.isFavorite)
      if (aFav !== bFav) return aFav ? -1 : 1
      if (aFav && bFav) return (b.favoritedAt ?? 0) - (a.favoritedAt ?? 0)
      return 0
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

  // “进入创作”不绑定固定作品：多本时先让用户选，只有一本才直接进入。
  const sortedProjects = useMemo(
    () => [...projects].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')),
    [projects],
  )

  const handleEnterCreation = () => {
    if (projects.length === 0) {
      toast.info('还没有作品，先新建一部再开始创作吧。')
      return
    }
    if (projects.length === 1) {
      navigate(`/write/${projects[0].id}`)
      return
    }
    setPickerOpen(true)
  }

  const enterProject = (projectId: string) => {
    setPickerOpen(false)
    navigate(`/write/${projectId}`)
  }

  const handleToggleFavorite = (project: NovelProject) => {
    const updated: NovelProject = project.isFavorite
      ? { ...project, isFavorite: false, favoritedAt: undefined }
      : { ...project, isFavorite: true, favoritedAt: Date.now() }
    saveProject(updated)
    setProjects((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
    toast.success(
      updated.isFavorite ? `已收藏《${updated.title}》` : `已取消收藏《${updated.title}》`,
    )
  }

  const handleDeleteProject = (project: NovelProject) => {
    deleteProject(project.id)
    setProjects((prev) => prev.filter((item) => item.id !== project.id))
    toast.success(`已删除《${project.title}》`)
  }

  const handleRemoveCategory = (category: string) => {
    if (presetCategorySet.has(category)) {
      setManagerNotice(`「${category}」是预设分类，不能删除。`)
      return
    }

    const usage = categoryUsage.get(category) ?? 0
    if (usage > 0) {
      setManagerNotice(`「${category}」仍被 ${usage} 部作品使用，请先修改作品分类后再删除。`)
      return
    }

    setCustomCategories(removeCustomCategory(category))
    if (activeCategory === category) setActiveCategory('全部')
    setManagerNotice(`已删除分类「${category}」。`)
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
          <div className="flex items-center gap-2">
            <AuthButton
              onAuthChanged={() => {
                setProjects(listProjects())
                setCustomCategories(listCustomCategories())
              }}
            />
            <Button
              type="button"
              variant="outline"
              onClick={handleEnterCreation}
              className="hidden border-teal-900/25 bg-white/70 text-teal-950 hover:bg-teal-950 hover:text-white md:inline-flex"
            >
              <PenLine className="size-4" aria-hidden="true" />
              进入创作
            </Button>
            <NewProjectDialog triggerClassName="bg-teal-900 text-white hover:bg-teal-800" />
          </div>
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
              <div
                className="flex min-w-0 flex-nowrap items-center gap-2 overflow-x-auto pb-1"
                aria-label="按分类筛选作品"
              >
                {visibleCategories.map((category) => {
                  const active = category === activeCategory
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setActiveCategory(category)}
                      className={`h-10 shrink-0 rounded-full border px-4 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 ${
                        active
                          ? 'border-teal-900 bg-teal-900 text-white'
                          : 'border-stone-300 bg-white/80 text-stone-600 hover:border-teal-800/50 hover:text-teal-900'
                      }`}
                    >
                      {category}
                    </button>
                  )
                })}

                {hiddenCategories.length > 0 && (
                  <select
                    value={activeHiddenCategory || '__more__'}
                    onChange={(event) => {
                      if (event.target.value !== '__more__') {
                        setActiveCategory(event.target.value)
                      }
                    }}
                    aria-label="更多分类"
                    className={`h-10 shrink-0 rounded-full border px-3 text-sm outline-none transition focus-visible:ring-2 focus-visible:ring-teal-700 ${
                      activeHiddenCategory
                        ? 'border-teal-900 bg-teal-900 text-white'
                        : 'border-stone-300 bg-white/80 text-stone-600'
                    }`}
                  >
                    <option value="__more__">更多分类（{hiddenCategories.length}）</option>
                    {hiddenCategories.map((category) => (
                      <option key={category} value={category}>
                        {category}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setManagerNotice('')
                    setManagerOpen(true)
                  }}
                  className="flex h-10 shrink-0 items-center gap-1 rounded-full border border-stone-300 bg-white/80 px-3 text-sm text-stone-600 transition hover:border-teal-800/50 hover:text-teal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                >
                  <Settings2 className="size-4" aria-hidden="true" />
                  管理分类
                </button>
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
                <NovelCard
                  key={project.id}
                  project={project}
                  onToggleFavorite={handleToggleFavorite}
                  onDelete={handleDeleteProject}
                />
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

      <Dialog
        open={managerOpen}
        onOpenChange={(next) => {
          setManagerOpen(next)
          if (!next) setManagerNotice('')
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto border-stone-300 bg-[#fffdf7] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif-zh text-xl">管理分类</DialogTitle>
            <DialogDescription className="leading-6">
              分类来自作品实际使用情况。预设分类和仍被作品使用的分类不能删除。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            {managedCategories.map((category) => {
              const isPreset = presetCategorySet.has(category)
              const usage = categoryUsage.get(category) ?? 0

              return (
                <div
                  key={category}
                  className="flex items-center justify-between gap-3 rounded-xl border border-stone-300/80 bg-white/70 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-stone-800">{category}</p>
                    <p className="text-xs text-stone-500">
                      {isPreset
                        ? '预设分类'
                        : usage > 0
                          ? `被 ${usage} 部作品使用`
                          : '未被任何作品使用'}
                    </p>
                  </div>

                  {!isPreset && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemoveCategory(category)}
                      className={`shrink-0 ${
                        usage > 0
                          ? 'text-stone-400 hover:bg-stone-100 hover:text-stone-500'
                          : 'text-amber-800 hover:bg-amber-50 hover:text-amber-900'
                      }`}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      删除
                    </Button>
                  )}
                </div>
              )
            })}
          </div>

          {managerNotice && (
            <p className="text-sm leading-6 text-amber-800">{managerNotice}</p>
          )}

          <div className="flex justify-end">
            <Button type="button" variant="outline" onClick={() => setManagerOpen(false)}>
              关闭
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto border-stone-300 bg-[#fffdf7] sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif-zh text-xl">选择要创作的作品</DialogTitle>
            <DialogDescription className="leading-6">
              共 {projects.length} 部作品。进入后会载入该作品的世界观、角色、章节与长期记忆。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            {sortedProjects.map((project, index) => (
              <button
                key={project.id}
                type="button"
                onClick={() => enterProject(project.id)}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-stone-300/80 bg-white/70 px-4 py-3 text-left transition hover:border-teal-800/40 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
              >
                <span className="min-w-0">
                  <span className="block truncate font-serif-zh text-base font-semibold text-stone-900">
                    {project.title}
                  </span>
                  <span className="mt-1 block text-xs text-stone-500">
                    {project.category} · {project.chapters.length} 章 · 更新于 {formatDate(project.updatedAt)}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {index === 0 && (
                    <span className="rounded-full border border-teal-800/25 bg-teal-900/10 px-2 py-0.5 text-[11px] text-teal-900">
                      最近编辑
                    </span>
                  )}
                  <ArrowUpRight className="size-4 text-stone-400" aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </main>
  )
}
