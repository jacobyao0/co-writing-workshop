import { Link } from 'react-router'
import { ArrowLeft, BookOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'

export default function ComingSoon() {
  return (
    <main className="paper-texture flex min-h-screen items-center justify-center bg-[#f4f0e7] px-5 text-stone-900">
      <section className="w-full max-w-lg rounded-2xl border border-stone-300/80 bg-white/75 p-8 text-center shadow-sm">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full border border-teal-900/20 bg-teal-900/10 text-teal-900">
          <BookOpen className="size-7" aria-hidden="true" />
        </div>
        <h1 className="font-serif-zh mt-5 text-3xl font-semibold">这个页面还在建设中</h1>
        <p className="mt-3 text-sm leading-7 text-stone-600">
          你访问的地址还没有对应功能。作品库、阅读页和 AI 创作工作台已经可以使用。
        </p>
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
