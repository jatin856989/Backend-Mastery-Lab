import { useState, useMemo, useRef } from 'react'
import { Viz, Narration, StepControls, useStepper, rich, Arrow, Box, SequenceViz, PipelineViz, useInterval, PALETTE } from '../components/engine.jsx'

/* ============ Circuit breaker ============ */
export function CircuitBreaker() {
  const [fail, setFail] = useState(10)
  const [run, setRun] = useState(true)
  const [cb, setCb] = useState({ state: 'CLOSED', window: [], openFor: 0, trial: [], calls: [], note: 'Downstream (Ceipal API) is healthy. Calls pass through and results are recorded in a sliding window of the last 10 calls.' })
  useInterval(() => setCb((c) => {
    const ok = Math.random() * 100 >= fail
    if (c.state === 'OPEN') {
      const openFor = c.openFor + 1
      const calls = [...c.calls, 'short'].slice(-40)
      if (openFor >= 8) return { ...c, state: 'HALF_OPEN', openFor: 0, trial: [], calls, note: 'Wait duration (8 ticks) elapsed → **HALF-OPEN**: allow 3 trial calls to test if the service recovered.' }
      return { ...c, openFor, calls, note: `**OPEN**: calls fail fast WITHOUT touching the downstream service → fallback (cached data / default). Protects threads & gives the service time to recover. (${8 - openFor} ticks left)` }
    }
    if (c.state === 'HALF_OPEN') {
      const trial = [...c.trial, ok]
      const calls = [...c.calls, ok ? 'ok' : 'fail'].slice(-40)
      if (!ok) return { ...c, state: 'OPEN', openFor: 0, trial: [], calls, note: 'A trial call **failed** → back to **OPEN** for another wait period.' }
      if (trial.length >= 3) return { ...c, state: 'CLOSED', window: [], trial: [], calls, note: '3 trial calls succeeded → **CLOSED**. Normal traffic resumes.' }
      return { ...c, trial, calls, note: `HALF-OPEN trial ${trial.length}/3 succeeded…` }
    }
    const window = [...c.window, ok].slice(-10)
    const calls = [...c.calls, ok ? 'ok' : 'fail'].slice(-40)
    const rate = window.filter((x) => !x).length / window.length
    if (window.length >= 5 && rate >= 0.5) return { ...c, state: 'OPEN', window, openFor: 0, calls, note: `Failure rate ${(rate * 100).toFixed(0)}% ≥ 50% threshold → breaker trips to **OPEN**.` }
    return { ...c, window, calls, note: `**CLOSED**: failure rate in window = ${(rate * 100).toFixed(0)}% (threshold 50%, min 5 calls).` }
  }), 450, run)
  const pos = { CLOSED: { x: 150, y: 120 }, OPEN: { x: 750, y: 120 }, HALF_OPEN: { x: 450, y: 260 } }
  const col = { CLOSED: '#2ee59d', OPEN: '#ff5c7a', HALF_OPEN: '#ffb547' }
  const rate = cb.window.length ? Math.round((cb.window.filter((x) => !x).length / cb.window.length) * 100) : 0
  return (
    <Viz title="Circuit breaker (Resilience4j) simulator" desc="Drag the downstream failure rate up and watch the breaker trip, wait, probe, and recover.">
      <div className="controls" style={{ marginTop: 0 }}>
        <label style={{ fontSize: 13 }}>Downstream failure rate: <b className={fail > 50 ? 'bad' : 'ok'}>{fail}%</b></label>
        <input type="range" min={0} max={100} value={fail} onChange={(e) => setFail(+e.target.value)} style={{ width: 240 }} />
        <button className="btn small" onClick={() => setFail(90)}>💥 Service goes down</button>
        <button className="btn small" onClick={() => setFail(5)}>💚 Service recovers</button>
        <button className="btn small" onClick={() => setRun((r) => !r)}>{run ? '❚❚' : '▶'}</button>
      </div>
      <div className="stage" style={{ marginTop: 10 }}>
        <svg viewBox="0 0 900 340">
          <Arrow x1={220} y1={105} x2={680} y2={105} color={cb.state === 'OPEN' ? '#ff5c7a' : '#39427a'} />
          <text x={450} y={95} textAnchor="middle" fill="#8f98c2" fontSize={12}>failure rate ≥ 50%</text>
          <Arrow x1={720} y1={170} x2={520} y2={240} color="#39427a" /><text x={660} y={220} fill="#8f98c2" fontSize={12}>wait duration over</text>
          <Arrow x1={390} y1={240} x2={190} y2={170} color="#39427a" /><text x={200} y={222} fill="#8f98c2" fontSize={12}>trial calls OK</text>
          <Arrow x1={500} y1={250} x2={700} y2={150} color="#39427a" id="hf" />
          {Object.entries(pos).map(([k, p]) => (
            <g key={k}><ellipse cx={p.x} cy={p.y} rx={95} ry={45} fill={cb.state === k ? col[k] + '44' : '#121833'} stroke={col[k]} strokeWidth={cb.state === k ? 3.5 : 1.2} style={{ filter: cb.state === k ? `drop-shadow(0 0 16px ${col[k]})` : 'none', transition: 'all .3s' }} />
              <text x={p.x} y={p.y + 6} textAnchor="middle" fill="#fff" fontWeight="900" fontSize={17}>{k.replace('_', '-')}</text></g>
          ))}
        </svg>
        <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>{cb.calls.map((c, k) => <div key={k} title={c} style={{ width: 16, height: 16, borderRadius: 4, background: c === 'ok' ? '#2ee59d' : c === 'fail' ? '#ff5c7a' : '#8f98c2' }} />)}</div>
        <div className="legend"><span style={{ '--c': '#2ee59d' }}>success</span><span style={{ '--c': '#ff5c7a' }}>failure (slow timeout / 5xx)</span><span style={{ '--c': '#8f98c2' }}>short-circuited → fallback</span></div>
        <div className="kv"><div>window failure rate <b>{rate}%</b></div><div>state <b>{cb.state}</b></div></div>
      </div>
      <Narration>{rich(cb.note)}</Narration>
      <div className="code" style={{ marginTop: 10, fontSize: 12 }}>{`resilience4j.circuitbreaker.instances.ceipal:\n  sliding-window-size: 10\n  minimum-number-of-calls: 5\n  failure-rate-threshold: 50\n  wait-duration-in-open-state: 8s\n  permitted-number-of-calls-in-half-open-state: 3\n\n@CircuitBreaker(name = "ceipal", fallbackMethod = "cachedTickets")\npublic List<Ticket> fetchTickets() { ... }`}</div>
    </Viz>
  )
}

