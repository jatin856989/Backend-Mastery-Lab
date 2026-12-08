import { useState, useMemo, useRef } from 'react'
import { Viz, Narration, StepControls, useStepper, rich, PipelineViz } from '../components/engine.jsx'

const EMP = [{ id: 1, name: 'Ankit', dept: 10 }, { id: 2, name: 'Neha', dept: 20 }, { id: 3, name: 'Ravi', dept: 10 }, { id: 4, name: 'Sara', dept: null }, { id: 5, name: 'John', dept: 40 }]
const DEPT = [{ id: 10, name: 'Backend' }, { id: 20, name: 'QA' }, { id: 30, name: 'DevOps' }]

function Table({ title, cols, rows, hl }) {
  return (
    <div>
      <b style={{ fontSize: 13 }}>{title}</b>
      <table className="ref" style={{ marginTop: 6 }}>
        <thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>{rows.map((r, k) => <tr key={k} style={{ background: hl && hl(r, k) ? '#2ee59d22' : hl ? 'transparent' : undefined, opacity: hl && !hl(r, k) ? 0.45 : 1, transition: 'all .3s' }}>{cols.map((c) => <td key={c} className="mono" style={{ color: r[c] === null ? '#ff5c7a' : undefined }}>{r[c] === null ? 'NULL' : String(r[c])}</td>)}</tr>)}</tbody>
      </table>
    </div>
  )
}

