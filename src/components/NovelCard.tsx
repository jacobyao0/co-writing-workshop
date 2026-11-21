import { Link } from 'react-router'
import { ArrowUpRight, BookOpen, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import type { NovelProject } from '@/types/novel'

const categoryStyles: Record<NovelProject['category'], string> = {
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

export default function NovelCard({ project }: { project: NovelProject }) {
  const totalCharacters = project.chapters.reduce(
    (total, chapter) => total + countCharacters(chapter.content),
    0,
  )

  return (
    <Link to={`/read/${project.id}`} className="group block h-full rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2">
      <Card className="h-full overflow-hidden border-stone-300/70 bg-[#fffdf7]/95 shadow-none transition duration-200 group-hover:-translate-y-1 group-hover:border-teal-800/35 group-hover:shadow-[0_16px_40px_rgba(49,69,64,0.12)]">
        <CardContent className="flex h-full flex-col p-6">
          <div className="mb-5 flex items-start justify-between gap-3">
            <Badge className={`${categoryStyles[project.category]} rounded-full px-3 py-1 font-normal`}>
              {project.category}
            </Badge>
            <ArrowUpRight className="size-5 text-stone-400 transition group-hover:text-teal-800" aria-hidden="true" />
          </div>

          <h3 className="font-serif-zh text-2xl font-semibold tracking-wide text-stone-900 group-hover:text-teal-900">
            {project.title}
          </h3>
          <p className="mt-3 line-clamp-3 flex-1 text-base leading-7 text-stone-600">
            {project.description}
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
  )
}
