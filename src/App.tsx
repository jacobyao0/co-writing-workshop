import { useEffect, useState } from 'react'
import { Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import AuthGate from '@/components/AuthGate'
import { getCurrentUser } from '@/services/authService'
import ComingSoon from '@/pages/ComingSoon'
import Home from '@/pages/Home'
import Reader from '@/pages/Reader'
import Workshop from '@/pages/Workshop'

/** 登录态变化时由 AuthButton 派发，App 监听后刷新门禁。 */
export const AUTH_CHANGED_EVENT = 'co-writing-workshop:auth-changed'

export default function App() {
  const [user, setUser] = useState(() => getCurrentUser())

  useEffect(() => {
    const sync = () => setUser(getCurrentUser())
    window.addEventListener(AUTH_CHANGED_EVENT, sync)
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, sync)
  }, [])

  return (
    <>
      {user ? (
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/read/:projectId" element={<Reader />} />
          <Route path="/write/:projectId" element={<Workshop />} />
          <Route path="*" element={<ComingSoon />} />
        </Routes>
      ) : (
        <AuthGate onAuthed={() => setUser(getCurrentUser())} />
      )}
      <Toaster position="top-center" richColors />
    </>
  )
}