/* ============ JOINs ============ */
export function Joins() {
  const [type, setType] = useState('INNER')
  const res = useMemo(() => {
    const out = []
    if (type === 'CROSS') { EMP.forEach((e) => DEPT.forEach((d) => out.push({ 'e.name': e.name, 'd.name': d.name }))); return out }
    if (['INNER', 'LEFT', 'FULL'].includes(type)) EMP.forEach((e) => { const ds = DEPT.filter((d) => d.id === e.dept); if (ds.length) ds.forEach((d) => out.push({ 'e.name': e.name, 'd.name': d.name })); else if (type !== 'INNER') out.push({ 'e.name': e.name, 'd.name': null }) })
    if (type === 'RIGHT') DEPT.forEach((d) => { const es = EMP.filter((e) => e.dept === d.id); if (es.length) es.forEach((e) => out.push({ 'e.name': e.name, 'd.name': d.name })); else out.push({ 'e.name': null, 'd.name': d.name }) })
    if (type === 'FULL') DEPT.forEach((d) => { if (!EMP.some((e) => e.dept === d.id)) out.push({ 'e.name': null, 'd.name': d.name }) })
    if (type === 'ANTI') EMP.forEach((e) => { if (!DEPT.some((d) => d.id === e.dept)) out.push({ 'e.name': e.name, 'd.name': null }) })
    return out
  }, [type])
  const usedE = (e) => res.some((r) => r['e.name'] === e.name)
  const usedD = (d) => res.some((r) => r['d.name'] === d.name)
  const sql = { INNER: 'SELECT e.name, d.name\nFROM employee e\nINNER JOIN department d ON e.dept_id = d.id;', LEFT: 'SELECT e.name, d.name\nFROM employee e\nLEFT JOIN department d ON e.dept_id = d.id;', RIGHT: 'SELECT e.name, d.name\nFROM employee e\nRIGHT JOIN department d ON e.dept_id = d.id;', FULL: '-- MySQL has no FULL OUTER JOIN:\nSELECT … LEFT JOIN …\nUNION\nSELECT … RIGHT JOIN …;', CROSS: 'SELECT e.name, d.name\nFROM employee e CROSS JOIN department d;  -- 5 × 3 = 15 rows', ANTI: 'SELECT e.name\nFROM employee e\nLEFT JOIN department d ON e.dept_id = d.id\nWHERE d.id IS NULL;   -- employees with no valid dept' }[type]
  const note = { INNER: 'Only rows with a match on **both** sides. Sara (NULL dept) and John (dept 40 does not exist) disappear; DevOps (no employees) disappears.', LEFT: '**All** employees are kept; where no department matches, the department columns are **NULL**.', RIGHT: 'All departments are kept; DevOps has no employees → employee columns NULL.', FULL: 'Everything from both sides; NULLs fill the gaps. Emulate with LEFT JOIN UNION RIGHT JOIN in MySQL.', CROSS: 'Cartesian product: every employee paired with every department. Rarely what you want (accidental cross joins kill performance).', ANTI: 'Classic interview pattern: "find rows with NO match" = LEFT JOIN + `WHERE right.id IS NULL` (or NOT EXISTS).' }[type]
  const A = ['INNER', 'LEFT', 'FULL', 'ANTI'].includes(type) || type === 'CROSS'
  return (
    <Viz title="SQL JOIN visualizer" desc="Pick a join type: matching rows light up in both tables and the result is computed live.">
      <div className="controls" style={{ marginTop: 0 }}>{['INNER', 'LEFT', 'RIGHT', 'FULL', 'CROSS', 'ANTI'].map((t) => <button key={t} className={'btn small' + (type === t ? ' on' : '')} onClick={() => setType(t)}>{t === 'ANTI' ? 'LEFT anti-join' : t + ' JOIN'}</button>)}</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 220px', gap: 14, marginTop: 12 }}>
        <div className="stage"><Table title="employee" cols={['id', 'name', 'dept']} rows={EMP} hl={(e) => usedE(e)} /></div>
        <div className="stage"><Table title="department" cols={['id', 'name']} rows={DEPT} hl={(d) => usedD(d)} /></div>
        <div className="stage">
          <svg viewBox="0 0 200 130">
            <defs><clipPath id="cl"><circle cx="80" cy="65" r="50" /></clipPath></defs>
            <circle cx="80" cy="65" r="50" fill={['LEFT', 'FULL', 'ANTI', 'CROSS'].includes(type) ? '#7c5cff99' : 'transparent'} stroke="#7c5cff" strokeWidth="2" />
            <circle cx="120" cy="65" r="50" fill={['RIGHT', 'FULL', 'CROSS'].includes(type) ? '#00d4ff88' : 'transparent'} stroke="#00d4ff" strokeWidth="2" />
            <circle cx="120" cy="65" r="50" clipPath="url(#cl)" fill={type === 'ANTI' ? '#0a0e1e' : A || type === 'RIGHT' ? '#2ee59d' : 'transparent'} />
            <text x="45" y="125" fill="#c8bbff" fontSize="11">employee</text><text x="120" y="125" fill="#7ce7ff" fontSize="11">department</text>
          </svg>
        </div>
      </div>
      <div className="two-col" style={{ marginTop: 12 }}>
        <div className="code">{sql}</div>
        <div className="stage"><Table title={`result (${res.length} rows)`} cols={['e.name', 'd.name']} rows={res} /></div>
      </div>
      <Narration>{rich(note)}</Narration>
    </Viz>
  )
}