/* ============ Saga ============ */
export function Saga() {
  const [fail, setFail] = useState(true)
  const ok = [
    { from: 'Order Svc', to: 'Kafka', label: 'OrderCreated (PENDING)', note: 'Order service saves order as **PENDING** in its own DB (local tx) and publishes OrderCreated.' },
    { from: 'Kafka', to: 'Payment Svc', label: 'OrderCreated', note: 'Payment service reacts (choreography — no central coordinator).' },
    { from: 'Payment Svc', to: 'Kafka', label: 'PaymentCompleted', note: 'Payment charged in its own local transaction.' },
    { from: 'Kafka', to: 'Inventory Svc', label: 'PaymentCompleted', note: 'Inventory tries to reserve stock.' },
  ]
  const happy = [...ok,
    { from: 'Inventory Svc', to: 'Kafka', label: 'StockReserved', note: 'Stock reserved.' },
    { from: 'Kafka', to: 'Order Svc', label: 'StockReserved', reply: 1, color: '#2ee59d', note: '✅ Order marked **CONFIRMED**. Each step was a separate local transaction — no distributed lock, no 2PC.' }]
  const bad = [...ok,
    { from: 'Inventory Svc', to: 'Kafka', label: 'StockFailed ❌', color: '#ff5c7a', note: '❌ Out of stock! We cannot "rollback" the payment DB from here…' },
    { from: 'Kafka', to: 'Payment Svc', label: 'StockFailed', color: '#ffb547', note: 'Payment service listens for failures → runs its **compensating transaction**.' },
    { from: 'Payment Svc', to: 'Kafka', label: 'PaymentRefunded ↩', color: '#ffb547', note: '**Compensation**: refund the money (a new action that semantically undoes the previous one).' },
    { from: 'Kafka', to: 'Order Svc', label: 'PaymentRefunded', reply: 1, color: '#ffb547', note: 'Order marked **CANCELLED**. System is eventually consistent. Compensations must be idempotent and retryable. For complex flows use an **orchestrator** (Temporal, Camunda) instead of choreography.' }]
  return (
    <div>
      <div className="controls" style={{ marginTop: 0, marginBottom: 10 }}><button className={'btn small' + (!fail ? ' on' : '')} onClick={() => setFail(false)}>✅ Happy path</button><button className={'btn small' + (fail ? ' on' : '')} onClick={() => setFail(true)}>❌ Inventory fails → compensate</button></div>
      <SequenceViz key={String(fail)} title="Saga pattern (choreography) with compensation" desc="Placing an order touches 3 services with 3 databases. A Saga is a chain of local transactions; failures are undone by compensating transactions."
        actors={['Order Svc', 'Kafka', 'Payment Svc', 'Inventory Svc']} messages={fail ? bad : happy} />
    </div>
  )
}

/* ============ Outbox ============ */
export function Outbox() {
  const [mode, setMode] = useState('dual')
  const dual = { stages: [{ name: 'Service', icon: '⚙️' }, { name: 'MySQL COMMIT', icon: '🗄️', color: '#2ee59d' }, { name: '💥 crash', icon: '', color: '#ff5c7a' }, { name: 'Kafka publish', icon: '📨' }],
    steps: [{ at: 0, note: '`ticketRepo.save(t); kafka.send("ticket-created", t);` — two separate systems ("dual write").' }, { at: 1, note: 'DB transaction commits: ticket is saved.' }, { at: 2, bad: 1, note: '💥 The pod crashes / Kafka is down **before** the publish.' }, { at: 3, bad: 1, note: '❌ Event never sent → other services never learn about the ticket. Reverse order (publish then commit) is also broken: event sent for data that was rolled back.' }] }
  const box = { stages: [{ name: 'Service', icon: '⚙️' }, { name: 'ONE local tx', icon: '🗄️', sub: 'ticket + outbox row', color: '#2ee59d' }, { name: 'Relay / Debezium', icon: '🔁', sub: 'poll or read binlog' }, { name: 'Kafka', icon: '📨' }, { name: 'mark sent', icon: '✅', color: '#2ee59d' }, { name: 'Idempotent consumer', icon: '🛡️', sub: 'dedupe by event id' }],
    steps: [{ at: 0, note: 'Service writes the business row AND an `outbox` row (event payload) …' }, { at: 1, note: '… in the **same local DB transaction** → atomic: both or neither. No Kafka call here.' }, { at: 2, note: 'A separate **relay** (scheduled poller, or CDC like Debezium reading the MySQL binlog) picks up unsent outbox rows.' }, { at: 3, note: 'Publishes them to Kafka. If it crashes before marking sent, it will publish again → **at-least-once**.' }, { at: 4, note: 'Marks the outbox row as sent (or Debezium tracks the binlog offset).' }, { at: 5, note: 'Consumers store processed event ids (**Inbox pattern**) so duplicates are ignored. ✅ DB and events can never disagree permanently.' }] }
  const d = mode === 'dual' ? dual : box
  return (
    <div>
      <div className="controls" style={{ marginTop: 0, marginBottom: 10 }}><button className={'btn small' + (mode === 'dual' ? ' on' : '')} onClick={() => setMode('dual')}>❌ Dual write</button><button className={'btn small' + (mode === 'outbox' ? ' on' : '')} onClick={() => setMode('outbox')}>✅ Transactional Outbox</button></div>
      <PipelineViz key={mode} title="Transactional Outbox pattern" desc="How to reliably update your database AND publish an event." perRow={mode === 'dual' ? 4 : 3} stages={d.stages} steps={d.steps} />
    </div>
  )
}

