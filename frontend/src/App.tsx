import { useState, useEffect } from 'react'
import { Routes, Route, Link, useLocation } from 'react-router-dom'
import JITDashboard from './components/JITDashboard'
import AdminPanel from './components/AdminPanel'

export default function App() {
  const location = useLocation()
  const [sessionId, setSessionId] = useState('session-default')

  return (
    <div className="min-h-screen bg-gray-950">
      <nav className="glass sticky top-0 z-50 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <h1 className="text-xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
            PCEU
          </h1>
          <div className="flex gap-4 text-sm">
            <Link
              to="/"
              className={`transition-colors ${location.pathname === '/' ? 'text-blue-400' : 'text-gray-400 hover:text-gray-200'}`}
            >
              Dashboard
            </Link>
            <Link
              to="/admin"
              className={`transition-colors ${location.pathname === '/admin' ? 'text-blue-400' : 'text-gray-400 hover:text-gray-200'}`}
            >
              Admin Panel
            </Link>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="text"
            value={sessionId}
            onChange={(e) => setSessionId(e.target.value)}
            placeholder="Session ID"
            className="bg-gray-800 text-gray-200 text-xs px-3 py-1.5 rounded-lg border border-gray-700 focus:outline-none focus:border-blue-500 w-48"
          />
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 py-6">
        <Routes>
          <Route path="/" element={<JITDashboard sessionId={sessionId} />} />
          <Route path="/admin" element={<AdminPanel />} />
        </Routes>
      </main>
    </div>
  )
}