/* ============ Window functions ============ */
const SAL = [{ name: 'Ankit', dept: 'Backend', sal: 90 }, { name: 'Ravi', dept: 'Backend', sal: 120 }, { name: 'Meera', dept: 'Backend', sal: 90 }, { name: 'Dev', dept: 'Backend', sal: 70 }, { name: 'Neha', dept: 'QA', sal: 80 }, { name: 'Sam', dept: 'QA', sal: 80 }, { name: 'Ira', dept: 'QA', sal: 60 }]
export function WindowFns() {
  const [fn, setFn] = useState('DENSE_RANK')
  const [part, setPart] = useState(true)
  const rows = useMemo(() => {
    const sorted = [...SAL].sort((a, b) => (part ? a.dept.localeCompare(b.dept) : 0) || b.sal - a.sal)
    let prevKey = null, rn = 0, rk = 0, dr = 0, prevSal = null, run = 0, prevRow = null
    return sorted.map((r) => {
      const key = part ? r.dept : 'all'
      if (key !== prevKey) { rn = 0; rk = 0; dr = 0; prevSal = null; run = 0; prevRow = null }
      rn++
      if (r.sal !== prevSal) { rk = rn; dr++ }
      run += r.sal
      const out = { ...r, ROW_NUMBER: rn, RANK: rk, DENSE_RANK: dr, 'LAG(sal)': prevRow ? prevRow.sal : null, 'running SUM': run }
      prevKey = key; prevSal = r.sal; prevRow = r
      return out
    })
  }, [part])
  const s = useStepper(rows.length, { ms: 900 })
  const notes = { ROW_NUMBER: 'Unique sequential number — ties get different numbers (90, 90 → 2, 3). Use for "top 1 per group" or deduplication.', RANK: 'Ties share a rank and the next rank is **skipped** (90, 90 → 2, 2, then 4).', DENSE_RANK: 'Ties share a rank with **no gaps** (2, 2, then 3). Use for "Nth highest salary".', 'LAG(sal)': 'Value from the **previous row** in the window (LEAD = next row). Great for differences between consecutive rows.', 'running SUM': '`SUM(sal) OVER (PARTITION BY … ORDER BY sal DESC)` gives a running total.' }
  return (
    <Viz title="Window functions: ROW_NUMBER vs RANK vs DENSE_RANK" desc="Window functions compute a value for each row using its 'window' of related rows, without collapsing rows like GROUP BY.">
      <div className="controls" style={{ marginTop: 0 }}>
        {Object.keys(notes).map((f) => <button key={f} className={'btn small' + (fn === f ? ' on' : '')} onClick={() => setFn(f)}>{f}</button>)}
        <button className={'btn small' + (part ? ' on' : '')} onClick={() => { setPart((p) => !p); s.reset() }}>PARTITION BY dept</button>
      </div>
      <div className="code" style={{ marginTop: 10 }}>{`SELECT name, dept, salary,\n       ${fn === 'running SUM' ? 'SUM(salary)' : fn === 'LAG(sal)' ? 'LAG(salary)' : fn + '()'} OVER (${part ? 'PARTITION BY dept ' : ''}ORDER BY salary DESC) AS result\nFROM employee;`}</div>
      <div className="stage" style={{ marginTop: 10 }}>
        <table className="ref">
          <thead><tr><th>name</th><th>dept</th><th>salary</th><th style={{ color: '#00d4ff' }}>{fn}</th></tr></thead>
          <tbody>{rows.map((r, k) => <tr key={r.name} style={{ opacity: k <= s.i ? 1 : 0.3, background: k === s.i ? '#7c5cff22' : undefined, borderTop: k > 0 && part && rows[k - 1].dept !== r.dept ? '2px solid #7c5cff' : undefined }}><td>{r.name}</td><td>{r.dept}</td><td className="mono">{r.sal}k</td><td className="mono" style={{ color: '#00d4ff', fontWeight: 800 }}>{k <= s.i ? (r[fn] ?? 'NULL') : ''}</td></tr>)}</tbody>
        </table>
      </div>
      <Narration>{rich(notes[fn] + (fn === 'DENSE_RANK' ? ' 2nd highest per dept: `WHERE dr = 2` in an outer query / CTE.' : ''))}</Narration>
      <StepControls s={s} count={rows.length} />
    </Viz>
  )
}

