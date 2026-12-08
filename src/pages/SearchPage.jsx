import { useSearchParams, Link } from 'react-router-dom'
import qa from '../data/qa.json'
import { TOPICS } from '../data/topics.js'
import { QAList } from './TopicPage.jsx'

export default function SearchPage() {
  const [sp] = useSearchParams()
  const q = (sp.get('q') || '').toLowerCase()
  const words = q.split(/\s+/).filter(Boolean)
  const match = (s) => words.every((w) => s.toLowerCase().includes(w))
  const topicHits = TOPICS.filter((t) => match(t.title + ' ' + t.desc + ' ' + t.micro.join(' ')))
  const labHits = TOPICS.flatMap((t) => t.labs.filter((l) => match(l.title + ' ' + l.sub)).map((l) => ({ t, l })))
  const byKey = Object.fromEntries(TOPICS.map((t) => [t.key, t]))
  const qHits = Object.entries(qa).flatMap(([key, v]) => v.qa.map((qq, i) => ({ q: qq, i, key })).filter(({ q: x }) => match(x.q + ' ' + x.a)))
  qHits.sort((a, b) => (match(b.q.q) ? 1 : 0) - (match(a.q.q) ? 1 : 0))
  return (
    <div className="page">
      <h1>Results for “{sp.get('q')}”</h1>
      {labHits.length > 0 && <><h2 className="section-title">🔬 Visual labs</h2>
        <div className="topic-grid">{labHits.map(({ t, l }) => <Link key={l.id} className="topic-card" style={{ '--c': t.color }} to={`/topic/${t.slug}/${l.id}`}><div className="glow" /><h3>{t.icon} {l.title}</h3><p>{l.sub} · {t.title}</p></Link>)}</div></>}
      {topicHits.length > 0 && <><h2 className="section-title">🪐 Topics</h2>
        <div className="topic-grid">{topicHits.map((t) => <Link key={t.slug} className="topic-card" style={{ '--c': t.color }} to={'/topic/' + t.slug}><div className="glow" /><h3>{t.icon} {t.title}</h3><p>{t.desc}</p></Link>)}</div></>}
      <h2 className="section-title">❓ Questions ({qHits.length})</h2>
      {qHits.length === 0 ? <p className="section-sub">No questions matched. Try fewer words.</p> :
        <QAList items={qHits.slice(0, 80)} showTopic={(k) => byKey[k]?.title} />}
    </div>
  )
}