/* ============ Kafka lab ============ */
const KEYS = ['user-1', 'user-2', 'user-3', 'user-4', 'user-5']
const KCOL = { 'user-1': '#7c5cff', 'user-2': '#00d4ff', 'user-3': '#ff6bd6', 'user-4': '#2ee59d', 'user-5': '#ffb547' }
function hashKey(k) { let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h }
export function KafkaLab() {
  const P = 3
  const [st, setSt] = useState({ parts: [[], [], []], consumers: ['C1'], committed: [0, 0, 0], pause: 0, slow: false, auto: true, note: 'Topic **ticket-events** has 3 partitions. One consumer C1 in group **notification-service** owns all of them.' })
  const assign = (cons) => { const a = {}; for (let p = 0; p < P; p++) a[p] = cons.length ? cons[p % cons.length] : null; return a }
  const produce = (key) => setSt((s) => {
    const p = hashKey(key) % P
    const parts = s.parts.map((x, i) => (i === p ? [...x, { key, off: x.length }] : x))
    return { ...s, parts, note: `Producer sent key **${key}** → partition = hash(key) % ${P} = **P${p}**, offset ${parts[p].length - 1}. Same key → same partition → **ordered** for that user.` }
  })
  useInterval(() => setSt((s) => {
    let ns = { ...s }
    if (s.auto && Math.random() < 0.8) { const key = KEYS[Math.floor(Math.random() * KEYS.length)]; const p = hashKey(key) % P; ns.parts = ns.parts.map((x, i) => (i === p ? [...x, { key, off: x.length }] : x)) }
    if (s.pause > 0) return { ...ns, pause: s.pause - 1 }
    const a = assign(s.consumers)
    const perTick = s.slow ? 0.35 : 1
    ns.committed = s.committed.map((c, p) => (a[p] && c < ns.parts[p].length && Math.random() < perTick ? c + 1 : c))
    return ns
  }), 600)
  const a = assign(st.consumers)
  const lag = st.parts.map((x, p) => x.length - st.committed[p])
  const addC = () => setSt((s) => { const c = [...s.consumers, 'C' + (s.consumers.length + 1)]; return { ...s, consumers: c, pause: 3, note: c.length > P ? `Added ${c[c.length - 1]}, but there are only ${P} partitions → it sits **idle**. Max parallelism = number of partitions.` : `Consumer ${c[c.length - 1]} joined → **rebalance** (consumption pauses briefly) → partitions spread across ${c.length} consumers.` } })
  const delC = () => setSt((s) => { if (!s.consumers.length) return s; const c = s.consumers.slice(0, -1); return { ...s, consumers: c, pause: 3, note: c.length ? `${s.consumers[s.consumers.length - 1]} crashed/left → **rebalance**: its partitions move to the remaining consumers, who resume from the last **committed offset** (messages after it may be processed twice → idempotency!).` : 'No consumers left → messages pile up (lag grows) but nothing is lost: Kafka retains them.' } })
  return (
    <Viz title="Kafka partitions, keys, offsets & consumer groups" desc="Produce messages with keys, add or kill consumers, slow them down — watch partition assignment, rebalancing and consumer lag.">
      <div className="controls" style={{ marginTop: 0 }}>
        {KEYS.map((k) => <button key={k} className="btn small" style={{ borderColor: KCOL[k] }} onClick={() => produce(k)}>send {k}</button>)}
      </div>
      <div className="controls">
        <button className="btn small primary" onClick={addC}>+ consumer</button>
        <button className="btn small" onClick={delC}>– kill consumer</button>
        <button className={'btn small' + (st.slow ? ' on' : '')} onClick={() => setSt((s) => ({ ...s, slow: !s.slow, note: !s.slow ? 'Consumers are now **slow** (e.g. slow DB writes) → **lag grows**. Alert on lag! Fix: more consumers (≤ partitions), faster processing, batching.' : 'Consumers back to normal speed.' }))}>🐢 slow consumers</button>
        <button className={'btn small' + (st.auto ? ' on' : '')} onClick={() => setSt((s) => ({ ...s, auto: !s.auto }))}>auto-produce</button>
        <span className="spacer" />
        {st.pause > 0 && <span className="pill pulse" style={{ color: '#ffb547' }}>⏸ rebalancing…</span>}
      </div>
      <div className="stage" style={{ marginTop: 10 }}>
        {st.parts.map((msgs, p) => (
          <div key={p} style={{ display: 'grid', gridTemplateColumns: '70px 1fr 150px', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <b>P{p}</b>
            <div style={{ display: 'flex', gap: 3, overflow: 'hidden', padding: 6, borderRadius: 10, background: '#0b1026', border: '1px solid #232b55', minHeight: 40, position: 'relative' }}>
              {msgs.slice(-26).map((m) => <div key={m.off} title={m.key + ' @' + m.off} style={{ minWidth: 26, height: 26, borderRadius: 6, background: KCOL[m.key], opacity: m.off < st.committed[p] ? 0.35 : 1, fontSize: 10, display: 'grid', placeItems: 'center', color: '#000', fontWeight: 800, outline: m.off === st.committed[p] ? '2px solid #fff' : 'none' }}>{m.off}</div>)}
            </div>
            <div style={{ fontSize: 12.5 }}>→ <b style={{ color: a[p] ? '#00d4ff' : '#ff5c7a' }}>{a[p] || 'unassigned'}</b><div style={{ color: lag[p] > 8 ? '#ff5c7a' : '#8f98c2' }}>lag {lag[p]} · committed {st.committed[p]}</div></div>
          </div>
        ))}
        <div className="kv">{st.consumers.map((c) => <div key={c}>{c} <b>{Object.entries(a).filter(([, v]) => v === c).map(([k]) => 'P' + k).join(', ') || 'idle'}</b></div>)}</div>
        <div className="legend"><span style={{ '--c': '#8f98c2' }}>faded = already consumed (offset committed)</span><span style={{ '--c': '#fff' }}>outlined = next offset to read</span></div>
      </div>
      <Narration>{rich(st.note)}</Narration>
    </Viz>
  )
}

/* ============ Delivery semantics ============ */
export function Delivery() {
  const [m, setM] = useState('least')
  const S = {
    most: [{ from: 'Consumer', to: 'Kafka', label: 'poll() → msg @41', note: 'Consumer fetches message at offset 41.' }, { from: 'Consumer', to: 'Kafka', label: 'commit offset 42 FIRST', note: '**At-most-once**: commit before processing.' }, { from: 'Consumer', to: 'Consumer', label: '💥 crash while processing', color: '#ff5c7a', note: 'Crash during processing…' }, { from: 'Kafka', to: 'Consumer', label: 'restart → resume at 42', reply: 1, color: '#ff5c7a', note: '❌ Message 41 is **lost** forever. OK for metrics/logs, not for business data.' }],
    least: [{ from: 'Consumer', to: 'Kafka', label: 'poll() → msg @41', note: 'Fetch message 41.' }, { from: 'Consumer', to: 'DB', label: 'process: INSERT ticket', note: '**At-least-once**: process FIRST…' }, { from: 'Consumer', to: 'Consumer', label: '💥 crash before commit', color: '#ffb547', note: '…crash before committing the offset.' }, { from: 'Kafka', to: 'Consumer', label: 'restart → msg @41 AGAIN', reply: 1, color: '#ffb547', note: 'Message 41 is delivered **again** → duplicate!' }, { from: 'Consumer', to: 'DB', label: 'UPSERT / check processed_event_id', color: '#2ee59d', note: '✅ Fix duplicates with an **idempotent consumer**: upsert by business key, or keep a processed-events table. This is the default & recommended mode.' }],
    exact: [{ from: 'Producer', to: 'Kafka', label: 'enable.idempotence=true (PID + seq)', note: 'Idempotent producer: broker dedupes retried sends using producer id + sequence numbers.' }, { from: 'Consumer', to: 'Kafka', label: 'beginTransaction()', note: 'Read-process-write inside a **Kafka transaction**.' }, { from: 'Consumer', to: 'Kafka', label: 'send(output) + sendOffsetsToTransaction()', note: 'Output messages AND consumer offsets are committed atomically.' }, { from: 'Consumer', to: 'Kafka', label: 'commitTransaction()', color: '#2ee59d', note: 'Downstream consumers use `isolation.level=read_committed`.' }, { from: 'Kafka', to: 'DB', label: '…but external DB?', color: '#ffb547', note: '⚠️ Exactly-once is guaranteed **inside Kafka**. Writes to an external DB still need idempotency (or store offsets in the same DB transaction).' }],
  }
  return (
    <div>
      <div className="controls" style={{ marginTop: 0, marginBottom: 10 }}>{[['most', 'At-most-once'], ['least', 'At-least-once'], ['exact', 'Exactly-once']].map(([k, l]) => <button key={k} className={'btn small' + (m === k ? ' on' : '')} onClick={() => setM(k)}>{l}</button>)}</div>
      <SequenceViz key={m} title="Message delivery semantics" desc="When you commit the offset relative to processing decides whether you lose or duplicate messages on a crash." actors={m === 'exact' ? ['Producer', 'Consumer', 'Kafka', 'DB'] : ['Consumer', 'Kafka', 'DB']} messages={S[m]} />
    </div>
  )
}

/* ============ Cache-aside ============ */
export function CacheAside() {
  const [t, setT] = useState(0)
  const [cache, setCache] = useState({})
  const [db, setDb] = useState({ 'user:1': 'Ankit', 'user:2': 'Neha', 'user:3': 'Ravi' })
  const [stats, setStats] = useState({ hit: 0, miss: 0, ms: 0, n: 0 })
  const [last, setLast] = useState({ path: [], note: 'Click GET to read through the cache. TTL = 30 s.' })
  const TTL = 30
  const get = (k) => {
    const e = cache[k]
    if (e && e.exp > t) { setStats((s) => ({ ...s, hit: s.hit + 1, ms: s.ms + 1, n: s.n + 1 })); setLast({ path: ['app-redis', 'redis-app'], note: `**Cache HIT** for ${k} → "${e.v}" in ~1 ms. DB not touched.` }) }
    else {
      setCache((c) => ({ ...c, [k]: { v: db[k], exp: t + TTL } }))
      setStats((s) => ({ ...s, miss: s.miss + 1, ms: s.ms + 25, n: s.n + 1 }))
      setLast({ path: ['app-redis', 'app-db', 'db-app', 'app-redis2'], note: `**Cache MISS** for ${k}${e ? ' (entry expired)' : ''} → read MySQL (~25 ms) → **SET ${k} EX ${TTL}** in Redis → return. Next read will be a hit.` })
    }
  }
  const update = (k) => {
    const v = db[k] + '★'
    setDb((d) => ({ ...d, [k]: v }))
    setCache((c) => { const n = { ...c }; delete n[k]; return n })
    setLast({ path: ['app-db', 'app-redis'], note: `UPDATE ${k} in MySQL, then **DEL ${k}** from Redis (invalidate, don’t update). Next GET misses and loads the fresh value. Deleting avoids race conditions where two writers update the cache in the wrong order.` })
  }
  const on = (p) => last.path.includes(p)
  return (
    <Viz title="Cache-aside (lazy loading) with Redis" desc="The most common caching pattern: the application checks the cache first, loads from DB on a miss, and invalidates on writes.">
      <div className="controls" style={{ marginTop: 0 }}>
        {Object.keys(db).map((k) => <button key={k} className="btn small primary" onClick={() => get(k)}>GET {k}</button>)}
        <button className="btn small" onClick={() => update('user:2')}>UPDATE user:2</button>
        <button className="btn small" onClick={() => setT((x) => x + 15)}>⏩ +15 s</button>
        <span className="pill">clock t = {t}s</span>
      </div>
      <div className="stage" style={{ marginTop: 10 }}>
        <svg viewBox="0 0 900 230">
          <Box x={40} y={80} w={170} h={70} label="Spring Boot app" sub="@Cacheable / RedisTemplate" active={last.path.length > 0} color="#7c5cff" />
          <Box x={380} y={10} w={170} h={70} label="Redis" sub="~1 ms, in memory" active={on('app-redis') || on('app-redis2')} color="#ff5c7a" />
          <Box x={380} y={150} w={170} h={70} label="MySQL" sub="~25 ms" active={on('app-db')} color="#00d4ff" />
          <Arrow x1={210} y1={100} x2={378} y2={50} color={on('app-redis') ? '#ff5c7a' : '#39427a'} animate={on('app-redis')} id="c1" />
          <Arrow x1={210} y1={130} x2={378} y2={180} color={on('app-db') ? '#00d4ff' : '#39427a'} animate={on('app-db')} id="c2" />
          <g transform="translate(600,10)">
            <text fill="#8f98c2" fontWeight="800" fontSize={12}>REDIS CONTENTS</text>
            {Object.entries(cache).map(([k, e], i) => <text key={k} y={24 + i * 22} fill={e.exp > t ? '#2ee59d' : '#ff5c7a'} fontFamily="JetBrains Mono, monospace" fontSize={13}>{k} = {e.v}  {e.exp > t ? `(TTL ${e.exp - t}s)` : '(expired)'}</text>)}
            <text y={120} fill="#8f98c2" fontWeight="800" fontSize={12}>MYSQL</text>
            {Object.entries(db).map(([k, v], i) => <text key={k} y={142 + i * 22} fill="#cfd6ff" fontFamily="JetBrains Mono, monospace" fontSize={13}>{k} = {v}</text>)}
          </g>
        </svg>
        <div className="kv"><div>hits <b className="ok">{stats.hit}</b></div><div>misses <b className="bad">{stats.miss}</b></div><div>hit ratio <b>{stats.n ? Math.round((stats.hit / stats.n) * 100) : 0}%</b></div><div>avg latency <b>{stats.n ? (stats.ms / stats.n).toFixed(1) : 0} ms</b></div></div>
      </div>
      <Narration>{rich(last.note)}</Narration>
    </Viz>
  )
}

/* ============ LRU cache ============ */
export function LruCache() {
  const CAP = 3
  const [list, setList] = useState([]) // MRU first
  const [note, setNote] = useState('Capacity 3. HashMap gives O(1) lookup of a node; the doubly linked list keeps usage order (head = most recent, tail = least recent).')
  const [hl, setHl] = useState(null)
  const put = (k) => {
    setHl(k)
    setList((l) => {
      if (l.includes(k)) { setNote(`put(${k}): exists → update value & **move to head** (O(1): unlink + relink).`); return [k, ...l.filter((x) => x !== k)] }
      if (l.length >= CAP) { setNote(`put(${k}): cache full → **evict tail "${l[l.length - 1]}"** (least recently used), remove it from the map, insert ${k} at head.`); return [k, ...l.slice(0, CAP - 1)] }
      setNote(`put(${k}): new node inserted at **head**, map[${k}] → node.`); return [k, ...l]
    })
  }
  const get = (k) => {
    setHl(k)
    setList((l) => { if (!l.includes(k)) { setNote(`get(${k}): not in map → return -1 (miss).`); return l } setNote(`get(${k}): map lookup O(1) → **move node to head** (now most recently used).`); return [k, ...l.filter((x) => x !== k)] })
  }
  return (
    <Viz title="LRU cache — HashMap + doubly linked list" desc="Classic interview problem (LeetCode 146). Both get and put must be O(1).">
      <div className="controls" style={{ marginTop: 0 }}>
        {['A', 'B', 'C', 'D', 'E'].map((k) => <button key={k} className="btn small primary" onClick={() => put(k)}>put({k})</button>)}
        {['A', 'B', 'C', 'D', 'E'].map((k) => <button key={'g' + k} className="btn small" onClick={() => get(k)}>get({k})</button>)}
        <button className="btn small ghost" onClick={() => { setList([]); setHl(null) }}>⟲</button>
      </div>
      <div className="stage" style={{ marginTop: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="pill">HEAD (MRU)</span>
          {list.map((k, i) => <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8 }} className="fade-in"><div style={{ width: 70, height: 56, borderRadius: 12, display: 'grid', placeItems: 'center', fontSize: 22, fontWeight: 900, background: k === hl ? '#7c5cff' : '#121833', border: '2px solid ' + (i === list.length - 1 && list.length === CAP ? '#ff5c7a' : '#00d4ff') }}>{k}</div>{i < list.length - 1 && <span style={{ color: '#8f98c2', fontSize: 20 }}>⇄</span>}</div>)}
          <span className="pill">TAIL (LRU → evicted next)</span>
        </div>
        <div className="kv" style={{ marginTop: 16 }}><div>HashMap <b>{'{' + list.map((k) => `${k}→node`).join(', ') + '}'}</b></div><div>size <b>{list.length}/{CAP}</b></div></div>
      </div>
      <Narration>{rich(note)}</Narration>
      <div className="code" style={{ marginTop: 10, fontSize: 12 }}>{`// Shortcut in Java:\nclass LRU<K,V> extends LinkedHashMap<K,V> {\n  private final int cap;\n  LRU(int cap) { super(cap, 0.75f, true); this.cap = cap; } // accessOrder = true\n  @Override protected boolean removeEldestEntry(Map.Entry<K,V> e) { return size() > cap; }\n}`}</div>
    </Viz>
  )
}

/* ============ Cache stampede ============ */
export function Stampede() {
  const [mode, setMode] = useState('none')
  const steps = useMemo(() => {
    const N = 40
    if (mode === 'none') return [
      { db: 0, wait: 0, served: 0, note: 'Hot key `product:top-sellers` (5,000 req/s) is cached with a TTL…' },
      { db: 0, wait: 0, served: 0, expired: 1, note: '⏰ TTL expires at 12:00:00.000.' },
      { db: N, wait: 0, served: 0, expired: 1, note: `All ${N} requests arriving in the next few ms see a **miss** and ALL query MySQL at once → **thundering herd / cache breakdown**.` },
      { db: N, wait: 0, served: N, expired: 0, dbHot: 1, note: '💥 DB CPU spikes, queries slow down, more requests pile up, connection pool exhausted → can cascade into an outage.' }]
    if (mode === 'lock') return [
      { db: 0, wait: 0, served: 0, note: 'Same hot key, but rebuild is guarded by a **mutex** (Redis `SET lock NX PX 3000`).' },
      { db: 0, wait: 0, served: 0, expired: 1, note: '⏰ TTL expires.' },
      { db: 1, wait: N - 1, served: 0, expired: 1, note: 'First request wins the lock and queries the DB. The other 39 **wait briefly / retry** reading the cache.' },
      { db: 1, wait: 0, served: N, note: '✅ Cache rebuilt by 1 query; all waiting requests read the new value. DB load: **1 query**.' }]
    return [
      { db: 0, wait: 0, served: 0, note: 'Store a **logical expiry** inside the value and keep the Redis key longer (or refresh early, before TTL).' },
      { db: 0, wait: 0, served: 0, expired: 1, note: 'Logical expiry passes.' },
      { db: 1, wait: 0, served: N, stale: 1, expired: 1, note: 'All requests are **served the slightly stale value instantly**; ONE background task refreshes it.' },
      { db: 1, wait: 0, served: N, note: '✅ Zero waiting, 1 DB query. Trade-off: a few ms/s of stale data. Also add **random jitter to TTLs** so many keys don’t expire together (cache avalanche).' }]
  }, [mode])
  const s = useStepper(steps.length, { ms: 2000 })
  const st = steps[s.i]
  return (
    <Viz title="Cache stampede (breakdown) & how to prevent it" desc="What happens when a very hot key expires?">
      <div className="controls" style={{ marginTop: 0 }}>{[['none', '❌ No protection'], ['lock', '✅ Mutex rebuild'], ['swr', '✅ Stale-while-revalidate']].map(([k, l]) => <button key={k} className={'btn small' + (mode === k ? ' on' : '')} onClick={() => { setMode(k); s.reset() }}>{l}</button>)}</div>
      <div className="stage" style={{ marginTop: 10, display: 'grid', gridTemplateColumns: '1fr 160px 1fr', gap: 14, alignItems: 'center' }}>
        <div><b>40 concurrent requests</b><div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 4, marginTop: 8 }}>{Array.from({ length: 40 }).map((_, k) => <div key={k} style={{ height: 18, borderRadius: 4, background: k < st.db && s.i >= 2 ? '#ff5c7a' : k < st.db + st.wait && st.wait ? '#ffb547' : st.served > k ? '#2ee59d' : '#2b3566', transition: 'all .4s' }} />)}</div>
          <div className="legend"><span style={{ '--c': '#ff5c7a' }}>hitting DB</span><span style={{ '--c': '#ffb547' }}>waiting</span><span style={{ '--c': '#2ee59d' }}>served</span></div></div>
        <div style={{ textAlign: 'center' }}><div style={{ fontSize: 40 }}>{st.expired ? '⌛' : '⚡'}</div><b>Redis</b><div className="pill">{st.expired ? (st.stale ? 'stale value' : 'key expired') : 'cached'}</div></div>
        <div style={{ textAlign: 'center' }}><div style={{ fontSize: 40 }}>🗄️</div><b>MySQL</b><div style={{ fontSize: 34, fontWeight: 900, color: st.db > 5 ? '#ff5c7a' : '#2ee59d' }}>{st.db}</div><div>queries</div>{st.dbHot && <div className="bad pulse">CPU 100%</div>}</div>
      </div>
      <Narration>{rich(st.note)}</Narration>
      <StepControls s={s} count={steps.length} />
    </Viz>
  )
}

