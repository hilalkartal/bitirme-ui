import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import Sidebar from './components/Sidebar'
import PhotosPage from './pages/PhotosPage'
import AlbumsPage from './pages/AlbumsPage'
import TagsPage from './pages/TagsPage'

export default function App() {
  return (
    <BrowserRouter>
      <div className="flex h-screen bg-slate-50 overflow-hidden">
        <Sidebar />
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <Routes>
            <Route path="/" element={<Navigate to="/photos" replace />} />
            <Route path="/photos" element={<PhotosPage />} />
            <Route path="/albums" element={<AlbumsPage />} />
            <Route path="/tags" element={<TagsPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}
