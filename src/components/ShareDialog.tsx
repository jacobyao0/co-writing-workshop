import { useRef, useState } from 'react'
import { Check, Copy, Download, Share2 } from 'lucide-react'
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
import {
  buildFullText,
  buildShareText,
  copyText,
  downloadTextFile,
  safeFileName,
} from '@/lib/share'
import type { NovelProject } from '@/types/novel'

export default function ShareDialog({ project }: { project: NovelProject }) {
  const [copied, setCopied] = useState(false)
  const [showManualCopy, setShowManualCopy] = useState(false)
  const manualCopyRef = useRef<HTMLTextAreaElement>(null)
  const shareText = buildShareText(project)

  const handleCopyShareText = async () => {
    try {
      await copyText(shareText)
      setCopied(true)
      setShowManualCopy(false)
      toast.success('分享文案已复制')
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setShowManualCopy(true)
      toast.info('文本已选中，请按 ⌘C 或 Ctrl+C 手动复制')
      window.setTimeout(() => {
        manualCopyRef.current?.focus()
        manualCopyRef.current?.select()
      }, 0)
    }
  }

  const handleDownload = () => {
    try {
      downloadTextFile(safeFileName(project.title), buildFullText(project))
      toast.success('TXT 文件已开始下载')
    } catch {
      toast.error('导出失败，请稍后重试')
    }
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="min-h-11 border-teal-900/25 bg-white/70 px-3 text-teal-950 hover:bg-teal-950 hover:text-white sm:px-4"
        >
          <Share2 className="size-4" aria-hidden="true" />
          分享作品
        </Button>
      </DialogTrigger>
      <DialogContent className="border-stone-300 bg-[#fffdf7]">
        <DialogHeader>
          <DialogTitle className="font-serif-zh text-2xl">分享《{project.title}》</DialogTitle>
          <DialogDescription className="leading-6">
            复制一段作品介绍发给同学，或者导出包含设定和全部章节的 TXT 文件。
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-stone-300/80 bg-white/80 p-4 text-sm leading-7 text-stone-700">
          <p className="mb-2 font-medium text-stone-900">分享预览</p>
          <p className="line-clamp-6 whitespace-pre-wrap">{shareText}</p>
        </div>

        {showManualCopy && (
          <div>
            <label htmlFor="manual-share-text" className="mb-2 block text-sm font-medium text-stone-800">
              自动复制受限，请按 ⌘C（Windows 按 Ctrl+C）
            </label>
            <textarea
              id="manual-share-text"
              ref={manualCopyRef}
              value={shareText}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
              className="h-36 w-full resize-none rounded-xl border border-teal-900/30 bg-white p-3 text-sm leading-6 text-stone-800 outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
            />
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Button
            onClick={handleCopyShareText}
            className="min-h-11 bg-teal-900 text-white hover:bg-teal-800"
          >
            {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            {copied ? '已复制' : '复制分享文案'}
          </Button>
          <Button
            onClick={handleDownload}
            variant="outline"
            className="min-h-11 border-teal-900/25 bg-white text-teal-950 hover:bg-teal-950 hover:text-white"
          >
            <Download className="size-4" aria-hidden="true" />
            导出 TXT
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
