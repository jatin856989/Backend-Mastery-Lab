import { useEffect, useRef, useState, useCallback } from 'react'

/* ---------- stepper hook: drives any step-by-step visual ---------- */
export function useStepper(count, { ms = 1800, loop = false } = {}) {
  const [i, setI] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => {
      setI((x) => {
        if (x + 1 >= count) { if (loop) return 0; setPlaying(false); return x }
        return x + 1
      })
    }, ms / speed)
    return () => clearTimeout(t)
  }, [playing, i, count, ms, speed, loop])
  useEffect(() => { if (i >= count) setI(0) }, [count, i])
  return {
    i, playing, speed, setSpeed, setI,
    next: () => setI((x) => Math.min(count - 1, x + 1)),
    prev: () => setI((x) => Math.max(0, x - 1)),
    reset: () => { setPlaying(false); setI(0) },
    toggle: () => { if (i >= count - 1) setI(0); setPlaying((p) => !p) },
  }
}

export function StepControls({ s, count, extra }) {
  return (
    <div className="controls">
      <button className="btn small" onClick={s.reset}>⟲ Reset</button>
      <button className="btn small" onClick={s.prev} disabled={s.i === 0}>◀ Prev</button>
      <button className="btn small primary" onClick={s.toggle}>{s.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" onClick={s.next} disabled={s.i >= count - 1}>Next ▶</button>
      <select className="input" value={s.speed} onChange={(e) => s.setSpeed(+e.target.value)} title="speed">
        {[0.5, 1, 1.5, 2, 3].map((v) => <option key={v} value={v}>{v}x</option>)}
      </select>
      <div className="step-dots">
        {Array.from({ length: count }).map((_, k) => (
          <div key={k} className={'step-dot' + (k <= s.i ? ' on' : '')} onClick={() => s.setI(k)} />
        ))}
      </div>
      <span className="spacer" />
      {extra}
      <span className="pill">Step {s.i + 1} / {count}</span>
    </div>
  )
}

export function Viz({ title, desc, children }) {
  return (
    <div className="viz fade-in">
      <div className="viz-head">
        <h2>{title}</h2>
        {desc && <p>{desc}</p>}
      </div>
      {children}
    </div>
  )
}

export function Narration({ children }) {
  return <div className="narration" key={String(children).slice(0, 40)}>{children}</div>
}

/* small helper to render "**bold**" inside narration strings */
export function rich(text) {
  if (typeof text !== 'string') return text
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, k) =>
    p.startsWith('**') ? <b key={k}>{p.slice(2, -2)}</b> : p.startsWith('`') ? <code key={k} style={{ color: '#9fe8ff' }}>{p.slice(1, -1)}</code> : p
  )
}

export function useInterval(fn, ms, on = true) {
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    if (!on) return
    const t = setInterval(() => ref.current(), ms)
    return () => clearInterval(t)
  }, [ms, on])
}

export const PALETTE = ['#7c5cff', '#00d4ff', '#ff6bd6', '#2ee59d', '#ffb547', '#ff5c7a', '#7ce7ff', '#b9a8ff', '#a3ff6b', '#ff9d5c']

export function Arrow({ x1, y1, x2, y2, color = '#7c8bd8', dashed, animate, width = 2, id }) {
  const mid = id || 'a' + color.replace('#', '')
  return (
    <g>
      <defs>
        <marker id={mid} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill={color} />
        </marker>
      </defs>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={width} markerEnd={`url(#${mid})`}
        strokeDasharray={dashed || animate ? '6 5' : undefined}>
        {animate && <animate attributeName="stroke-dashoffset" from="22" to="0" dur="0.8s" repeatCount="indefinite" />}
      </line>
    </g>
  )
}

export function Box({ x, y, w, h, label, sub, color = '#7c5cff', active, dim, r = 12, fs = 14, onClick }) {
  return (
    <g onClick={onClick} style={{ cursor: onClick ? 'pointer' : 'default', transition: 'opacity .3s' }} opacity={dim ? 0.35 : 1}>
      <rect x={x} y={y} width={w} height={h} rx={r} fill={active ? color + '44' : '#121833'} stroke={active ? color : '#2b3566'} strokeWidth={active ? 2.5 : 1.3}
        style={{ filter: active ? `drop-shadow(0 0 10px ${color})` : 'none', transition: 'all .35s' }} />
      <text x={x + w / 2} y={y + h / 2 + (sub ? -4 : 5)} textAnchor="middle" fill="#e8ecff" fontSize={fs} fontWeight="700">{label}</text>
      {sub && <text x={x + w / 2} y={y + h / 2 + 14} textAnchor="middle" fill="#8f98c2" fontSize={11}>{sub}</text>}
    </g>
  )
}