/* ============ Rate limiter ============ */
const ALGOS = { token: 'Token Bucket', leaky: 'Leaky Bucket', fixed: 'Fixed Window', slog: 'Sliding Window Log', scount: 'Sliding Window Counter' }
export function RateLimiter() {
  const LIMIT = 5, WIN = 10
  const [algo, setAlgo] = useState('token')
  const [now, setNow] = useState(0)
  const S = useRef(null)
  const reset = (a = algo) => { S.current = { tokens: LIMIT, queue: [], counts: {}, log: [], events: [] }; setNow(0); clock.current = 0; void a }
  const clock = useRef(0)
  if (!S.current) reset()
  useInterval(() => {
    clock.current = +(clock.current + 0.25).toFixed(2)
    const st = S.current
    st.tokens = Math.min(LIMIT, st.tokens + 0.5 * 0.25) // refill 0.5 token/s
    if (st.queue.length) { st.leak = (st.leak || 0) + 0.25; if (st.leak >= 2) { st.leak = 0; const r = st.queue.shift(); st.events.push({ t: clock.current, ok: true, late: true, id: r }) } }
    setNow(clock.current)
  }, 250)
  const hit = (n = 1, gap = 0) => {
    for (let i = 0; i < n; i++) setTimeout(() => {
      const st = S.current, t = clock.current
      let ok = false, why = ''
      if (algo === 'token') { if (st.tokens >= 1) { st.tokens -= 1; ok = true } why = ok ? 'took 1 token' : 'bucket empty' }
      if (algo === 'leaky') { if (st.queue.length < LIMIT) { st.queue.push(t); st.events.push({ t, queued: true }); setNow((x) => x); return } why = 'queue full' }
      if (algo === 'fixed') { const w = Math.floor(t / WIN); st.counts[w] = st.counts[w] || 0; if (st.counts[w] < LIMIT) { st.counts[w]++; ok = true } why = `window ${w}: ${st.counts[w]}/${LIMIT}` }
      if (algo === 'slog') { st.log = st.log.filter((x) => x > t - WIN); if (st.log.length < LIMIT) { st.log.push(t); ok = true } why = `${st.log.length} in last ${WIN}s` }
      if (algo === 'scount') { const w = Math.floor(t / WIN); const cur = st.counts[w] || 0, prev = st.counts[w - 1] || 0; const est = prev * (1 - (t % WIN) / WIN) + cur; if (est < LIMIT) { st.counts[w] = cur + 1; ok = true } why = `estimate ${est.toFixed(1)}` }
      st.events.push({ t, ok, why })
      st.events = st.events.slice(-80)
      setNow((x) => x + 0.0001)
    }, i * gap)
  }
  const edge = () => { const toEdge = (WIN - (clock.current % WIN)) * 1000; setTimeout(() => hit(5, 40), Math.max(0, toEdge - 600)); setTimeout(() => hit(5, 40), toEdge + 200) }
  const st = S.current
  const t0 = Math.max(0, now - 20)
  const notes = {
    token: '**Token bucket**: bucket holds up to 5 tokens, refilled at 0.5 token/s. Each request takes one; empty → 429. Allows short **bursts** up to bucket size while enforcing an average rate. Used by AWS API Gateway, Bucket4j, Spring Cloud Gateway (RedisRateLimiter).',
    leaky: '**Leaky bucket**: requests enter a FIFO queue (size 5) and are processed at a **constant rate** (1 per 2 s). Smooths traffic perfectly; bursts wait (higher latency) and overflow is rejected.',
    fixed: '**Fixed window counter**: count per 10-second window (INCR key with EXPIRE). Simple & cheap, but try "Window-edge burst": 5 requests just before the boundary + 5 just after = **10 in ~1 second** — double the limit.',
    slog: '**Sliding window log**: keep timestamps of accepted requests (Redis sorted set: ZADD + ZREMRANGEBYSCORE + ZCARD). Exact, no edge problem, but memory grows with traffic.',
    scount: '**Sliding window counter**: estimate = previous window count × overlap% + current count. Nearly as accurate as the log with only 2 counters. Great default for distributed limiters in Redis (atomic via Lua script).',
  }
  return (
    <Viz title="Rate limiting algorithms (limit: 5 requests / 10 s)" desc="Send requests and watch each algorithm accept (200) or reject (429 Too Many Requests). The timeline shows the last 20 seconds.">
      <div className="controls" style={{ marginTop: 0 }}>{Object.entries(ALGOS).map(([k, l]) => <button key={k} className={'btn small' + (algo === k ? ' on' : '')} onClick={() => { setAlgo(k); S.current = null; reset(k) }}>{l}</button>)}</div>
      <div className="controls">
        <button className="btn small primary" onClick={() => hit(1)}>Send 1 request</button>
        <button className="btn small" onClick={() => hit(8, 80)}>Burst of 8</button>
        <button className="btn small" onClick={edge}>⚔️ Window-edge burst</button>
        <span className="spacer" /><span className="pill">t = {now.toFixed(1)} s</span>
      </div>
      <div className="stage" style={{ marginTop: 10 }}>
        <svg viewBox="0 0 900 150">
          {Array.from({ length: 21 }).map((_, k) => { const sec = Math.floor(t0) + k; const x = 20 + ((sec - t0) / 20) * 860; return <g key={k}><line x1={x} y1={20} x2={x} y2={120} stroke={sec % WIN === 0 && (algo === 'fixed' || algo === 'scount') ? '#ffb547' : '#1c2448'} strokeWidth={sec % WIN === 0 ? 2 : 1} /><text x={x} y={138} fill="#8f98c2" fontSize={10} textAnchor="middle">{sec}s</text></g> })}
          {st.events.filter((e) => e.t >= t0).map((e, k) => { const x = 20 + ((e.t - t0) / 20) * 860; return <circle key={k} cx={x} cy={e.queued ? 45 : e.late ? 70 : e.ok ? 70 : 100} r={7} fill={e.queued ? '#ffb547' : e.ok ? '#2ee59d' : '#ff5c7a'} /> })}
          <line x1={880} y1={10} x2={880} y2={125} stroke="#00d4ff" strokeWidth={2} />
        </svg>
        <div className="legend"><span style={{ '--c': '#2ee59d' }}>allowed</span><span style={{ '--c': '#ff5c7a' }}>rejected 429</span>{algo === 'leaky' && <span style={{ '--c': '#ffb547' }}>queued</span>}</div>
        <div className="kv">
          {algo === 'token' && <div>tokens <b>{'🪙'.repeat(Math.floor(st.tokens))} {st.tokens.toFixed(2)}/{LIMIT}</b></div>}
          {algo === 'leaky' && <div>queue <b>{st.queue.length}/{LIMIT}</b> leak rate <b>0.5/s</b></div>}
          {(algo === 'fixed' || algo === 'scount') && <div>current window count <b>{st.counts[Math.floor(now / WIN)] || 0}</b> previous <b>{st.counts[Math.floor(now / WIN) - 1] || 0}</b></div>}
          {algo === 'slog' && <div>timestamps in log <b>{st.log.filter((x) => x > now - WIN).map((x) => x.toFixed(1)).join(', ') || '—'}</b></div>}
          <div>allowed <b className="ok">{st.events.filter((e) => e.ok).length}</b></div><div>rejected <b className="bad">{st.events.filter((e) => e.ok === false).length}</b></div>
        </div>
      </div>
      <Narration>{rich(notes[algo])}</Narration>
    </Viz>
  )
}

