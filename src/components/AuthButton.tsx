import { useState } from 'react'
import { LogIn, LogOut, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { getCurrentUser, login, logout, register } from '@/services/authService'
import { syncAfterLogin } from '@/services/syncService'
import { toast } from 'sonner'

interface AuthButtonProps {
  /** 登录态或云端数据变化后回调（首页用来刷新作品列表）。 */
  onAuthChanged: () => void
}

export default function AuthButton({ onAuthChanged }: AuthButtonProps) {
  const [user, setUser] = useState(() => getCurrentUser())
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const resetForm = () => {
    setUsername('')
    setPassword('')
    setConfirm('')
    setError('')
  }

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
    setUser(result.user)
    setOpen(false)
    resetForm()
    onAuthChanged()
    window.dispatchEvent(new Event('co-writing-workshop:auth-changed'))
    toast.success(
      pulled
        ? `已登录，欢迎回来，${result.user.username}（已从云端恢复你的作品）`
        : `已登录，${result.user.username}（本地作品已同步到云端）`,
    )
  }

  const handleLogout = () => {
    logout()
    setUser(null)
    onAuthChanged()
    window.dispatchEvent(new Event('co-writing-workshop:auth-changed'))
    toast.success('已退出登录，作品仍保留在本机。')
  }

  if (user) {
    return (
      <div className="flex items-center gap-2">
        <span className="hidden items-center gap-1.5 rounded-full border border-teal-900/25 bg-white/70 px-3 py-1.5 text-sm text-teal-950 sm:inline-flex">
          <UserRound className="size-4" aria-hidden="true" />
          {user.username}
        </span>
        <Button
          type="button"
          variant="outline"
          onClick={handleLogout}
          className="border-teal-900/25 bg-white/70 text-teal-950 hover:bg-teal-950 hover:text-white"
        >
          <LogOut className="size-4" aria-hidden="true" />
          退出
        </Button>
      </div>
    )
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          resetForm()
          setMode('login')
          setOpen(true)
        }}
        className="border-teal-900/25 bg-white/70 text-teal-950 hover:bg-teal-950 hover:text-white"
      >
        <LogIn className="size-4" aria-hidden="true" />
        登录 / 注册
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="border-stone-300 bg-[#fffdf7] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif-zh text-xl">
              {mode === 'login' ? '登录账号' : '注册账号'}
            </DialogTitle>
            <DialogDescription className="leading-6">
              登录后作品与生成记录会自动同步到本机服务，换浏览器或清数据后也能找回。
            </DialogDescription>
          </DialogHeader>

          <div className="flex gap-2">
            {(['login', 'register'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setMode(item)
                  setError('')
                }}
                className={`h-9 flex-1 rounded-full border text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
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
            className="space-y-3"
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

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={busy} className="bg-teal-900 text-white hover:bg-teal-800">
                {busy ? '请稍候…' : mode === 'login' ? '登录' : '注册并登录'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