/* ---------- Generic sequence diagram ---------- */
export function SequenceViz({ title, desc, actors, messages, ms = 2000 }) {
  const s = useStepper(messages.length, { ms })
  const W = 900, gap = W / actors.length, top = 60, rowH = 46
  const H = top + messages.length * rowH + 30
  const ax = (name) => gap * actors.indexOf(name) + gap / 2
  const cur = messages[s.i]
  return (
    <Viz title={title} desc={desc}>
      <div className="stage">
        <svg viewBox={`0 0 ${W} ${H}`}>
          {actors.map((a, k) => (
            <g key={a}>
              <rect x={ax(a) - 70} y={8} width={140} height={36} rx={10} fill="#141b3a" stroke={PALETTE[k % PALETTE.length]} />
              <text x={ax(a)} y={31} textAnchor="middle" fill="#e8ecff" fontWeight="700" fontSize={13}>{a}</text>
              <line x1={ax(a)} y1={44} x2={ax(a)} y2={H - 10} stroke="#2b3566" strokeDasharray="4 5" />
            </g>
          ))}
          {messages.map((m, k) => {
            if (k > s.i) return null
            const y = top + k * rowH + 20
            const x1 = ax(m.from), x2 = ax(m.to)
            const active = k === s.i
            const color = m.color || (m.reply ? '#2ee59d' : '#7c5cff')
            if (m.from === m.to) {
              return (
                <g key={k} opacity={active ? 1 : 0.55}>
                  <path d={`M${x1} ${y - 10} h40 v20 h-36`} fill="none" stroke={color} strokeWidth={2} />
                  <text x={x1 + 48} y={y + 4} fill={active ? '#fff' : '#aab'} fontSize={12.5} fontWeight={active ? 700 : 500}>{m.label}</text>
                </g>
              )
            }
            return (
              <g key={k} opacity={active ? 1 : 0.55}>
                <Arrow x1={x1} y1={y} x2={x2 + (x2 > x1 ? -4 : 4)} y2={y} color={color} dashed={m.reply} animate={active} width={active ? 2.6 : 1.6} />
                <text x={(x1 + x2) / 2} y={y - 7} textAnchor="middle" fill={active ? '#fff' : '#aab'} fontSize={12.5} fontWeight={active ? 700 : 500}>{m.label}</text>
                {active && <circle r={6} fill={color}><animateMotion dur="1s" repeatCount="indefinite" path={`M${x1} ${y} L${x2} ${y}`} /></circle>}
              </g>
            )
          })}
        </svg>
      </div>
      <Narration>{rich(cur?.note || cur?.label)}</Narration>
      <StepControls s={s} count={messages.length} />
    </Viz>
  )
}

/* ---------- Generic pipeline / flow ---------- */
export function PipelineViz({ title, desc, stages, steps, perRow = 4, ms = 2000, code }) {
  const s = useStepper(steps.length, { ms })
  const W = 900, bw = 180, bh = 64
  const rows = Math.ceil(stages.length / perRow)
  const gapX = (W - perRow * bw) / (perRow + 1)
  const pos = (k) => {
    const r = Math.floor(k / perRow), c0 = k % perRow
    const c = r % 2 === 0 ? c0 : perRow - 1 - c0 // snake layout
    return { x: gapX + c * (bw + gapX), y: 20 + r * (bh + 60) }
  }
  const H = 20 + rows * (bh + 60)
  const st = steps[s.i]
  const at = Array.isArray(st.at) ? st.at : [st.at]
  return (
    <Viz title={title} desc={desc}>
      <div className={code ? 'two-col' : ''}>
        <div className="stage">
          <svg viewBox={`0 0 ${W} ${H}`}>
            {stages.slice(0, -1).map((_, k) => {
              const a = pos(k), b = pos(k + 1)
              const sameRow = a.y === b.y
              const x1 = sameRow ? (b.x > a.x ? a.x + bw : a.x) : a.x + bw / 2
              const x2 = sameRow ? (b.x > a.x ? b.x : b.x + bw) : b.x + bw / 2
              const y1 = sameRow ? a.y + bh / 2 : a.y + bh, y2 = sameRow ? b.y + bh / 2 : b.y
              const passed = at.some((v) => v > k)
              return <Arrow key={k} x1={x1} y1={y1} x2={x2} y2={y2} color={passed ? '#00d4ff' : '#39427a'} animate={at.includes(k + 1)} />
            })}
            {stages.map((stg, k) => {
              const p = pos(k)
              const active = at.includes(k)
              return <Box key={k} x={p.x} y={p.y} w={bw} h={bh} label={(stg.icon ? stg.icon + ' ' : '') + stg.name} sub={stg.sub}
                color={st.bad && active ? '#ff5c7a' : stg.color || '#7c5cff'} active={active} fs={13} />
            })}
          </svg>
        </div>
        {code && <div className="code">{(typeof code === 'function' ? code(s.i) : code)}</div>}
      </div>
      <Narration>{rich(st.note)}</Narration>
      <StepControls s={s} count={steps.length} />
    </Viz>
  )
}