/* ============ Consistent hashing ============ */
function h32(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) } return (h >>> 0) / 4294967296 }
export function ConsistentHashing() {
  const [nodes, setNodes] = useState(['A', 'B', 'C'])
  const [vn, setVn] = useState(3)
  const [prev, setPrev] = useState(null)
  const keys = useMemo(() => Array.from({ length: 36 }, (_, k) => 'key' + k), [])
  const owner = (ns, v) => {
    const ring = ns.flatMap((n) => Array.from({ length: v }, (_, i) => ({ n, p: h32(n + '#' + i) }))).sort((a, b) => a.p - b.p)
    const own = {}
    keys.forEach((k) => { const p = h32(k); const node = ring.find((r) => r.p >= p) || ring[0]; own[k] = node.n })
    return { ring, own }
  }
  const { ring, own } = owner(nodes, vn)
  const modOwn = (ns) => Object.fromEntries(keys.map((k) => [k, ns[Math.floor(h32(k) * 1e6) % ns.length]]))
  const change = (ns) => {
    const before = owner(nodes, vn).own, after = owner(ns, vn).own
    const moved = keys.filter((k) => before[k] !== after[k]).length
    const mb = modOwn(nodes), ma = modOwn(ns)
    const modMoved = keys.filter((k) => mb[k] !== ma[k]).length
    setPrev({ moved, modMoved, movedKeys: new Set(keys.filter((k) => before[k] !== after[k])), msg: `${ns.length > nodes.length ? 'Added' : 'Removed'} a node: consistent hashing moved **${moved}/${keys.length} keys** (≈1/N). Plain hash % N would have moved **${modMoved}/${keys.length}** → mass cache misses.` })
    setNodes(ns)
  }
  const col = (n) => PALETTE[(n.charCodeAt(0) - 65) % PALETTE.length]
  const R = 150, cx = 200, cy = 180
  const pt = (p, r = R) => [cx + r * Math.cos(p * 2 * Math.PI - Math.PI / 2), cy + r * Math.sin(p * 2 * Math.PI - Math.PI / 2)]
  return (
    <Viz title="Consistent hashing ring" desc="Servers and keys are hashed onto a ring; each key belongs to the next server clockwise. Add/remove servers and count how many keys move.">
      <div className="controls" style={{ marginTop: 0 }}>
        <button className="btn small primary" onClick={() => nodes.length < 8 && change([...nodes, String.fromCharCode(65 + nodes.length)])}>+ Add server</button>
        <button className="btn small" onClick={() => nodes.length > 1 && change(nodes.slice(0, -1))}>– Remove server</button>
        <label style={{ fontSize: 13 }}>virtual nodes per server: <b>{vn}</b></label><input type="range" min={1} max={20} value={vn} onChange={(e) => { setVn(+e.target.value); setPrev(null) }} />
      </div>
      <div className="stage" style={{ marginTop: 10 }}>
        <svg viewBox="0 0 900 360">
          <circle cx={cx} cy={cy} r={R} fill="none" stroke="#2b3566" strokeWidth={6} />
          {keys.map((k) => { const [x, y] = pt(h32(k), R - 26); return <circle key={k} cx={x} cy={y} r={prev?.movedKeys.has(k) ? 7 : 5} fill={col(own[k])} stroke={prev?.movedKeys.has(k) ? '#fff' : 'none'} strokeWidth={2} /> })}
          {ring.map((r, i) => { const [x, y] = pt(r.p); return <g key={i}><circle cx={x} cy={y} r={vn > 8 ? 6 : 10} fill={col(r.n)} stroke="#000" /><text x={x} y={y + 4} textAnchor="middle" fontSize={vn > 8 ? 0 : 10} fontWeight="900" fill="#000">{r.n}</text></g> })}
          <g transform="translate(430,30)">
            <text fill="#8f98c2" fontWeight="800" fontSize={13}>KEYS PER SERVER (balance)</text>
            {nodes.map((n, i) => { const c = keys.filter((k) => own[k] === n).length; return <g key={n} transform={`translate(0,${24 + i * 34})`}><text y={16} fill="#fff" fontWeight="800">{n}</text><rect x={30} y={2} width={c * 11} height={20} rx={5} fill={col(n)} /><text x={36 + c * 11} y={17} fill="#cfd6ff" fontSize={12}>{c}</text></g> })}
          </g>
        </svg>
      </div>
      <Narration>{rich(prev ? prev.msg : 'Small dots = keys (colored by owner), big dots = server positions. With 1 virtual node the load is uneven; raise virtual nodes to balance it. Used by Cassandra, DynamoDB, CDNs and distributed caches.')}</Narration>
    </Viz>
  )
}

