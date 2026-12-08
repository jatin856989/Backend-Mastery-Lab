import { useState, useMemo, useRef } from 'react'
import { Viz, Narration, StepControls, useStepper, rich, Arrow, StateMachineViz, useInterval } from '../components/engine.jsx'

/* ============ Race condition ============ */
function genSchedule(mode, seed) {
  let r = seed
  const rand = () => { r = (r * 9301 + 49297) % 233280; return r / 233280 }
  const T = { T1: { left: 3, pc: 0, reg: null }, T2: { left: 3, pc: 0, reg: null } }
  let mem = 0, lock = null, lost = 0
  const steps = [{ mem, T: JSON.parse(JSON.stringify(T)), lock, who: null, msg: 'Shared variable `count = 0`. Each thread will run `count++` 3 times → expected final value **6**.' }]
  const ops = mode === 'atomic' ? ['READ', 'CAS'] : ['READ', 'ADD', 'WRITE']
  let guard = 0
  while ((T.T1.left || T.T2.left) && guard++ < 200) {
    let cands = ['T1', 'T2'].filter((t) => T[t].left)
    if (mode === 'sync') cands = cands.filter((t) => !lock || lock === t)
    const who = cands.length === 1 ? cands[0] : rand() < 0.5 ? cands[0] : cands[1]
    const th = T[who]
    const op = ops[th.pc]
    let msg = ''
    if (mode === 'sync' && th.pc === 0) { lock = who; msg = `${who} **acquires the monitor lock** (enters synchronized). The other thread is BLOCKED. ` }
    if (op === 'READ') { th.reg = mem; msg += `${who} READ count → its CPU register = ${mem}` }
    if (op === 'ADD') { th.reg += 1; msg += `${who} ADD in its register → ${th.reg} (memory still ${mem})` }
    if (op === 'WRITE') {
      if (th.reg <= mem) { lost++; msg += `${who} WRITE ${th.reg} → but memory was already ${mem}! **Lost update** — the other thread’s increment is overwritten.` }
      else msg += `${who} WRITE ${th.reg} to memory`
      mem = th.reg
    }
    if (op === 'CAS') {
      if (mem === th.reg) { mem = th.reg + 1; msg += `${who} CAS(expected ${th.reg}, new ${th.reg + 1}) → **success**, count = ${mem}` }
      else { msg += `${who} CAS(expected ${th.reg}) but memory is ${mem} → **CAS fails, retry** (no lock, just loop)`; th.pc = 0; steps.push({ mem, T: JSON.parse(JSON.stringify(T)), lock, who, msg, lost }); continue }
    }
    th.pc++
    if (th.pc === ops.length) {
      th.pc = 0; th.left--
      if (mode === 'sync') { lock = null; msg += ` → ${who} **releases the lock** (changes flushed to main memory).` }
    }
    steps.push({ mem, T: JSON.parse(JSON.stringify(T)), lock, who, msg, lost })
  }
  const last = steps[steps.length - 1]
  last.msg += mem === 6 ? ` ✅ Final count = **6**. Correct.` : ` ❌ Final count = **${mem}**, expected 6. ${lost} update(s) lost.`
  return steps
}
export function RaceCondition() {
  const [mode, setMode] = useState('unsafe')
  const [seed, setSeed] = useState(7)
  const steps = useMemo(() => genSchedule(mode, seed), [mode, seed])
  const s = useStepper(steps.length, { ms: 1300 })
  const st = steps[Math.min(s.i, steps.length - 1)]
  const [bulk, setBulk] = useState(null)
  const runBulk = () => { const res = {}; for (let k = 0; k < 2000; k++) { const g = genSchedule(mode, k * 13 + 1); const v = g[g.length - 1].mem; res[v] = (res[v] || 0) + 1 } setBulk(res) }
  const TH = ({ id }) => {
    const t = st.T[id]
    const blocked = mode === 'sync' && st.lock && st.lock !== id && t.left
    return (
      <div className="stage" style={{ borderColor: st.who === id ? '#00d4ff' : undefined }}>
        <b>🧵 Thread {id}</b> {blocked && <span className="pill" style={{ background: '#ff5c7a33', color: '#ff5c7a' }}>BLOCKED</span>} {st.lock === id && <span className="pill" style={{ background: '#2ee59d33', color: '#2ee59d' }}>🔒 holds lock</span>}
        <div className="kv"><div>register <b>{t.reg ?? '–'}</b></div><div>increments left <b>{t.left}</b></div></div>
      </div>
    )
  }
  return (
    <Viz title="Race condition: why count++ is not thread-safe" desc="count++ is really 3 CPU steps: READ → ADD → WRITE. When two threads interleave them, updates get lost. Compare with synchronized (a lock) and AtomicInteger (lock-free CAS).">
      <div className="controls" style={{ marginTop: 0 }}>
        {[['unsafe', 'int count (unsafe)'], ['sync', 'synchronized'], ['atomic', 'AtomicInteger (CAS)']].map(([k, l]) => <button key={k} className={'btn small' + (mode === k ? ' on' : '')} onClick={() => { setMode(k); s.reset(); setBulk(null) }}>{l}</button>)}
        <button className="btn small" onClick={() => { setSeed(Math.floor(Math.random() * 100000)); s.reset() }}>🎲 New random schedule</button>
        <button className="btn small" onClick={runBulk}>⚡ Run 2,000 times</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12, marginTop: 12 }}>
        <TH id="T1" />
        <div className="stage" style={{ textAlign: 'center' }}><b>Shared memory (heap)</b><div style={{ fontSize: 54, fontWeight: 900, color: '#00d4ff' }}>{st.mem}</div><span className="pill">count</span></div>
        <TH id="T2" />
      </div>
      {bulk && <div className="kv">{Object.entries(bulk).sort().map(([v, c]) => <div key={v}>final = {v}: <b className={+v === 6 ? 'ok' : 'bad'}>{c}</b> runs</div>)}</div>}
      <Narration>{rich(st.msg)}</Narration>
      <StepControls s={s} count={steps.length} />
    </Viz>
  )
}