/* ---------- Generic interactive state machine ---------- */
export function StateMachineViz({ title, desc, states, transitions, actions, initial, width = 900, height = 380, children }) {
  const [cur, setCur] = useState(initial)
  const [last, setLast] = useState(null)
  const [log, setLog] = useState([`Start in state ${states[initial].label}`])
  const run = (a) => {
    const from = cur
    setCur(a.to)
    setLast({ from, to: a.to, note: a.note })
    setLog((l) => [`${a.label}: ${states[from].label} → ${states[a.to].label}`, ...l].slice(0, 30))
  }
  return (
    <Viz title={title} desc={desc}>
      <div className="stage">
        <svg viewBox={`0 0 ${width} ${height}`}>
          {transitions.map((t, k) => {
            const a = states[t.from], b = states[t.to]
            const isLast = last && last.from === t.from && last.to === t.to
            const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1
            const off = t.off ?? 0
            const nx = -dy / len * off, ny = dx / len * off
            const sx = a.x + dx / len * 62 + nx, sy = a.y + dy / len * 34 + ny
            const ex = b.x - dx / len * 62 + nx, ey = b.y - dy / len * 34 + ny
            return (
              <g key={k}>
                <Arrow x1={sx} y1={sy} x2={ex} y2={ey} color={isLast ? '#00d4ff' : '#3a447c'} animate={isLast} width={isLast ? 3 : 1.6} id={'sm' + k + (isLast ? 'x' : '')} />
                <text x={(sx + ex) / 2 + nx * 0.3} y={(sy + ey) / 2 - 6 + ny * 0.3} textAnchor="middle" fill={isLast ? '#fff' : '#8f98c2'} fontSize={11.5} fontWeight="600">{t.label}</text>
              </g>
            )
          })}
          {Object.entries(states).map(([id, st]) => (
            <g key={id}>
              <ellipse cx={st.x} cy={st.y} rx={66} ry={34} fill={cur === id ? (st.color || '#7c5cff') + '55' : '#121833'}
                stroke={cur === id ? st.color || '#7c5cff' : '#2b3566'} strokeWidth={cur === id ? 3 : 1.4}
                style={{ filter: cur === id ? `drop-shadow(0 0 14px ${st.color || '#7c5cff'})` : 'none', transition: 'all .35s' }} />
              <text x={st.x} y={st.y + 5} textAnchor="middle" fill="#fff" fontWeight="800" fontSize={14}>{st.label}</text>
            </g>
          ))}
        </svg>
      </div>
      <div className="controls">
        {actions.map((a, k) => {
          const ok = a.from === '*' || a.from.includes(cur)
          return <button key={k} className="btn small" disabled={!ok} onClick={() => run(a)}>{a.label}</button>
        })}
        <span className="spacer" />
        <button className="btn small ghost" onClick={() => { setCur(initial); setLast(null); setLog(['Reset']) }}>⟲ Reset</button>
      </div>
      <Narration>{rich(last ? last.note : states[cur].note || 'Click an action button to move between states.')}</Narration>
      {children}
      <div className="log" style={{ marginTop: 10 }}>{log.map((l, k) => <div key={k}>{l}</div>)}</div>
    </Viz>
  )
}

/* tiny hook for random id */
export function useCounter() {
  const r = useRef(0)
  return useCallback(() => ++r.current, [])
}