/* ============ Load balancer ============ */
export function LoadBalancer() {
  const [algo, setAlgo] = useState('rr')
  const [slow, setSlow] = useState(false)
  const st = useRef(null)
  const [, force] = useState(0)
  if (!st.current) st.current = { servers: [{ n: 'S1', w: 3, active: [], total: 0 }, { n: 'S2', w: 1, active: [], total: 0 }, { n: 'S3', w: 1, active: [], total: 0 }], rr: 0, wrr: 0, last: '' }
  useInterval(() => {
    const S = st.current
    S.servers.forEach((s, i) => { s.active = s.active.map((d) => d - 1).filter((d) => d > 0) })
    const ip = 'client-' + Math.floor(Math.random() * 6)
    let idx
    if (algo === 'rr') { idx = S.rr++ % 3; S.last = `Round robin → next in turn: ${S.servers[idx].n}` }
    if (algo === 'wrr') { const seq = [0, 0, 0, 1, 2]; idx = seq[S.wrr++ % seq.length]; S.last = `Weighted RR (3:1:1) → ${S.servers[idx].n} (S1 is a bigger machine)` }
    if (algo === 'least') { idx = S.servers.reduce((b, s, i) => (s.active.length < S.servers[b].active.length ? i : b), 0); S.last = `Least connections → ${S.servers[idx].n} has fewest active requests (${S.servers[idx].active.length})` }
    if (algo === 'random') { idx = Math.floor(Math.random() * 3); S.last = `Random → ${S.servers[idx].n}` }
    if (algo === 'hash') { idx = (ip.charCodeAt(7) * 7) % 3; S.last = `IP hash: ${ip} → always ${S.servers[idx].n} (sticky sessions; uneven if few clients)` }
    const dur = (2 + Math.floor(Math.random() * 4)) * (slow && idx === 2 ? 5 : 1)
    S.servers[idx].active.push(dur); S.servers[idx].total++
    force((x) => x + 1)
  }, 500)
  const S = st.current
  return (
    <Viz title="Load balancing algorithms" desc="A request arrives every 0.5 s. Make S3 slow and compare how each algorithm copes.">
      <div className="controls" style={{ marginTop: 0 }}>
        {[['rr', 'Round Robin'], ['wrr', 'Weighted RR'], ['least', 'Least Connections'], ['random', 'Random'], ['hash', 'IP Hash']].map(([k, l]) => <button key={k} className={'btn small' + (algo === k ? ' on' : '')} onClick={() => setAlgo(k)}>{l}</button>)}
        <button className={'btn small' + (slow ? ' on' : '')} onClick={() => setSlow((s) => !s)}>🐢 S3 slow (GC pauses)</button>
        <button className="btn small ghost" onClick={() => { st.current = null; force(1) }}>⟲</button>
      </div>
      <div className="stage" style={{ marginTop: 10, display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12 }}>
        {S.servers.map((s, i) => (
          <div key={s.n} style={{ padding: 14, borderRadius: 12, border: '1px solid ' + (s.active.length > 6 ? '#ff5c7a' : '#2b3566'), background: '#0b1026' }}>
            <b>🖥️ {s.n}</b> <span className="pill">{i === 0 ? '8 vCPU' : '2 vCPU'}{slow && i === 2 ? ' · slow' : ''}</span>
            <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap', minHeight: 50, marginTop: 10 }}>{s.active.map((d, k) => <div key={k} style={{ width: 14, height: 22, borderRadius: 3, background: s.active.length > 6 ? '#ff5c7a' : '#00d4ff' }} />)}</div>
            <div className="kv"><div>active <b>{s.active.length}</b></div><div>handled <b>{s.total}</b></div></div>
          </div>
        ))}
      </div>
      <Narration>{rich(S.last + (slow && algo !== 'least' ? ' — notice S3 piling up: blind algorithms keep sending it work. **Least connections** adapts automatically.' : ''))}</Narration>
    </Viz>
  )
}

