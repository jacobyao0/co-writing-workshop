import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowUpRight, BookOpen, Bookmark, MoreHorizontal, PenLine, Trash2, Users } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { NovelProject } from '@/types/novel'

const DEFAULT_CATEGORY_STYLE = 'border-stone-700/25 bg-stone-800/10 text-stone-800'

const categoryStyles: Record<string, string> = {
  幻想: 'border-teal-800/25 bg-teal-900/10 text-teal-900',
  悬疑: 'border-stone-700/25 bg-stone-800/10 text-stone-800',
  校园: 'border-amber-700/25 bg-amber-700/10 text-amber-800',
  科幻: 'border-sky-800/25 bg-sky-800/10 text-sky-900',
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(new Date(value))
}

export function countCharacters(text: string) {
  return text.replace(/\s/g, '').length
}

export default function NovelCard({
  project,
  onToggleFavorite,
  onDelete,
}: {
  project: NovelProject
  onToggleFavorite: (project: NovelProject) => void
  onDelete: (project: NovelProject) => void
}) {
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const navigate = useNavigate()
  const isFavorite = Boolean(project.isFavorite)

  const totalCharacters = project.chapters.reduce(
    (total, chapter) => total + countCharacters(chapter.content),
    0,
  )

  return (
    <div className="group relative h-full">
      <Link
        to={`/read/${project.id}`}
        className="block h-full rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2"
      >
        <Card className="h-full overflow-hidden border-stone-300/70 bg-[#fffdf7]/95 shadow-none transition duration-200 group-hover:-translate-y-1 group-hover:border-teal-800/35 group-hover:shadow-[0_16px_40px_rgba(49,69,64,0.12)]">
          <CardContent className="flex h-full flex-col p-6">
            <div className="mb-5 flex items-start justify-between gap-3 pr-10">
              <Badge className={`${categoryStyles[project.category] ?? DEFAULT_CATEGORY_STYLE} rounded-full px-3 py-1 font-normal`}>
                {project.category}
              </Badge>
              <div className="flex items-center gap-2">
                {isFavorite && (
                  <Bookmark
                    className="size-5 fill-yellow-400 text-yellow-500"
                    aria-label="已收藏"
                  />
                )}
                <ArrowUpRight className="size-5 text-stone-400 transition group-hover:text-teal-800" aria-hidden="true" />
              </div>
            </div>

            <h3 className="font-serif-zh text-2xl font-semibold tracking-wide text-stone-900 group-hover:text-teal-900">
              {project.title}
            </h3>
            <p className="mt-3 line-clamp-3 flex-1 text-base leading-7 text-stone-600">
              {project.description.trim() || '还没有简介，进入工作台把故事写起来。'}
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              {project.tags.slice(0, 3).map((tag) => (
                <span key={tag} className="rounded-full border border-stone-300/80 px-2.5 py-1 text-xs text-stone-600">
                  {tag}
                </span>
              ))}
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-stone-300/70 pt-4 text-sm text-stone-500">
              <span className="flex items-center gap-1.5">
                <BookOpen className="size-4" aria-hidden="true" />
                {project.chapters.length} 章 · 约 {totalCharacters} 字
              </span>
              <span className="flex items-center gap-1.5">
                <Users className="size-4" aria-hidden="true" />
                {project.characters.length} 个角色
              </span>
            </div>
          </CardContent>
        </Card>
      </Link>

      <div
        className="absolute right-4 top-4 z-10"
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <DropdownMenu modal={false} open={menuOpen} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`《${project.title}》更多操作`}
              onClick={(event) => event.stopPropagation()}
              className="flex size-8 items-center justify-center rounded-full border border-stone-300/80 bg-white/85 text-stone-500 shadow-sm backdrop-blur transition hover:border-teal-800/35 hover:text-teal-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            >
              <MoreHorizontal className="size-4" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-40 border-stone-300 bg-[#fffdf7]"
          >
            <DropdownMenuItem
              onSelect={() => {
                setMenuOpen(false)
                navigate(`/write/${project.id}`)
              }}
            >
              <PenLine />
              进入创作
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                setMenuOpen(false)
                onToggleFavorite(project)
              }}
            >
              <Bookmark className={isFavorite ? 'fill-yellow-400 text-yellow-500' : ''} />
              {isFavorite ? '取消收藏' : '收藏'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                setMenuOpen(false)
                setConfirmOpen(true)
              }}
            >
              <Trash2 />
              删除作品
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="border-stone-300 bg-[#fffdf7]">
          <AlertDialogHeader>
            <AlertDialogTitle>删除《{project.title}》？</AlertDialogTitle>
            <AlertDialogDescription>
              该作品的章节、角色和生成记录将一并删除，此操作无法撤销。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              className="bg-amber-800 text-white hover:bg-amber-900"
              onClick={() => onDelete(project)}
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