/* ============ SQL logical order ============ */
export function SqlOrder() {
  return <PipelineViz title="Logical execution order of a SQL query" desc="You write SELECT first, but the database evaluates it in a different order — this explains why you can't use a SELECT alias in WHERE." perRow={4}
    code={'SELECT   dept, COUNT(*) AS cnt      -- 5\nFROM     employee e                 -- 1\nJOIN     department d ON …          -- 1\nWHERE    e.active = 1               -- 2\nGROUP BY dept                       -- 3\nHAVING   COUNT(*) > 2               -- 4\nORDER BY cnt DESC                   -- 7  (alias allowed!)\nLIMIT    3;                         -- 8'}
    stages={[{ name: 'FROM / JOIN', icon: '1️⃣', sub: '10,000 rows' }, { name: 'WHERE', icon: '2️⃣', sub: '6,200 rows' }, { name: 'GROUP BY', icon: '3️⃣', sub: '12 groups' }, { name: 'HAVING', icon: '4️⃣', sub: '7 groups' }, { name: 'SELECT', icon: '5️⃣', sub: 'compute cnt' }, { name: 'DISTINCT', icon: '6️⃣' }, { name: 'ORDER BY', icon: '7️⃣' }, { name: 'LIMIT', icon: '8️⃣', sub: '3 rows', color: '#2ee59d' }]}
    steps={[
      { at: 0, note: '**FROM + JOIN** build the working set first (indexes on join columns matter here).' },
      { at: 1, note: '**WHERE** filters individual rows — before grouping, so it cannot use aggregates like COUNT(*) and cannot see SELECT aliases (they don’t exist yet).' },
      { at: 2, note: '**GROUP BY** collapses rows into groups.' },
      { at: 3, note: '**HAVING** filters groups — this is where aggregate conditions go.' },
      { at: 4, note: '**SELECT** computes expressions and aliases (cnt) and window functions.' },
      { at: 5, note: '**DISTINCT** removes duplicate result rows.' },
      { at: 6, note: '**ORDER BY** runs after SELECT, so it CAN use the alias `cnt`.' },
      { at: 7, note: '**LIMIT/OFFSET** last. (The optimizer may physically reorder work, but the result must equal this logical order.)' },
    ]} />
}

