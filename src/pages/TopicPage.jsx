import { Suspense, useState, useMemo } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { bySlug, TOPICS, PHASES } from '../data/topics.js'
import qa from '../data/qa.json'
import { useProgress, qid } from '../data/progress.js'
import { VIZ } from '../viz/registry.js'
import { ErrorBoundary } from '../components/ErrorBoundary.jsx'

export function QAList({ topicKey, items, startIndex = 0, showTopic }) {
  const [progress, setProgress] = useProgress()
  const [open, setOpen] = useState({})
  return items.map(({ q, i, key }) => {
    const id = qid(key || topicKey, i)
    const st = progress[id]
    const isOpen = open[id]
    return (
      <div className="qa" key={id}>
        <div className="qa-q" onClick={() => setOpen((o) => ({ ...o, [id]: !o[id] }))}>
          <span className="num">#{i + 1 + startIndex}</span>
          <h4>{q.q}{showTopic && <span className="pill" style={{ marginLeft: 8 }}>{showTopic(key)}</span>}</h4>
          <span className={'lvl ' + q.l}>{q.l}</span>
          <button className={'status-btn ' + (st || '')} onClick={(e) => { e.stopPropagation(); setProgress(id, st === 'done' ? 'revise' : st === 'revise' ? null : 'done') }}>
            {st === 'done' ? '✓ Done' : st === 'revise' ? '↻ Revise' : 'Mark'}
          </button>
          <span style={{ color: 'var(--muted)' }}>{isOpen ? '▲' : '▼'}</span>
        </div>
        {isOpen && <div className="qa-a fade-in"><span className="pill" style={{ marginBottom: 8 }}>{q.s}</span>{'\n'}{q.a}</div>}
      </div>
    )
  })
}

function QATab({ t }) {
  const data = qa[t.key]?.qa || []
  const [progress] = useProgress()
  const [lvl, setLvl] = useState('All')
  const [st, setSt] = useState('All')
  const [text, setText] = useState('')
  const items = data.map((q, i) => ({ q, i })).filter(({ q, i }) => {
    const s = progress[qid(t.key, i)]
    if (lvl !== 'All' && q.l !== lvl) return false
    if (st === 'Done' && s !== 'done') return false
    if (st === 'Revise' && s !== 'revise') return false
    if (st === 'Not done' && s === 'done') return false
    if (text && !(q.q + q.a).toLowerCase().includes(text.toLowerCase())) return false
    return true
  })
  const done = data.filter((_, i) => progress[qid(t.key, i)] === 'done').length
  return (
    <>
      <div className="qa-tools">
        <input className="input" placeholder="Filter questions…" value={text} onChange={(e) => setText(e.target.value)} />
        {['All', 'Basic', 'Intermediate', 'Advanced'].map((l) => <button key={l} className={'btn small' + (lvl === l ? ' on' : '')} onClick={() => setLvl(l)}>{l}</button>)}
        <select className="input" value={st} onChange={(e) => setSt(e.target.value)}>{['All', 'Not done', 'Done', 'Revise'].map((x) => <option key={x}>{x}</option>)}</select>
        <span className="spacer" style={{ flex: 1 }} />
        <span className="pill">✓ {done} / {data.length} mastered</span>
      </div>
      <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 0 }}>Click a question to reveal the answer. Click "Mark" to cycle: Done → Revise → clear.</p>
      <QAList topicKey={t.key} items={items} />
    </>
  )
}

