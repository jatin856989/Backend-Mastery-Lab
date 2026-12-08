import { Routes, Route, Link, NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useState, useEffect } from 'react'
import Home from './pages/Home.jsx'
import TopicPage from './pages/TopicPage.jsx'
import SearchPage from './pages/SearchPage.jsx'
import RoadmapPage from './pages/RoadmapPage.jsx'

export default function App() {
  const nav = useNavigate()
  const loc = useLocation()
  const [q, setQ] = useState('')
  useEffect(() => { window.scrollTo(0, 0) }, [loc.pathname])
  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand"><span className="brand-dot" /> Backend Mastery Lab</Link>
        <NavLink to="/" end className="navlink">Universe</NavLink>
        <NavLink to="/roadmap" className="navlink">Roadmap</NavLink>
        <NavLink to="/topic/git" className="navlink">Git Lab</NavLink>
        <span className="grow" />
        <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) nav('/search?q=' + encodeURIComponent(q.trim())) }}>
          <input className="search" placeholder="Search 300+ questions & topics… (e.g. HashMap, N+1, rebase)" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
      </header>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/roadmap" element={<RoadmapPage />} />
        <Route path="/topic/:slug" element={<TopicPage />} />
        <Route path="/topic/:slug/:lab" element={<TopicPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="*" element={<div className="page"><h2>Page not found</h2><Link to="/">Go home</Link></div>} />
      </Routes>
      <footer className="footer">Backend Mastery Lab · Built for learning how backend systems really work · Progress is saved in your browser</footer>
    </>
  )
}