/* ============ B+ tree ============ */
const ORDER = 4 // max children; max keys = 3
function bptInsert(root, key, log) {
  const path = []
  let node = root
  while (!node.leaf) { path.push(node); let i = node.keys.findIndex((k) => key < k); if (i === -1) i = node.keys.length; node = node.children[i] }
  if (node.keys.includes(key)) { log.push(`${key} already exists`); return root }
  node.keys.push(key); node.keys.sort((a, b) => a - b)
  log.push(`Walk root → leaf (${path.length + 1} node reads) and insert **${key}** into the sorted leaf.`)
  let child = node
  while (child.keys.length >= ORDER) {
    const mid = Math.floor(child.keys.length / 2)
    let sibling, up
    if (child.leaf) {
      sibling = { leaf: true, keys: child.keys.slice(mid), id: Math.random() }
      child.keys = child.keys.slice(0, mid)
      sibling.next = child.next; child.next = sibling
      up = sibling.keys[0]
      log.push(`Leaf overflow (4 keys > 3) → **split**; ${up} is **copied** up to the parent (leaves keep all data and stay linked →→).`)
    } else {
      up = child.keys[mid]
      sibling = { leaf: false, keys: child.keys.slice(mid + 1), children: child.children.slice(mid + 1), id: Math.random() }
      child.keys = child.keys.slice(0, mid); child.children = child.children.slice(0, mid + 1)
      log.push(`Internal node overflow → split; ${up} **moves** up.`)
    }
    const parent = path.pop()
    if (!parent) { log.push('Root split → **tree grows one level taller** (B+ trees grow from the top, so all leaves stay at the same depth).'); return { leaf: false, keys: [up], children: [child, sibling], id: Math.random() } }
    const i = parent.children.indexOf(child)
    parent.keys.splice(i, 0, up); parent.children.splice(i + 1, 0, sibling)
    child = parent
  }
  return root
}
function layout(root) {
  const levels = []
  const walk = (n, d) => { (levels[d] ||= []).push(n); if (!n.leaf) n.children.forEach((c) => walk(c, d + 1)) }
  walk(root, 0)
  const pos = new Map()
  const leaves = levels[levels.length - 1]
  const nw = (n) => n.keys.length * 34 + 16
  const total = leaves.reduce((a, n) => a + nw(n) + 18, 0)
  let x = Math.max(10, (900 - total) / 2)
  leaves.forEach((n) => { pos.set(n, { x, y: 30 + (levels.length - 1) * 90, w: nw(n) }); x += nw(n) + 18 })
  for (let d = levels.length - 2; d >= 0; d--) levels[d].forEach((n) => {
    const a = pos.get(n.children[0]), b = pos.get(n.children[n.children.length - 1])
    const w = nw(n); pos.set(n, { x: (a.x + b.x + b.w) / 2 - w / 2, y: 30 + d * 90, w })
  })
  return { levels, pos, width: Math.max(900, x + 10) }
}
export function BPlusTree() {
  const [root, setRoot] = useState({ leaf: true, keys: [], id: 1 })
  const [log, setLog] = useState(['Insert keys to build a B+ tree index of order 4 (max 3 keys per node). InnoDB pages hold hundreds of keys, so real trees are only 3–4 levels deep even for millions of rows.'])
  const [val, setVal] = useState(42)
  const [path, setPath] = useState([])
  const rootRef = useRef(root)
  const ins = (k) => { const c = structuredClone(rootRef.current); const l = []; const nr = bptInsert(c, k, l); rootRef.current = nr; setRoot(nr); setLog((o) => [...l.reverse(), ...o].slice(0, 30)); setPath([]) }
  const search = (k) => {
    const p = []; let n = root
    while (n) { p.push(n.id); if (n.leaf) break; let i = n.keys.findIndex((x) => k < x); if (i === -1) i = n.keys.length; n = n.children[i] }
    const found = n && n.keys.includes(k)
    setPath(p); setLog((o) => [`Search ${k}: ${p.length} node reads (= tree height) → ${found ? '**found** ✔' : 'not found'}. Range query "> ${k}" would continue along the linked leaves.`, ...o])
  }
  const { levels, pos, width } = layout(root)
  const H = levels.length * 90 + 30
  return (
    <Viz title="B+ Tree index — how MySQL finds rows in O(log n)" desc="Insert keys and watch leaves split and the tree grow. Internal nodes only guide the search; all keys live in linked leaves (fast range scans).">
      <div className="controls" style={{ marginTop: 0 }}>
        <input className="input" type="number" value={val} onChange={(e) => setVal(+e.target.value)} style={{ width: 90 }} />
        <button className="btn small primary" onClick={() => ins(val)}>INSERT</button>
        <button className="btn small" onClick={() => search(val)}>🔍 SEARCH</button>
        <button className="btn small" onClick={() => ins(1 + Math.floor(Math.random() * 99))}>Random key</button>
        <button className="btn small" onClick={() => { const ks = [10, 20, 30, 40, 50, 60, 70, 80, 90, 25, 35, 45, 55, 65]; ks.forEach((k, i) => setTimeout(() => ins(k), i * 350)) }}>Insert 14 keys (animated)</button>
        <span className="spacer" />
        <button className="btn small ghost" onClick={() => { rootRef.current = { leaf: true, keys: [], id: 1 }; setRoot(rootRef.current); setPath([]) }}>⟲ Reset</button>
      </div>
      <div className="stage" style={{ marginTop: 10 }}>
        <svg viewBox={`0 0 ${width} ${H}`} style={{ minWidth: 700 }}>
          {levels.flat().filter((n) => !n.leaf).flatMap((n) => n.children.map((c, k) => { const a = pos.get(n), b = pos.get(c); return <line key={n.id + '-' + k} x1={a.x + 8 + (k * (a.w - 16)) / Math.max(1, n.children.length - 1)} y1={a.y + 34} x2={b.x + b.w / 2} y2={b.y} stroke={path.includes(n.id) && path.includes(c.id) ? '#00d4ff' : '#39427a'} strokeWidth={path.includes(c.id) ? 3 : 1.5} /> }))}
          {levels[levels.length - 1].slice(0, -1).map((n, k) => { const a = pos.get(n), b = pos.get(levels[levels.length - 1][k + 1]); return <line key={'nx' + k} x1={a.x + a.w} y1={a.y + 17} x2={b.x} y2={b.y + 17} stroke="#2ee59d" strokeDasharray="4 3" /> })}
          {levels.flat().map((n) => { const p = pos.get(n); const on = path.includes(n.id); return (
            <g key={n.id}>
              <rect x={p.x} y={p.y} width={p.w} height={34} rx={8} fill={on ? '#00d4ff33' : n.leaf ? '#2ee59d14' : '#7c5cff22'} stroke={on ? '#00d4ff' : n.leaf ? '#2ee59d' : '#7c5cff'} strokeWidth={on ? 2.5 : 1.3} />
              {n.keys.map((k, i) => <text key={k} x={p.x + 8 + i * 34 + 17} y={p.y + 22} textAnchor="middle" fill={on && k === val ? '#ffb547' : '#fff'} fontWeight="800" fontSize={13} fontFamily="JetBrains Mono, monospace">{k}</text>)}
            </g>) })}
        </svg>
        <div className="legend"><span style={{ '--c': '#7c5cff' }}>internal node (keys only)</span><span style={{ '--c': '#2ee59d' }}>leaf (keys + row data / PK) linked → for range scans</span><span style={{ '--c': '#00d4ff' }}>search path</span></div>
      </div>
      <Narration>{rich(log[0])}</Narration>
      <div className="log" style={{ marginTop: 8 }}>{log.slice(1, 10).map((l, k) => <div key={k}>{l.replace(/\*\*/g, '')}</div>)}</div>
    </Viz>
  )
}

