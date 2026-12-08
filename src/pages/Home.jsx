import { Suspense, lazy } from 'react'
import { Link } from 'react-router-dom'
import { TOPICS, PHASES } from '../data/topics.js'
import qa from '../data/qa.json'
import { useProgress, qid } from '../data/progress.js'

const Galaxy = lazy(() => import('../three/Galaxy.jsx'))

export function TopicCard({ t, progress }) {
  const total = qa[t.key]?.qa.length || 0
  const done = Array.from({ length: total }).filter((_, i) => progress[qid(t.key, i)] === 'done').length
  return (
    <Link to={'/topic/' + t.slug} className="topic-card" style={{ '--c': t.color }}>
      <div className="glow" />
      <div className="icon">{t.icon}</div>
      <h3>{t.title}</h3>
      <p>{t.desc}</p>
      <div className="meta">
        <span className="phase-chip" style={{ background: PHASES[t.phase].color + '22', color: PHASES[t.phase].color }}>{t.week}</span>
        <span>🔬 {t.labs.length} visual labs</span>
        <span>❓ {total} questions</span>
      </div>
      <div className="progress"><div style={{ width: total ? (done / total) * 100 + '%' : 0 }} /></div>
    </Link>
  )
}

export default function Home() {
  const [progress] = useProgress()
  const totalQ = Object.values(qa).reduce((a, v) => a + v.qa.length, 0)
  const totalLabs = TOPICS.reduce((a, t) => a + t.labs.length, 0)
  const doneQ = Object.values(progress).filter((v) => v === 'done').length
  return (
    <>
      <section className="hero">
        <Suspense fallback={<div className="hint">Loading the universe…</div>}><Galaxy /></Suspense>
        <div className="hero-overlay">
          <span className="pill">🪐 {TOPICS.length} topics · {totalLabs} interactive labs · {totalQ} interview questions</span>
          <h1>See how backend systems <span className="grad">actually work.</span></h1>
          <p>Every planet is a topic. Click one to open hands-on visual labs — HashMap buckets, GC generations, thread pools, B+ trees, Kafka partitions, rate limiters, Git graphs — plus interview Q&A explained simply.</p>
          <div className="hero-cta">
            <Link className="btn primary" to="/topic/collections/hashmap">▶ Try the HashMap lab</Link>
            <Link className="btn" to="/roadmap">🗺️ 16-week roadmap</Link>
            <Link className="btn" to="/topic/git/git-sim">🌿 Git simulator</Link>
          </div>
          {doneQ > 0 && <p style={{ marginTop: 14 }}>Your progress: <b className="ok">{doneQ}</b> / {totalQ} questions mastered</p>}
        </div>
        <div className="hint">Drag to rotate · Scroll to zoom · Click a planet</div>
      </section>
      <div className="page">
        {Object.entries(PHASES).map(([ph, info]) => (
          <section key={ph}>
            <h2 className="section-title" style={{ color: info.color }}>{info.name}</h2>
            <div className="topic-grid">
              {TOPICS.filter((t) => t.phase === Number(ph)).map((t) => <TopicCard key={t.slug} t={t} progress={progress} />)}
            </div>
          </section>
        ))}
      </div>
    </>
  )
}