/* ============ CAP ============ */
export function Cap() {
  const [mode, setMode] = useState('CP')
  const [part, setPart] = useState(false)
  const [vals, setVals] = useState({ A: 1, B: 1, C: 1 })
  const [note, setNote] = useState('3 replicas hold `stock = 1`. Write to node A, then read from node C.')
  const write = () => {
    const v = vals.A + 1
    if (part && mode === 'CP') { setVals((o) => ({ ...o, A: v, B: v })); setNote(`Write stock=${v} on A: majority (A, B) acknowledged → success. C is cut off and will **refuse** reads/writes until healed (it can’t reach a quorum).`) }
    else if (part) { setVals((o) => ({ ...o, A: v, B: v })); setNote(`AP: write accepted by A & B. C can’t receive it but stays **available** (with old data).`) }
    else { setVals({ A: v, B: v, C: v }); setNote(`No partition → write replicated to all nodes. Consistent AND available.`) }
  }
  const read = () => {
    if (!part) return setNote(`Read from C → ${vals.C} (latest). Without a partition you get both C and A.`)
    if (mode === 'CP') setNote('❌ Read from C → **error / timeout** (unavailable). CP chooses **Consistency**: better no answer than a wrong one. Examples: ZooKeeper, etcd, HBase, banking ledgers.')
    else setNote(`⚠️ Read from C → **${vals.C}** (stale, latest is ${vals.A}). AP chooses **Availability**: always answer, maybe stale. Examples: Cassandra, DynamoDB, DNS, shopping carts, like counters.`)
  }
  const heal = () => { setPart(false); setVals((o) => ({ A: o.A, B: o.A, C: o.A })); setNote('Network healed → C catches up (anti-entropy / read repair) → **eventual consistency**.') }
  const P = { A: [200, 80], B: [700, 80], C: [450, 260] }
  return (
    <Viz title="CAP theorem playground" desc="During a network Partition you must choose: Consistency (refuse to answer) or Availability (answer with possibly stale data).">
      <div className="controls" style={{ marginTop: 0 }}>
        <button className={'btn small' + (mode === 'CP' ? ' on' : '')} onClick={() => setMode('CP')}>CP system</button><button className={'btn small' + (mode === 'AP' ? ' on' : '')} onClick={() => setMode('AP')}>AP system</button>
        <button className={'btn small' + (part ? ' on' : '')} onClick={() => { setPart(true); setNote('✂️ Network **partition**: C cannot talk to A and B. Partitions WILL happen in distributed systems, so "P" is not optional.') }}>✂️ Cut network to C</button>
        <button className="btn small primary" onClick={write}>Write to A</button><button className="btn small" onClick={read}>Read from C</button><button className="btn small" onClick={heal}>🩹 Heal</button>
      </div>
      <div className="stage" style={{ marginTop: 10 }}>
        <svg viewBox="0 0 900 340">
          <line x1={P.A[0]} y1={P.A[1]} x2={P.B[0]} y2={P.B[1]} stroke="#2ee59d" strokeWidth={3} />
          {['A', 'B'].map((n) => <line key={n} x1={P[n][0]} y1={P[n][1]} x2={P.C[0]} y2={P.C[1]} stroke={part ? '#ff5c7a' : '#2ee59d'} strokeWidth={3} strokeDasharray={part ? '8 8' : undefined} />)}
          {part && <text x={450} y={180} textAnchor="middle" fontSize={30}>✂️</text>}
          {Object.entries(P).map(([n, [x, y]]) => <g key={n}><circle cx={x} cy={y} r={52} fill="#121833" stroke={n === 'C' && part ? '#ff5c7a' : '#00d4ff'} strokeWidth={3} /><text x={x} y={y - 6} textAnchor="middle" fill="#fff" fontWeight="900" fontSize={18}>Node {n}</text><text x={x} y={y + 18} textAnchor="middle" fill={vals[n] === vals.A ? '#2ee59d' : '#ffb547'} fontFamily="JetBrains Mono, monospace">stock={vals[n]}</text></g>)}
        </svg>
      </div>
      <Narration>{rich(note)}</Narration>
    </Viz>
  )
}