/* ============ Isolation levels ============ */
const LEVELS = ['READ UNCOMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE']
const SCN = {
  dirty: { title: 'Dirty read', steps: [
    ['T1', 'BEGIN', () => ''], ['T2', 'BEGIN', () => ''],
    ['T2', "UPDATE account SET balance = 500 WHERE id = 1;  -- not committed", () => 'row changed (uncommitted)'],
    ['T1', 'SELECT balance FROM account WHERE id = 1;', (l) => (l === 0 ? '500  ⚠️ DIRTY READ (uncommitted data!)' : '1000  ✔ sees last committed value')],
    ['T2', 'ROLLBACK;', () => 'change undone'],
    ['T1', 'COMMIT;', (l) => (l === 0 ? 'T1 acted on a value (500) that never existed!' : 'consistent')],
  ] },
  nonrep: { title: 'Non-repeatable read', steps: [
    ['T1', 'BEGIN', () => ''], ['T1', 'SELECT balance FROM account WHERE id = 1;', () => '1000'], ['T2', 'BEGIN', () => ''],
    ['T2', 'UPDATE account SET balance = 500 WHERE id = 1;', (l) => (l === 3 ? '⏳ BLOCKED — T1 holds a shared lock (SERIALIZABLE turns plain SELECTs into locking reads)' : 'ok')],
    ['T2', 'COMMIT;', (l) => (l === 3 ? '(still waiting for T1)' : 'committed')],
    ['T1', 'SELECT balance FROM account WHERE id = 1;', (l) => (l <= 1 ? '500  ⚠️ NON-REPEATABLE READ (value changed inside my transaction)' : '1000  ✔ same as before (MVCC snapshot / lock)')],
    ['T1', 'COMMIT;', (l) => (l === 3 ? 'T2 now proceeds' : '')],
  ] },
  phantom: { title: 'Phantom read', steps: [
    ['T1', 'BEGIN', () => ''], ['T1', 'SELECT COUNT(*) FROM account WHERE balance > 100;', () => '2 rows'], ['T2', 'BEGIN', () => ''],
    ['T2', "INSERT INTO account VALUES (3, 'Ravi', 700);", (l) => (l === 3 ? '⏳ BLOCKED by next-key/gap lock' : 'ok')],
    ['T2', 'COMMIT;', (l) => (l === 3 ? '(waiting)' : 'committed')],
    ['T1', 'SELECT COUNT(*) FROM account WHERE balance > 100;', (l) => (l <= 1 ? '3 rows  ⚠️ PHANTOM (a new row appeared)' : '2 rows  ✔ (InnoDB REPEATABLE READ uses a consistent snapshot)')],
    ['T1', 'COMMIT;', () => ''],
  ] },
}
export function IsolationLevels() {
  const [scn, setScn] = useState('dirty')
  const [lvl, setLvl] = useState(0)
  const steps = SCN[scn].steps
  const s = useStepper(steps.length, { ms: 1600 })
  const notes = ['**READ UNCOMMITTED**: reads may see other transactions’ uncommitted changes. Almost never used.', '**READ COMMITTED**: each statement sees data committed before it started → no dirty reads, but values can change between two reads. Default in PostgreSQL/Oracle.', '**REPEATABLE READ** (MySQL InnoDB default): the whole transaction reads from one **MVCC snapshot** taken at the first read; locking reads use next-key locks → no dirty, no non-repeatable and (for plain reads) no phantoms.', '**SERIALIZABLE**: transactions behave as if run one at a time; InnoDB makes plain SELECTs take shared locks, so conflicting writers **wait**. Safest, slowest.']
  return (
    <Viz title="Transaction isolation levels simulator" desc="Two transactions run concurrently. Choose an anomaly and an isolation level and see what T1 reads.">
      <div className="controls" style={{ marginTop: 0 }}>{Object.entries(SCN).map(([k, v]) => <button key={k} className={'btn small' + (scn === k ? ' on' : '')} onClick={() => { setScn(k); s.reset() }}>{v.title}</button>)}</div>
      <div className="controls">{LEVELS.map((l, k) => <button key={l} className={'btn small' + (lvl === k ? ' on' : '')} onClick={() => setLvl(k)}>{l}</button>)}</div>
      <div className="stage" style={{ marginTop: 10 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontWeight: 800, marginBottom: 6 }}><div style={{ color: '#c8bbff' }}>Transaction T1</div><div style={{ color: '#7ce7ff' }}>Transaction T2</div></div>
        {steps.map(([who, sql, res], k) => {
          const r = res(lvl)
          const cell = <div className="fade-in" style={{ padding: 9, borderRadius: 10, background: k === s.i ? '#7c5cff22' : '#0b1026', border: '1px solid ' + (k === s.i ? '#7c5cff' : '#232b55') }}><div className="mono" style={{ fontSize: 12 }}>{sql}</div>{r && <div style={{ fontSize: 12.5, marginTop: 4, fontWeight: 700 }} className={r.includes('⚠️') ? 'bad' : r.includes('✔') ? 'ok' : r.includes('⏳') ? 'warn' : ''}>→ {r}</div>}</div>
          return <div key={k} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 6, opacity: k <= s.i ? 1 : 0.15 }}>{who === 'T1' ? cell : <div />}{who === 'T2' ? cell : <div />}</div>
        })}
      </div>
      <div style={{ overflowX: 'auto', marginTop: 10 }}>
        <table className="ref"><thead><tr><th>Level</th><th>Dirty read</th><th>Non-repeatable</th><th>Phantom</th></tr></thead>
          <tbody>{LEVELS.map((l, k) => <tr key={l} style={{ background: k === lvl ? '#7c5cff22' : undefined }}><td><b>{l}</b>{k === 2 && <span className="pill" style={{ marginLeft: 6 }}>MySQL default</span>}</td><td>{k < 1 ? '⚠️ possible' : '✔ prevented'}</td><td>{k < 2 ? '⚠️ possible' : '✔ prevented'}</td><td>{k < 2 ? '⚠️ possible' : k === 2 ? '✔ mostly (InnoDB)' : '✔ prevented'}</td></tr>)}</tbody></table>
      </div>
      <Narration>{rich(notes[lvl])}</Narration>
      <StepControls s={s} count={steps.length} />
    </Viz>
  )
}

