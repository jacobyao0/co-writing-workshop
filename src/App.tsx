import { Route, Routes } from 'react-router'
import { Toaster } from 'sonner'
import ComingSoon from '@/pages/ComingSoon'
import Home from '@/pages/Home'
import Reader from '@/pages/Reader'

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/read/:projectId" element={<Reader />} />
        <Route path="*" element={<ComingSoon />} />
      </Routes>
      <Toaster position="top-center" richColors />
    </>
  )
}