function Flashcards({ t }) {
  const data = qa[t.key]?.qa || []
  const [i, setI] = useState(0)
  const [flip, setFlip] = useState(false)
  const [, setProgress] = useProgress()
  if (!data.length) return null
  const q = data[i]
  const go = (d) => { setFlip(false); setTimeout(() => setI((x) => (x + d + data.length) % data.length), 150) }
  return (
    <div style={{ maxWidth: 820, margin: '0 auto' }}>
      <div className={'flashcard' + (flip ? ' flipped' : '')} onClick={() => setFlip((f) => !f)}>
        <div className="flashcard-inner">
          <div className="fc-face fc-front"><span className={'lvl ' + q.l} style={{ marginBottom: 14 }}>{q.l} · {q.s}</span>{q.q}<small style={{ color: 'var(--muted)', fontSize: 13, marginTop: 18, fontWeight: 500 }}>Answer aloud, then click to flip</small></div>
          <div className="fc-face fc-back">{q.a}</div>
        </div>
      </div>
      <div className="controls" style={{ justifyContent: 'center' }}>
        <button className="btn" onClick={() => go(-1)}>◀ Prev</button>
        <span className="pill">{i + 1} / {data.length}</span>
        <button className="btn" onClick={() => go(1)}>Next ▶</button>
        <button className="btn" onClick={() => { setProgress(qid(t.key, i), 'revise'); go(1) }}>↻ Revise later</button>
        <button className="btn primary" onClick={() => { setProgress(qid(t.key, i), 'done'); go(1) }}>✓ I knew it</button>
      </div>
    </div>
  )
}

export default function TopicPage() {
  const { slug, lab } = useParams()
  const nav = useNavigate()
  const t = bySlug[slug]
  const [tab, setTab] = useState('labs')
  const idx = TOPICS.indexOf(t)
  const labId = lab && t?.labs.some((l) => l.id === lab) ? lab : t?.labs[0]?.id
  const Comp = useMemo(() => VIZ[labId], [labId])
  if (!t) return <div className="page"><h2>Topic not found</h2><Link to="/">Back</Link></div>
  const prevT = TOPICS[idx - 1], nextT = TOPICS[idx + 1]
  return (
    <div className="page" style={{ '--c': t.color }}>
      <div className="topic-head">
        <div className="big-icon">{t.icon}</div>
        <div style={{ flex: 1 }}>
          <span className="phase-chip" style={{ background: PHASES[t.phase].color + '22', color: PHASES[t.phase].color }}>{PHASES[t.phase].name} · {t.week}</span>
          <h1>{t.title}</h1>
          <p>{t.desc}</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {prevT && <Link className="btn small" to={'/topic/' + prevT.slug}>◀ {prevT.title}</Link>}
          {nextT && <Link className="btn small" to={'/topic/' + nextT.slug}>{nextT.title} ▶</Link>}
        </div>
      </div>
      <div className="tabs">
        {[['labs', `🔬 Visual Labs (${t.labs.length})`], ['qa', `❓ Interview Q&A (${qa[t.key]?.qa.length || 0})`], ['cards', '🃏 Flashcards'], ['micro', '✅ Micro-topics']].map(([k, l]) => (
          <button key={k} className={'tab' + (tab === k ? ' active' : '')} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'labs' && (
        <div className="lab-layout">
          <div className="lab-list">
            {t.labs.map((l, k) => (
              <button key={l.id} className={'lab-item' + (l.id === labId ? ' active' : '')} onClick={() => nav(`/topic/${t.slug}/${l.id}`)}>
                {k + 1}. {l.title}<small>{l.sub}</small>
              </button>
            ))}
          </div>
          <div>
            <ErrorBoundary key={labId}>
              <Suspense fallback={<div className="viz"><p className="pulse">Loading lab…</p></div>}>
                {Comp ? <Comp key={labId} /> : <div className="viz">Lab coming soon.</div>}
              </Suspense>
            </ErrorBoundary>
          </div>
        </div>
      )}
      {tab === 'qa' && <QATab t={t} />}
      {tab === 'cards' && <Flashcards t={t} />}
      {tab === 'micro' && (
        <div className="viz">
          <h2 style={{ marginTop: 0 }}>Everything to know in {t.title}</h2>
          <ul className="micro-list">{t.micro.map((m) => <li key={m}>{m}</li>)}</ul>
        </div>
      )}
    </div>
  )
}