/* ============ Composite index / leftmost prefix ============ */
const IDX_ROWS = (() => { const d = ['HR', 'IT', 'OPS']; const st = ['CLOSED', 'OPEN']; const r = []; let id = 1; d.forEach((a) => st.forEach((b) => [3, 9, 14, 21].forEach((c) => r.push({ id: id++, dept: a, status: b, day: c })))); return r })()
export function IndexLab() {
  const [w, setW] = useState({ dept: true, status: true, day: false, fn: false })
  const cols = ['dept', 'status', 'day']
  let used = [], stopReason = ''
  for (const c of cols) {
    const present = w[c] && !(c === 'day' && w.fn)
    if (!present) { stopReason = c === 'day' && w.fn && w.day ? 'DATE()/function on created_at hides the column from the index' : `\`${c}\` not in WHERE → index can’t skip to later columns`; break }
    used.push(c)
    if (c === 'day') break // range ends usage
  }
  const match = (r) => (!w.dept || r.dept === 'IT') && (!w.status || r.status === 'OPEN') && (!w.day || r.day > 10)
  const inRange = (r) => used.every((c) => (c === 'dept' ? r.dept === 'IT' : c === 'status' ? r.status === 'OPEN' : r.day > 10))
  const scanned = used.length ? IDX_ROWS.filter(inRange) : IDX_ROWS
  const type = !used.length ? 'ALL' : used.includes('day') ? 'range' : 'ref'
  const conds = [w.dept && "dept = 'IT'", w.status && "status = 'OPEN'", w.day && (w.fn ? 'DATE(created_at) > …' : 'created_at > …')].filter(Boolean)
  return (
    <Viz title="Composite index & the leftmost-prefix rule" desc="Table has INDEX idx_dept_status_created (dept, status, created_at). Toggle WHERE conditions and see whether MySQL can use the index and how many index entries it reads.">
      <div className="controls" style={{ marginTop: 0 }}>
        {[['dept', "dept = 'IT'"], ['status', "status = 'OPEN'"], ['day', 'created_at > X (range)'], ['fn', 'wrap in DATE()']].map(([k, l]) => <label key={k} className={'btn small' + (w[k] ? ' on' : '')}><input type="checkbox" checked={w[k]} onChange={(e) => setW((o) => ({ ...o, [k]: e.target.checked }))} style={{ display: 'none' }} />{l}</label>)}
      </div>
      <div className="code" style={{ marginTop: 10 }}>{`SELECT * FROM ticket\nWHERE ${conds.join('\n  AND ') || '1=1'};\n\nEXPLAIN → type: ${type}   key: ${used.length ? 'idx_dept_status_created' : 'NULL'}   key columns used: ${used.join(', ') || 'none'}   rows: ${scanned.length}`}</div>
      <div className="stage" style={{ marginTop: 10 }}>
        <b>Index entries (sorted by dept, then status, then created_at)</b>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 5, marginTop: 8 }}>
          {IDX_ROWS.map((r) => { const sc = scanned.includes(r); const m = match(r); return <div key={r.id} style={{ fontSize: 11, padding: 6, borderRadius: 8, fontFamily: 'JetBrains Mono, monospace', border: '1px solid ' + (m ? '#2ee59d' : sc ? '#ffb547' : '#232b55'), background: m ? '#2ee59d22' : sc ? '#ffb54718' : 'transparent' }}>{r.dept}|{r.status}|d{r.day}</div> })}
        </div>
        <div className="legend"><span style={{ '--c': '#ffb547' }}>read by MySQL</span><span style={{ '--c': '#2ee59d' }}>matches all conditions</span></div>
      </div>
      <Narration>{rich(used.length ? `Index used for **${used.join(' → ')}** (${type === 'range' ? 'range scan on a contiguous slice' : 'equality lookup'}). ${used.length < conds.length ? 'Remaining conditions are filtered row by row after reading. ' : ''}${stopReason ? 'Stopped because: ' + stopReason + '.' : ''} Rule: equality columns first, the range column last — a range stops the use of any columns after it.` : `❌ **Full table scan** (type ALL): ${stopReason}. The index is sorted by dept first, so without dept the matching rows are scattered everywhere. Fix: add dept to the query or create an index that starts with the column you filter on.`)}</Narration>
    </Viz>
  )
}
