import { Link } from 'react-router-dom'
import { TOPICS, PHASES } from '../data/topics.js'
import qa from '../data/qa.json'
import { useProgress, qid } from '../data/progress.js'

export default function RoadmapPage() {
  const [p] = useProgress()
  return (
    <div className="page">
      <h1 style={{ letterSpacing: -1 }}>🗺️ Your 16-week roadmap</h1>
      <p className="section-sub">~2–3 hours a day: 1.5–2 hrs on the week's topic (labs first, then Q&A, then flashcards) + 45–60 min DSA. Sundays: flashcards marked “Revise”.</p>
      {Object.entries(PHASES).map(([ph, info]) => (
        <div key={ph} className="viz" style={{ marginBottom: 16, borderColor: info.color + '55' }}>
          <h2 style={{ marginTop: 0, color: info.color }}>{info.name}</h2>
          <table className="ref">
            <thead><tr><th>When</th><th>Topic</th><th>Labs</th><th>Covers</th><th>Progress</th></tr></thead>
            <tbody>
              {TOPICS.filter((t) => t.phase === Number(ph)).map((t) => {
                const n = qa[t.key]?.qa.length || 0
                const d = Array.from({ length: n }).filter((_, i) => p[qid(t.key, i)] === 'done').length
                return (
                  <tr key={t.slug}>
                    <td style={{ whiteSpace: 'nowrap' }}>{t.week}</td>
                    <td><Link to={'/topic/' + t.slug}><b>{t.icon} {t.title}</b></Link></td>
                    <td>{t.labs.map((l) => <div key={l.id}><Link to={`/topic/${t.slug}/${l.id}`}>{l.title}</Link></div>)}</td>
                    <td style={{ color: 'var(--muted)', fontSize: 12.5 }}>{t.micro.join(' · ')}</td>
                    <td style={{ minWidth: 110 }}>{d}/{n}<div className="progress"><div style={{ width: n ? (d / n) * 100 + '%' : 0 }} /></div></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}
