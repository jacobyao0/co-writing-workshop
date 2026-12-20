import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { PenLine, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  addCustomCategory,
  listCustomCategories,
  listProjects,
  saveProject,
} from '@/services/novelService'
import type { NovelProject } from '@/types/novel'

export default function NewProjectDialog({ triggerClassName }: { triggerClassName?: string }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [categoryHint, setCategoryHint] = useState('')

  const categoryExists = (value: string) => {
    const name = value.trim()
    if (!name) return false

    const existing = new Set<string>([
      ...listProjects().map((project) => project.category.trim()).filter(Boolean),
      ...listCustomCategories(),
    ])
    return existing.has(name)
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const trimmedTitle = title.trim()
    const trimmedCategory = category.trim()
    let hasError = false

    if (!trimmedTitle) {
      setError('请先填写作品名称。')
      hasError = true
    } else {
      setError('')
    }

    if (!trimmedCategory) {
      setCategoryError('请填写分类。')
      hasError = true
    } else {
      setCategoryError('')
    }

    if (hasError) return

    const now = new Date().toISOString()

    const categoryAlreadyExists = categoryExists(trimmedCategory)

    const project: NovelProject = {
      id: crypto.randomUUID(),
      title: trimmedTitle,
      category: trimmedCategory,
      description: description.trim(),
      worldview: '',
      tags: [],
      author: '共创小组',
      characters: [],
      chapters: [],
      createdAt: now,
      updatedAt: now,
    }

    saveProject(project)
    addCustomCategory(trimmedCategory)
    if (categoryAlreadyExists) {
      toast.info('该分类已存在，已直接使用现有分类。')
    }
    setOpen(false)
    setTitle('')
    setCategory('')
    setDescription('')
    setError('')
    setCategoryError('')
    setCategoryHint('')
    toast.success(`《${project.title}》已创建，开始创作吧`)
    navigate(`/write/${project.id}`)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) {
          setError('')
          setCategoryError('')
          setCategoryHint('')
        }
      }}
    >
      <DialogTrigger asChild>
        <Button className={triggerClassName ?? 'bg-teal-900 text-white hover:bg-teal-800'}>
          <Plus className="size-4" aria-hidden="true" />
          新建作品
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto border-stone-300 bg-[#fffdf7] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif-zh text-2xl">新建作品</DialogTitle>
          <DialogDescription className="leading-6">
            先给作品起个名字。世界观、角色和章节可以进入创作工作台后，和 AI 一起逐步生成。
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <label className="block">
            <span className="mb-2 block text-sm font-medium text-stone-800">
              作品名称 <span className="text-amber-700">*</span>
            </span>
            <Input
              value={title}
              onChange={(event) => {
                setTitle(event.target.value)
                if (error) setError('')
              }}
              placeholder="例如：雾中的第七码头"
              autoFocus
              className="border-stone-300 bg-white"
            />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-stone-800">
              分类 <span className="text-amber-700">*</span>
            </span>
            <Input
              value={category}
              onChange={(event) => {
                setCategory(event.target.value)
                if (categoryError) setCategoryError('')
                if (categoryHint) setCategoryHint('')
              }}
              onBlur={() => {
                const value = category.trim()
                if (value && categoryExists(value)) {
                  setCategoryHint('该分类已存在，将直接使用现有分类。')
                } else {
                  setCategoryHint('')
                }
              }}
              placeholder="例如：幻想"
              className="border-stone-300 bg-white"
            />
            {categoryError && (
              <p className="mt-2 text-xs leading-5 text-amber-800">{categoryError}</p>
            )}
            {!categoryError && categoryHint && (
              <p className="mt-2 text-xs leading-5 text-teal-800">{categoryHint}</p>
            )}
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-stone-800">简介（可选）</span>
            <Textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="一句话说明这部作品想写什么。"
              rows={3}
              className="resize-y border-stone-300 bg-white text-base leading-7"
            />
          </label>

          {error && <p className="text-sm leading-6 text-amber-800">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button type="submit" className="bg-teal-900 text-white hover:bg-teal-800">
              <PenLine className="size-4" aria-hidden="true" />
              创建并进入工作台
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