/* ============ ThreadPoolExecutor ============ */
let tid = 0
export function ThreadPool() {
  const [cfg, setCfg] = useState({ core: 2, max: 4, queue: 3, policy: 'AbortPolicy' })
  const [st, setSt] = useState({ workers: [], queue: [], done: 0, rejected: 0, callerRuns: 0, log: ['Pool created: no threads yet (threads are created lazily).'] })
  const submit = (n = 1) => setSt((s0) => {
    let s = { ...s0, workers: s0.workers.map((w) => ({ ...w })), queue: [...s0.queue], log: [...s0.log] }
    for (let k = 0; k < n; k++) {
      const task = { id: ++tid, dur: 6 + Math.floor(Math.random() * 6), prog: 0 }
      const busy = s.workers.filter((w) => w.task).length
      const idle = s.workers.find((w) => !w.task)
      if (s.workers.length < cfg.core) { s.workers.push({ id: 'pool-1-thread-' + (s.workers.length + 1), task, idle: 0, core: true }); s.log.unshift(`Task #${task.id}: threads (${s.workers.length - 1}) < corePoolSize (${cfg.core}) → **new core thread created** even if others are idle.`) }
      else if (idle && s.queue.length === 0) { idle.task = task; s.log.unshift(`Task #${task.id}: an idle thread picks it up.`) }
      else if (s.queue.length < cfg.queue) { s.queue.push(task); s.log.unshift(`Task #${task.id}: core threads busy (${busy}) → **put in the queue** (${s.queue.length}/${cfg.queue}). Extra threads are NOT created while the queue has space!`) }
      else if (s.workers.length < cfg.max) { s.workers.push({ id: 'pool-1-thread-' + (s.workers.length + 1), task, idle: 0, core: false }); s.log.unshift(`Task #${task.id}: queue FULL → threads < maximumPoolSize (${cfg.max}) → **extra (non-core) thread created**.`) }
      else if (cfg.policy === 'CallerRunsPolicy') { s.callerRuns++; s.done++; s.log.unshift(`Task #${task.id}: queue full & max threads reached → **CallerRunsPolicy**: the submitting thread runs it itself (slows the producer = natural back-pressure).`) }
      else { s.rejected++; s.log.unshift(`Task #${task.id}: queue full & max threads reached → **${cfg.policy}**: ${cfg.policy === 'AbortPolicy' ? 'RejectedExecutionException thrown!' : cfg.policy === 'DiscardPolicy' ? 'task silently dropped.' : 'oldest queued task dropped, new one queued.'}`); if (cfg.policy === 'DiscardOldestPolicy' && s.queue.length) { s.queue.shift(); s.queue.push(task) } }
    }
    s.workers = s.workers.map((w) => ({ ...w }))
    return { ...s, log: s.log.slice(0, 40) }
  })
  useInterval(() => setSt((s) => {
    const queue = [...s.queue]; let done = s.done; const log = [...s.log]
    let workers = s.workers.map((w) => {
      if (w.task) {
        const p = w.task.prog + 1
        if (p >= w.task.dur) { done++; const next = queue.shift(); return { ...w, task: next || null, idle: 0 } }
        return { ...w, task: { ...w.task, prog: p } }
      }
      return { ...w, idle: w.idle + 1 }
    })
    const before = workers.length
    workers = workers.filter((w) => w.task || w.core || w.idle < 8)
    if (workers.length < before) log.unshift('An extra thread was idle longer than **keepAliveTime** → terminated. Pool shrinks back toward corePoolSize.')
    return { ...s, workers, queue, done, log: log.slice(0, 40) }
  }), 500)
  const last = st.log[0]
  return (
    <Viz title="ThreadPoolExecutor — how tasks really flow" desc="1) threads < core → new thread. 2) else → queue. 3) queue full & threads < max → extra thread. 4) else → rejection policy. Submit tasks quickly and watch.">
      <div className="controls" style={{ marginTop: 0 }}>
        {['core', 'max', 'queue'].map((k) => <label key={k} style={{ fontSize: 13, color: '#8f98c2' }}>{k === 'core' ? 'corePoolSize' : k === 'max' ? 'maxPoolSize' : 'queue capacity'} <input className="input" type="number" min={1} max={k === 'queue' ? 8 : 6} value={cfg[k]} style={{ width: 60 }} onChange={(e) => setCfg((c) => ({ ...c, [k]: Math.max(1, +e.target.value), ...(k === 'core' && +e.target.value > c.max ? { max: +e.target.value } : {}) }))} /></label>)}
        <select className="input" value={cfg.policy} onChange={(e) => setCfg((c) => ({ ...c, policy: e.target.value }))}>{['AbortPolicy', 'CallerRunsPolicy', 'DiscardPolicy', 'DiscardOldestPolicy'].map((p) => <option key={p}>{p}</option>)}</select>
      </div>
      <div className="controls">
        <button className="btn small primary" onClick={() => submit(1)}>execute(task)</button>
        <button className="btn small" onClick={() => submit(5)}>Burst of 5 tasks</button>
        <button className="btn small" onClick={() => submit(10)}>Traffic spike: 10</button>
        <span className="spacer" />
        <button className="btn small ghost" onClick={() => setSt({ workers: [], queue: [], done: 0, rejected: 0, callerRuns: 0, log: ['Reset.'] })}>⟲ Reset</button>
      </div>
      <div className="two-col" style={{ marginTop: 12 }}>
        <div className="stage">
          <b>Worker threads</b> <span className="pill">{st.workers.length} / max {cfg.max}</span>
          <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
            {st.workers.map((w) => (
              <div key={w.id} className="fade-in" style={{ padding: 10, borderRadius: 10, background: '#0b1026', border: '1px solid ' + (w.core ? '#7c5cff' : '#ffb547') }}>
                <div style={{ fontSize: 12, display: 'flex', justifyContent: 'space-between' }}><span className="mono">{w.id}</span><span className="pill">{w.core ? 'core' : 'extra'}</span></div>
                {w.task ? <><div style={{ fontSize: 12, marginTop: 4 }}>running task #{w.task.id}</div><div className="progress"><div style={{ width: (w.task.prog / w.task.dur) * 100 + '%' }} /></div></> : <div style={{ fontSize: 12, color: '#8f98c2', marginTop: 4 }}>idle {w.core ? '(core threads stay alive)' : `(${w.idle}/8 before keepAlive timeout)`}</div>}
              </div>
            ))}
            {!st.workers.length && <div style={{ color: '#8f98c2', fontSize: 13 }}>No threads yet.</div>}
          </div>
        </div>
        <div className="stage">
          <b>BlockingQueue</b> <span className="pill">{st.queue.length} / {cfg.queue}</span>
          <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
            {Array.from({ length: cfg.queue }).map((_, k) => <div key={k} style={{ width: 64, height: 50, borderRadius: 10, border: '1px dashed #2b3566', display: 'grid', placeItems: 'center', background: st.queue[k] ? '#00d4ff33' : 'transparent', fontWeight: 800 }}>{st.queue[k] ? '#' + st.queue[k].id : ''}</div>)}
          </div>
          <div className="kv"><div>completed <b>{st.done}</b></div><div>rejected <b className="bad">{st.rejected}</b></div><div>caller-runs <b>{st.callerRuns}</b></div></div>
        </div>
      </div>
      <Narration>{rich(last)}</Narration>
      <div className="log" style={{ marginTop: 10 }}>{st.log.slice(1, 12).map((l, k) => <div key={k}>{l.replace(/\*\*/g, '')}</div>)}</div>
    </Viz>
  )
}

/* ============ Deadlock ============ */
const DL = {
  bad: [
    { t1: { holds: [], wants: null }, t2: { holds: [], wants: null }, msg: 'T1 transfers A→B and locks accounts in order (A, B). T2 transfers B→A and locks (B, A).' },
    { t1: { holds: ['A'], wants: null }, t2: { holds: [], wants: null }, msg: 'T1: `synchronized(A)` ✔ — acquires lock A.' },
    { t1: { holds: ['A'], wants: null }, t2: { holds: ['B'], wants: null }, msg: 'T2: `synchronized(B)` ✔ — acquires lock B (context switch happened).' },
    { t1: { holds: ['A'], wants: 'B' }, t2: { holds: ['B'], wants: null }, msg: 'T1 now needs B… but T2 holds it → **T1 BLOCKED** waiting for B.' },
    { t1: { holds: ['A'], wants: 'B' }, t2: { holds: ['B'], wants: 'A' }, msg: 'T2 needs A… but T1 holds it → **T2 BLOCKED**. Circular wait: T1→B→T2→A→T1. 💀 **DEADLOCK** — both wait forever. Thread dump will say "Found one Java-level deadlock".', dead: 1 },
  ],
  ordered: [
    { t1: { holds: [], wants: null }, t2: { holds: [], wants: null }, msg: 'Fix: **global lock ordering** — always lock the account with the smaller id first, no matter the transfer direction.' },
    { t1: { holds: ['A'], wants: null }, t2: { holds: [], wants: 'A' }, msg: 'T1 locks A. T2 also wants A first → T2 waits (but holds nothing!).' },
    { t1: { holds: ['A', 'B'], wants: null }, t2: { holds: [], wants: 'A' }, msg: 'T1 locks B too, does the transfer.' },
    { t1: { holds: [], wants: null }, t2: { holds: ['A'], wants: null }, msg: 'T1 releases both. T2 gets A.' },
    { t1: { holds: [], wants: null }, t2: { holds: ['A', 'B'], wants: null }, msg: 'T2 gets B, finishes. ✅ No circular wait is possible → **no deadlock**.' },
  ],
  trylock: [
    { t1: { holds: ['A'], wants: null }, t2: { holds: ['B'], wants: null }, msg: 'Alternative fix: `ReentrantLock.tryLock(timeout)`. Same bad order: T1 holds A, T2 holds B.' },
    { t1: { holds: ['A'], wants: 'B' }, t2: { holds: ['B'], wants: 'A' }, msg: 'Both try the other lock **with a 100 ms timeout**…' },
    { t1: { holds: [], wants: null }, t2: { holds: ['B'], wants: 'A' }, msg: 'T1’s tryLock times out → it **releases A** and backs off (random sleep) before retrying.' },
    { t1: { holds: [], wants: null }, t2: { holds: ['B', 'A'], wants: null }, msg: 'T2 now gets A and completes. T1 retries later. ✅ Deadlock avoided (watch out for livelock if both keep backing off in sync — add random jitter).' },
  ],
}
export function Deadlock() {
  const [mode, setMode] = useState('bad')
  const steps = DL[mode]
  const s = useStepper(steps.length, { ms: 2200 })
  const st = steps[Math.min(s.i, steps.length - 1)]
  const L = { A: { x: 450, y: 70 }, B: { x: 450, y: 250 } }
  const T = { t1: { x: 150, y: 160 }, t2: { x: 750, y: 160 } }
  return (
    <Viz title="Deadlock: circular wait between two locks" desc="Two bank transfers lock two accounts in opposite order. Then fix it with lock ordering or tryLock with timeout.">
      <div className="controls" style={{ marginTop: 0 }}>{[['bad', '❌ Opposite lock order'], ['ordered', '✅ Global lock order'], ['trylock', '✅ tryLock + timeout']].map(([k, l]) => <button key={k} className={'btn small' + (mode === k ? ' on' : '')} onClick={() => { setMode(k); s.reset() }}>{l}</button>)}</div>
      <div className="stage" style={{ marginTop: 10, borderColor: st.dead ? '#ff5c7a' : undefined }}>
        <svg viewBox="0 0 900 330">
          {['t1', 't2'].map((t) => (
            <g key={t}>
              {st[t].holds.map((l) => <Arrow key={l} x1={T[t].x + (t === 't1' ? 80 : -80)} y1={T[t].y} x2={L[l].x + (t === 't1' ? -58 : 58)} y2={L[l].y} color="#2ee59d" width={3} id={'h' + t + l} />)}
              {st[t].wants && <Arrow x1={T[t].x + (t === 't1' ? 80 : -80)} y1={T[t].y + 10} x2={L[st[t].wants].x + (t === 't1' ? -58 : 58)} y2={L[st[t].wants].y + 10} color="#ff5c7a" animate width={3} id={'w' + t} />}
              <rect x={T[t].x - 80} y={T[t].y - 40} width={160} height={80} rx={14} fill={st[t].wants && st.dead ? '#ff5c7a33' : '#121833'} stroke={st[t].wants ? '#ff5c7a' : '#7c5cff'} strokeWidth={2} />
              <text x={T[t].x} y={T[t].y - 6} textAnchor="middle" fill="#fff" fontWeight="800">🧵 {t.toUpperCase()}</text>
              <text x={T[t].x} y={T[t].y + 18} textAnchor="middle" fill="#8f98c2" fontSize={12}>{st[t].wants ? `BLOCKED on ${st[t].wants}` : st[t].holds.length ? 'RUNNABLE' : 'ready'}</text>
            </g>
          ))}
          {Object.entries(L).map(([k, p]) => (
            <g key={k}><circle cx={p.x} cy={p.y} r={46} fill="#0b1026" stroke="#ffb547" strokeWidth={2.5} /><text x={p.x} y={p.y + 6} textAnchor="middle" fill="#ffb547" fontWeight="900" fontSize={18}>🔒 {k}</text></g>
          ))}
        </svg>
        <div className="legend"><span style={{ '--c': '#2ee59d' }}>holds lock</span><span style={{ '--c': '#ff5c7a' }}>waiting for lock</span></div>
      </div>
      <Narration>{rich(st.msg)}</Narration>
      <StepControls s={s} count={steps.length} />
    </Viz>
  )
}

/* ============ Virtual threads ============ */
function mkTasks(n) { return Array.from({ length: n }, (_, k) => ({ id: k + 1, phase: 0, left: 2, plan: [2, 6, 2] })) } // cpu, io(blocked), cpu
export function VirtualThreads() {
  const [mode, setMode] = useState('virtual')
  const [tick, setTick] = useState(0)
  const [run, setRun] = useState(true)
  const state = useRef(null)
  const N = 12, CARRIERS = 3
  if (!state.current || state.current.mode !== mode) state.current = { mode, tasks: mkTasks(N), carriers: Array(CARRIERS).fill(null), done: 0, history: [] }
  useInterval(() => {
    const S = state.current
    if (S.done >= N) return
    // progress tasks
    S.tasks.forEach((t) => {
      if (t.phase >= 3) return
      const onCarrier = S.carriers.includes(t.id)
      if (t.phase === 1) { t.left--; if (t.left <= 0) { t.phase = 2; t.left = t.plan[2] } } // IO progresses regardless
      else if (onCarrier) { t.left--; if (t.left <= 0) { t.phase++; t.left = t.plan[t.phase] ?? 0; if (t.phase >= 3) S.done++ } }
    })
    // carriers
    S.carriers = S.carriers.map((id) => {
      if (id == null) return null
      const t = S.tasks[id - 1]
      if (t.phase >= 3) return null
      if (t.phase === 1 && mode === 'virtual') return null // unmount on blocking IO
      return id
    })
    S.carriers = S.carriers.map((id) => {
      if (id != null) return id
      const next = S.tasks.find((t) => t.phase !== 1 && t.phase < 3 && !S.carriers.includes(t.id) && (mode === 'virtual' || !t.started))
      if (next) { next.started = true; return next.id }
      return null
    })
    S.history.push(S.done)
    setTick((x) => x + 1)
  }, 450, run)
  const S = state.current
  const busyCpu = S.carriers.filter((id) => id && S.tasks[id - 1].phase !== 1).length
  return (
    <Viz title="Virtual threads (Java 21) vs platform threads" desc={`${N} requests, each: compute → wait for DB (blocking I/O) → compute. Only ${CARRIERS} OS threads available. Platform threads sit idle while blocked; virtual threads unmount and free the OS thread.`}>
      <div className="controls" style={{ marginTop: 0 }}>
        <button className={'btn small' + (mode === 'platform' ? ' on' : '')} onClick={() => setMode('platform')}>Platform threads (1:1 OS)</button>
        <button className={'btn small' + (mode === 'virtual' ? ' on' : '')} onClick={() => setMode('virtual')}>Virtual threads (M:N)</button>
        <button className="btn small" onClick={() => setRun((r) => !r)}>{run ? '❚❚ Pause' : '▶ Run'}</button>
        <button className="btn small ghost" onClick={() => { state.current = null; setTick(0) }}>⟲ Restart</button>
      </div>
      <div className="stage" style={{ marginTop: 10 }}>
        <b>OS (carrier) threads</b>
        <div style={{ display: 'flex', gap: 10, margin: '8px 0 16px' }}>
          {S.carriers.map((id, k) => {
            const t = id && S.tasks[id - 1]
            const blocked = t && t.phase === 1
            return <div key={k} style={{ flex: 1, padding: 12, borderRadius: 12, border: '2px solid ' + (blocked ? '#ff5c7a' : t ? '#2ee59d' : '#2b3566'), background: blocked ? '#ff5c7a22' : t ? '#2ee59d1c' : '#0b1026', textAlign: 'center' }}>
              <div className="mono" style={{ fontSize: 12, color: '#8f98c2' }}>carrier-{k + 1}</div>
              <b>{t ? (mode === 'virtual' ? 'VT' : 'T') + '#' + id : 'free'}</b>
              <div style={{ fontSize: 12 }}>{blocked ? '😴 blocked on DB — wasting the OS thread' : t ? '⚙️ computing' : ''}</div>
            </div>
          })}
        </div>
        <b>{mode === 'virtual' ? 'Virtual threads (heap objects, cheap)' : 'Tasks'}</b>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6, marginTop: 8 }}>
          {S.tasks.map((t) => {
            const mounted = S.carriers.includes(t.id)
            const lab = t.phase >= 3 ? '✅ done' : t.phase === 1 ? (mounted ? '⏳ I/O (pinned)' : '⏳ I/O parked') : mounted ? '⚙️ running' : 'waiting'
            const c = t.phase >= 3 ? '#2ee59d' : t.phase === 1 ? '#ffb547' : mounted ? '#00d4ff' : '#2b3566'
            return <div key={t.id} style={{ padding: 8, borderRadius: 8, border: '1px solid ' + c, fontSize: 11.5, textAlign: 'center', background: c + '18' }}><b>#{t.id}</b><div>{lab}</div></div>
          })}
        </div>
        <div className="kv"><div>time ticks <b>{S.history.length}</b></div><div>completed <b>{S.done}/{N}</b></div><div>carriers doing CPU work <b>{busyCpu}/{CARRIERS}</b></div></div>
      </div>
      <Narration>{rich(mode === 'virtual' ? 'When a **virtual thread** blocks on I/O, the JVM **unmounts** it (its stack is saved on the heap) and the carrier immediately runs another virtual thread. Same simple blocking code, but the OS threads stay busy → **much higher throughput** for I/O-heavy services. Enable in Spring Boot 3.2+: `spring.threads.virtual.enabled=true`.' : 'With **platform threads**, each request owns an OS thread for its whole life. While it waits for the DB the OS thread does nothing (red). To serve more concurrent requests you need more OS threads (~1 MB stack each) → limited scalability.')}</Narration>
    </Viz>
  )
}