/* ============ Quartz cluster ============ */
export function QuartzCluster() {
  const [alive, setAlive] = useState([true, true, true])
  const st = useRef({ tick: 0, runs: [], running: null, log: ['3 app instances share the same QRTZ_* tables (JDBCJobStore, isClustered=true). Job "ceipalTicketSync" fires every 6 ticks.'] })
  const [, force] = useState(0)
  useInterval(() => {
    const S = st.current
    S.tick++
    if (S.running && S.tick - S.running.start >= 3) { S.log.unshift(`Node ${S.running.node + 1} finished the job, updated QRTZ_TRIGGERS next_fire_time, released the row lock.`); S.running = null }
    if (S.tick % 6 === 0) {
      const cands = alive.map((a, i) => (a ? i : -1)).filter((i) => i >= 0)
      if (!cands.length) S.log.unshift('⚠️ All nodes down → trigger **misfires**. When a node comes back, misfire instruction decides: run once now, or skip to next.')
      else if (S.running) S.log.unshift('Previous run still executing → @DisallowConcurrentExecution blocks a parallel run.')
      else {
        const node = cands[Math.floor(Math.random() * cands.length)]
        S.running = { node, start: S.tick }
        S.runs.push(node)
        S.log.unshift(`⏰ Trigger due. All live nodes poll; **Node ${node + 1}** wins \`SELECT … FROM QRTZ_LOCKS WHERE LOCK_NAME='TRIGGER_ACCESS' FOR UPDATE\` → only it fires the job. Others see the trigger already acquired.`)
      }
    }
    S.log = S.log.slice(0, 20)
    force((x) => x + 1)
  }, 600)
  const S = st.current
  return (
    <Viz title="Quartz clustering — run a job on exactly one node" desc="With @Scheduled every instance runs the job (duplicates!). Quartz with a JDBC job store coordinates through DB row locks. Kill nodes to see fail-over.">
      <div className="stage" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr) 1.2fr', gap: 12 }}>
        {alive.map((a, i) => (
          <div key={i} style={{ padding: 14, borderRadius: 12, textAlign: 'center', border: '2px solid ' + (!a ? '#ff5c7a' : S.running?.node === i ? '#2ee59d' : '#2b3566'), background: S.running?.node === i ? '#2ee59d1c' : '#0b1026', opacity: a ? 1 : 0.5 }}>
            <div style={{ fontSize: 30 }}>{a ? '🖥️' : '💀'}</div><b>Node {i + 1}</b>
            <div style={{ fontSize: 12, margin: '6px 0' }}>{!a ? 'DOWN' : S.running?.node === i ? '⚙️ running sync job' : 'idle'}</div>
            <div className="pill">ran {S.runs.filter((r) => r === i).length}×</div>
            <div><button className="btn small" style={{ marginTop: 8 }} onClick={() => setAlive((x) => x.map((v, k) => (k === i ? !v : v)))}>{a ? 'Kill' : 'Start'}</button></div>
          </div>
        ))}
        <div style={{ padding: 14, borderRadius: 12, border: '1px solid #ffb547', background: '#ffb54712' }}>
          <b>🗄️ MySQL QRTZ_* tables</b>
          <div className="mono" style={{ fontSize: 11.5, marginTop: 8, lineHeight: 1.7 }}>QRTZ_JOB_DETAILS<br />QRTZ_TRIGGERS (next_fire_time)<br />QRTZ_CRON_TRIGGERS<br />QRTZ_FIRED_TRIGGERS<br />QRTZ_SCHEDULER_STATE (heartbeats)<br />QRTZ_LOCKS 🔒</div>
          <div className="kv"><div>tick <b>{S.tick}</b></div><div>next fire in <b>{6 - (S.tick % 6)}</b></div></div>
        </div>
      </div>
      <Narration>{rich(S.log[0])}</Narration>
      <div className="log" style={{ marginTop: 8 }}>{S.log.slice(1, 8).map((l, k) => <div key={k}>{l.replace(/\*\*|`/g, '')}</div>)}</div>
    </Viz>
  )
}

/* ============ Sync job ============ */
export function SyncJob() {
  return <PipelineViz title="Designing a reliable external API sync job (e.g. Ceipal → MySQL)" desc="The checklist interviewers love — and the shape of the TraceCeipalManager style of service." perRow={4}
    stages={[{ name: 'Quartz trigger', icon: '⏰', sub: 'no concurrent runs' }, { name: 'Read watermark', icon: '🔖', sub: 'last_synced_at' }, { name: 'Fetch page', icon: '🌐', sub: 'timeout + retry' }, { name: 'Map & validate', icon: '🧭', sub: 'anti-corruption layer' }, { name: 'Upsert batch', icon: '🗄️', sub: 'unique ext_id' }, { name: 'More pages?', icon: '🔁' }, { name: 'Save watermark', icon: '✅', color: '#2ee59d' }, { name: 'Audit + metrics', icon: '📊', sub: 'counts, duration, errors' }]}
    steps={[
      { at: 0, note: 'Quartz fires the job (cluster-safe, `@DisallowConcurrentExecution` so a slow run never overlaps the next).' },
      { at: 1, note: 'Read the **watermark** — the last successful sync time — so we only fetch what changed (incremental sync). Subtract a small overlap (e.g. 5 min) to tolerate clock skew.' },
      { at: 2, note: 'Call `getEssticketsList?modifiedAfter=…&page=1` with **connect/read timeouts**, **retry with exponential backoff** for 5xx/429, and a **circuit breaker** if the API is down. Respect the provider’s rate limit.' },
      { at: 3, note: 'Map external DTOs into your own domain model (anti-corruption layer), normalise time zones to UTC, validate required fields; log & skip bad records instead of failing the whole run.' },
      { at: 4, note: '**Idempotent write**: `INSERT … ON DUPLICATE KEY UPDATE` keyed by the external ticket id, in JDBC batches of ~500 in a short transaction. Re-running the job can never create duplicates.' },
      { at: 5, note: 'Loop through pages (prefer cursor/keyset pagination if the API offers it). Fetch details (getEssticketDetails) in parallel with a bounded executor if needed.' },
      { at: 6, note: 'Only after ALL pages succeed, move the watermark forward. If the job crashes midway, the next run safely redoes the window.' },
      { at: 7, note: 'Write a `sync_audit` row (start, end, fetched, inserted, updated, failed, status) + Micrometer metrics + alert on failures/zero records. Periodically run a **full reconciliation** to catch deletes and missed updates.' },
    ]} />
}
