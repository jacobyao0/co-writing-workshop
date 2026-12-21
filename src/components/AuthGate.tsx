import { useState } from 'react'
import { BookOpenText, Feather } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { login, register } from '@/services/authService'
import { syncAfterLogin } from '@/services/syncService'
import { toast } from 'sonner'
import bgPaper from '@/assets/theme-bg/paper.jpg'

/**
 * 全屏登录门禁：未登录时展示，登录或注册成功后才放行进入网站。
 */
export default function AuthGate({ onAuthed }: { onAuthed: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async () => {
    setError('')
    const name = username.trim()
    if (!name || !password) {
      setError('请输入用户名和密码。')
      return
    }
    if (mode === 'register' && password !== confirm) {
      setError('两次输入的密码不一致。')
      return
    }

    setBusy(true)
    const result = mode === 'login' ? await login(name, password) : await register(name, password)
    setBusy(false)

    if (!result.ok) {
      setError(result.error)
      return
    }

    const pulled = await syncAfterLogin()
    onAuthed()
    toast.success(
      pulled
        ? `欢迎回来，${result.user.username}（已从云端恢复你的作品）`
        : `登录成功，${result.user.username}（本地作品已同步到云端）`,
    )
  }

  return (
    <main
      className="flex min-h-screen items-center justify-center px-5 text-stone-900"
      style={{
        backgroundImage: `linear-gradient(rgba(244, 240, 231, 0.72), rgba(244, 240, 231, 0.88)), url(${bgPaper})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      <section className="w-full max-w-md rounded-2xl border border-stone-300/80 bg-[#fffdf7]/95 px-7 py-9 shadow-[0_16px_45px_rgba(62,62,47,0.12)] sm:px-9">
        <div className="text-center">
          <span className="inline-flex size-12 items-center justify-center rounded-full border border-teal-900/20 bg-teal-900/10 text-teal-900">
            <BookOpenText className="size-6" aria-hidden="true" />
          </span>
          <h1 className="font-serif-zh mt-4 text-2xl font-semibold tracking-wide">共创小说工坊</h1>
          <p className="mt-2 text-sm leading-6 text-stone-500">
            登录后开始创作，作品会自动同步到云端
          </p>
        </div>

        <div className="mt-6 flex gap-2">
          {(['login', 'register'] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setMode(item)
                setError('')
              }}
              className={`h-10 flex-1 rounded-full border text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                mode === item
                  ? 'border-teal-900 bg-teal-900 text-white'
                  : 'border-stone-300 bg-white/80 text-stone-600 hover:text-teal-900'
              }`}
            >
              {item === 'login' ? '登录' : '注册'}
            </button>
          ))}
        </div>

        <form
          className="mt-5 space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            void handleSubmit()
          }}
        >
          <label className="block">
            <span className="mb-1 block text-sm text-stone-600">用户名</span>
            <Input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="2-20 位字母、数字或中文"
              autoComplete="username"
              autoFocus
              className="border-stone-300 bg-white/90 text-stone-800 placeholder:text-stone-400"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm text-stone-600">密码</span>
            <Input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="至少 6 位"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              className="border-stone-300 bg-white/90 text-stone-800 placeholder:text-stone-400"
            />
          </label>
          {mode === 'register' && (
            <label className="block">
              <span className="mb-1 block text-sm text-stone-600">确认密码</span>
              <Input
                type="password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                placeholder="再输入一次密码"
                autoComplete="new-password"
                className="border-stone-300 bg-white/90 text-stone-800 placeholder:text-stone-400"
              />
            </label>
          )}

          {error && <p className="text-sm leading-6 text-amber-800">{error}</p>}

          <Button type="submit" disabled={busy} className="mt-2 h-11 w-full bg-teal-900 text-white hover:bg-teal-800">
            <Feather className="mr-1.5 size-4" aria-hidden="true" />
            {busy ? '请稍候…' : mode === 'login' ? '登录并进入' : '注册并进入'}
          </Button>
        </form>

        <p className="mt-5 text-center text-xs leading-5 text-stone-400">
          新账号注册后，本机已有的作品会自动同步到云端
        </p>
      </section>
    </main>
  )
}