/* ============ Thread lifecycle ============ */
export function ThreadStates() {
  return <StateMachineViz title="Thread lifecycle (Thread.State)" desc="Click the actions to move a thread through its states. Disabled buttons are illegal transitions."
    initial="NEW" height={400}
    states={{
      NEW: { x: 100, y: 200, label: 'NEW', color: '#8f98c2', note: 'Thread object created with `new Thread(r)` but not started.' },
      RUNNABLE: { x: 380, y: 200, label: 'RUNNABLE', color: '#2ee59d' },
      BLOCKED: { x: 380, y: 50, label: 'BLOCKED', color: '#ff5c7a' },
      WAITING: { x: 660, y: 90, label: 'WAITING', color: '#ffb547' },
      TIMED: { x: 660, y: 310, label: 'TIMED_WAITING', color: '#7ce7ff' },
      TERMINATED: { x: 380, y: 350, label: 'TERMINATED', color: '#7c5cff' },
    }}
    transitions={[{ from: 'NEW', to: 'RUNNABLE', label: 'start()' }, { from: 'RUNNABLE', to: 'BLOCKED', label: 'wait for monitor', off: -14 }, { from: 'BLOCKED', to: 'RUNNABLE', label: 'lock acquired', off: -14 }, { from: 'RUNNABLE', to: 'WAITING', label: 'wait()/join()', off: -12 }, { from: 'WAITING', to: 'RUNNABLE', label: 'notify()', off: -12 }, { from: 'RUNNABLE', to: 'TIMED', label: 'sleep(ms)', off: 12 }, { from: 'TIMED', to: 'RUNNABLE', label: 'timeout', off: 12 }, { from: 'RUNNABLE', to: 'TERMINATED', label: 'run() ends' }]}
    actions={[
      { label: 'start()', from: ['NEW'], to: 'RUNNABLE', note: '`start()` asks the JVM/OS to create a new native thread and call run(). State: **RUNNABLE** (ready or actually running on a CPU core — Java does not distinguish). ⚠️ Calling run() directly would NOT create a thread.' },
      { label: 'enter synchronized (lock taken)', from: ['RUNNABLE'], to: 'BLOCKED', note: 'Another thread holds the monitor → **BLOCKED**. It cannot be interrupted while waiting for a synchronized lock.' },
      { label: 'lock released', from: ['BLOCKED'], to: 'RUNNABLE', note: 'The monitor became free and this thread acquired it → RUNNABLE again.' },
      { label: 'wait() / join() / park()', from: ['RUNNABLE'], to: 'WAITING', note: '`wait()` **releases the lock** and waits indefinitely until notify()/notifyAll(). join() waits for another thread to finish.' },
      { label: 'notify()', from: ['WAITING'], to: 'RUNNABLE', note: 'notify() wakes it; it must re-acquire the monitor first (may briefly be BLOCKED). Always re-check the condition in a while loop (spurious wakeups).' },
      { label: 'sleep(1000)', from: ['RUNNABLE'], to: 'TIMED', note: '**TIMED_WAITING**: sleep(ms), wait(ms), join(ms). Note: sleep() does **not** release locks it holds.' },
      { label: 'time elapsed', from: ['TIMED'], to: 'RUNNABLE', note: 'Timeout elapsed → back to RUNNABLE.' },
      { label: 'run() completes', from: ['RUNNABLE'], to: 'TERMINATED', note: 'run() finished (or threw an uncaught exception) → **TERMINATED**. A thread cannot be restarted: start() again throws IllegalThreadStateException.' },
    ]} />
}
