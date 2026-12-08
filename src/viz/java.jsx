import { useState, useMemo } from 'react'
import { Viz, Narration, StepControls, useStepper, rich, Arrow, Box, SequenceViz, PipelineViz, PALETTE } from '../components/engine.jsx'

/* ============ shared: code panel with highlighted line ============ */
export function CodePanel({ lines, hl = [], style }) {
  const set = new Set(Array.isArray(hl) ? hl : [hl])
  return (
    <div className="code" style={style}>
      {lines.map((l, k) => (
        <div key={k} className={set.has(k + 1) ? 'hl' : ''}><span style={{ color: '#4d5785', userSelect: 'none' }}>{String(k + 1).padStart(2, ' ')}  </span>{l || ' '}</div>
      ))}
    </div>
  )
}

/* ============ shared: memory scene (stack frames + heap objects) ============ */
function MemoryScene({ frames, heap }) {
  const W = 900, H = 380
  const objPos = {}
  heap.forEach((o, k) => {
    const col = k % 2, row = Math.floor(k / 2)
    objPos[o.id] = { x: 520 + col * 190, y: 50 + row * 105 }
  })
  const varRows = []
  let y = H - 20
  frames.forEach((f) => {
    const h = 34 + f.vars.length * 30
    y -= h + 10
    varRows.push({ ...f, y, h })
  })
  return (
    <svg viewBox={`0 0 ${W} ${H}`}>
      <text x={20} y={24} fill="#8f98c2" fontWeight="800" fontSize={13}>STACK (per thread)</text>
      <text x={520} y={24} fill="#8f98c2" fontWeight="800" fontSize={13}>HEAP (shared)</text>
      {heap.some((o) => o.pool) && <rect x={505} y={34} width={385} height={H - 44} rx={14} fill="none" stroke="#2b3566" strokeDasharray="5 6" />}
      <line x1={470} y1={10} x2={470} y2={H - 10} stroke="#232b55" />
      {varRows.map((f, fk) => (
        <g key={fk}>
          <rect x={20} y={f.y} width={360} height={f.h} rx={12} fill={f.active ? '#7c5cff22' : '#111733'} stroke={f.active ? '#7c5cff' : '#2b3566'} strokeWidth={f.active ? 2 : 1} />
          <text x={34} y={f.y + 22} fill="#b9a8ff" fontWeight="800" fontSize={13}>frame: {f.name}()</text>
          {f.vars.map((v, k) => {
            const vy = f.y + 36 + k * 30
            return (
              <g key={v.n}>
                <rect x={34} y={vy} width={330} height={24} rx={6} fill={v.changed ? '#ffb54733' : '#0b1026'} stroke={v.changed ? '#ffb547' : '#232b55'} />
                <text x={44} y={vy + 16} fill="#e8ecff" fontSize={12.5} fontFamily="JetBrains Mono, monospace">{v.t} {v.n} =</text>
                <text x={250} y={vy + 16} fill={v.ref ? '#00d4ff' : '#2ee59d'} fontSize={12.5} fontFamily="JetBrains Mono, monospace" fontWeight="700">{v.ref ? '→ @' + v.ref : v.v}</text>
                {v.ref && objPos[v.ref] && <Arrow x1={364} y1={vy + 12} x2={objPos[v.ref].x - 4} y2={objPos[v.ref].y + 30} color={v.changed ? '#ffb547' : '#00d4ff'} animate={v.changed} id={'mr' + fk + k + (v.changed ? 'c' : '')} />}
              </g>
            )
          })}
        </g>
      ))}
      {heap.map((o) => {
        const p = objPos[o.id]
        return (
          <g key={o.id} opacity={o.garbage ? 0.35 : 1}>
            <rect x={p.x} y={p.y} width={170} height={70} rx={12} fill={o.pool ? '#2ee59d1c' : '#00d4ff14'} stroke={o.garbage ? '#ff5c7a' : o.pool ? '#2ee59d' : '#00d4ff'} strokeWidth={o.changed ? 3 : 1.4} />
            <text x={p.x + 10} y={p.y + 20} fill="#8f98c2" fontSize={11.5}>@{o.id} {o.pool ? '· String Pool' : ''}{o.garbage ? ' · garbage' : ''}</text>
            <text x={p.x + 10} y={p.y + 42} fill="#fff" fontSize={14} fontWeight="800">{o.label}</text>
            {o.fields && <text x={p.x + 10} y={p.y + 60} fill="#ffb547" fontSize={12} fontFamily="JetBrains Mono, monospace">{o.fields}</text>}
          </g>
        )
      })}
    </svg>
  )
}

/* ============ 1. Stack vs Heap / pass-by-value ============ */
const SH_CODE = ['class Emp { String name; }', '', 'void main() {', '  int x = 10;', '  Emp e = new Emp();', '  e.name = "Ravi";', '  change(e, x);', '  print(e.name + " " + x); // Amit 10', '}', '', 'void change(Emp p, int y) {', '  p.name = "Amit";   // same object!', '  y = 99;            // only local copy', '  p = new Emp();     // p now points elsewhere', '  p.name = "New";', '}']
const SH_STEPS = [
  { l: 3, note: '`main()` starts → the JVM pushes a **stack frame** for main onto this thread’s stack.', f: [{ name: 'main', active: 1, vars: [] }], h: [] },
  { l: 4, note: '`int x = 10` → primitives live **directly inside the stack frame** (the value itself, not a pointer).', f: [{ name: 'main', active: 1, vars: [{ t: 'int', n: 'x', v: '10', changed: 1 }] }], h: [] },
  { l: 5, note: '`new Emp()` creates an object on the **heap**. Variable `e` on the stack only stores its **reference** (address).', f: [{ name: 'main', active: 1, vars: [{ t: 'int', n: 'x', v: '10' }, { t: 'Emp', n: 'e', ref: 'A1', changed: 1 }] }], h: [{ id: 'A1', label: 'Emp', fields: 'name = null', changed: 1 }] },
  { l: 6, note: 'Setting a field changes the **object on the heap**.', f: [{ name: 'main', active: 1, vars: [{ t: 'int', n: 'x', v: '10' }, { t: 'Emp', n: 'e', ref: 'A1' }] }], h: [{ id: 'A1', label: 'Emp', fields: 'name = "Ravi"', changed: 1 }] },
  { l: 7, note: 'Calling `change(e, x)` pushes a **new frame**. Java is **pass-by-value**: `p` gets a COPY of the reference (same address A1), `y` gets a COPY of 10.', f: [{ name: 'main', vars: [{ t: 'int', n: 'x', v: '10' }, { t: 'Emp', n: 'e', ref: 'A1' }] }, { name: 'change', active: 1, vars: [{ t: 'Emp', n: 'p', ref: 'A1', changed: 1 }, { t: 'int', n: 'y', v: '10', changed: 1 }] }], h: [{ id: 'A1', label: 'Emp', fields: 'name = "Ravi"' }] },
  { l: 12, note: 'Both `e` and `p` point to the SAME object, so `p.name = "Amit"` is visible to main as well.', f: [{ name: 'main', vars: [{ t: 'int', n: 'x', v: '10' }, { t: 'Emp', n: 'e', ref: 'A1' }] }, { name: 'change', active: 1, vars: [{ t: 'Emp', n: 'p', ref: 'A1' }, { t: 'int', n: 'y', v: '10' }] }], h: [{ id: 'A1', label: 'Emp', fields: 'name = "Amit"', changed: 1 }] },
  { l: 13, note: '`y = 99` only changes the **local copy** in change()’s frame. main’s `x` stays 10.', f: [{ name: 'main', vars: [{ t: 'int', n: 'x', v: '10' }, { t: 'Emp', n: 'e', ref: 'A1' }] }, { name: 'change', active: 1, vars: [{ t: 'Emp', n: 'p', ref: 'A1' }, { t: 'int', n: 'y', v: '99', changed: 1 }] }], h: [{ id: 'A1', label: 'Emp', fields: 'name = "Amit"' }] },
  { l: 14, note: 'Re-assigning `p` makes the LOCAL copy point to a new object B2. main’s `e` still points to A1 — that’s why Java is not pass-by-reference.', f: [{ name: 'main', vars: [{ t: 'int', n: 'x', v: '10' }, { t: 'Emp', n: 'e', ref: 'A1' }] }, { name: 'change', active: 1, vars: [{ t: 'Emp', n: 'p', ref: 'B2', changed: 1 }, { t: 'int', n: 'y', v: '99' }] }], h: [{ id: 'A1', label: 'Emp', fields: 'name = "Amit"' }, { id: 'B2', label: 'Emp', fields: 'name = null', changed: 1 }] },
  { l: 15, note: 'Changing B2 does not affect main at all.', f: [{ name: 'main', vars: [{ t: 'int', n: 'x', v: '10' }, { t: 'Emp', n: 'e', ref: 'A1' }] }, { name: 'change', active: 1, vars: [{ t: 'Emp', n: 'p', ref: 'B2' }, { t: 'int', n: 'y', v: '99' }] }], h: [{ id: 'A1', label: 'Emp', fields: 'name = "Amit"' }, { id: 'B2', label: 'Emp', fields: 'name = "New"', changed: 1 }] },
  { l: 8, note: 'change() returns → its frame is **popped** (automatic cleanup). B2 has no references left → it is now **garbage** for the GC. Output: **Amit 10**.', f: [{ name: 'main', active: 1, vars: [{ t: 'int', n: 'x', v: '10' }, { t: 'Emp', n: 'e', ref: 'A1' }] }], h: [{ id: 'A1', label: 'Emp', fields: 'name = "Amit"' }, { id: 'B2', label: 'Emp', fields: 'name = "New"', garbage: 1 }] },
]
export function StackHeap() {
  const s = useStepper(SH_STEPS.length, { ms: 2600 })
  const st = SH_STEPS[s.i]
  return (
    <Viz title="Stack vs Heap & why Java is pass-by-value" desc="Primitives and references live in stack frames; objects live on the heap. Watch what really gets copied when you call a method.">
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px,1fr) 2fr', gap: 14 }}>
        <CodePanel lines={SH_CODE} hl={st.l} />
        <div className="stage"><MemoryScene frames={st.f} heap={st.h} /></div>
      </div>
      <Narration>{rich(st.note)}</Narration>
      <StepControls s={s} count={SH_STEPS.length} />
    </Viz>
  )
}

/* ============ 2. String pool ============ */
const SP_STEPS = [
  { code: 'String a = "java";', note: 'A **literal** goes to the **String Pool** (inside the heap). JVM checks the pool: not there → create it once.', vars: [['a', 'P1']], heap: [{ id: 'P1', label: '"java"', pool: 1, changed: 1 }] },
  { code: 'String b = "java";', note: 'Same literal → JVM **reuses** the pooled object. No new object is created. `a` and `b` hold the same reference.', vars: [['a', 'P1'], ['b', 'P1', 1]], heap: [{ id: 'P1', label: '"java"', pool: 1 }] },
  { code: 'a == b   // true', note: '`==` compares **references**. Both point to P1 → **true**.', vars: [['a', 'P1'], ['b', 'P1']], heap: [{ id: 'P1', label: '"java"', pool: 1, changed: 1 }], res: 'true' },
  { code: 'String c = new String("java");', note: '`new` ALWAYS creates a **new object on the heap** (outside the pool), even if the text already exists.', vars: [['a', 'P1'], ['b', 'P1'], ['c', 'H2', 1]], heap: [{ id: 'P1', label: '"java"', pool: 1 }, { id: 'H2', label: '"java"', changed: 1 }] },
  { code: 'a == c   // false', note: 'Different objects → `==` is **false**, even though the text is identical. This is the #1 String interview trap.', vars: [['a', 'P1'], ['b', 'P1'], ['c', 'H2']], heap: [{ id: 'P1', label: '"java"', pool: 1, changed: 1 }, { id: 'H2', label: '"java"', changed: 1 }], res: 'false' },
  { code: 'a.equals(c)  // true', note: '`.equals()` compares the **characters** → true. Always compare Strings with equals().', vars: [['a', 'P1'], ['b', 'P1'], ['c', 'H2']], heap: [{ id: 'P1', label: '"java"', pool: 1 }, { id: 'H2', label: '"java"' }], res: 'true' },
  { code: 'String d = c.intern();', note: '`intern()` returns the **pooled** copy of the text → d points to P1.', vars: [['a', 'P1'], ['b', 'P1'], ['c', 'H2'], ['d', 'P1', 1]], heap: [{ id: 'P1', label: '"java"', pool: 1, changed: 1 }, { id: 'H2', label: '"java"' }] },
  { code: 'a = a + "21";', note: 'Strings are **immutable**: concatenation creates a NEW object "java21"; `a` moves to it. The pooled "java" is untouched, so b and d are safe — this is why sharing is possible.', vars: [['a', 'H3', 1], ['b', 'P1'], ['c', 'H2'], ['d', 'P1']], heap: [{ id: 'P1', label: '"java"', pool: 1 }, { id: 'H2', label: '"java"' }, { id: 'H3', label: '"java21"', changed: 1 }] },
]
export function StringPool() {
  const s = useStepper(SP_STEPS.length, { ms: 2600 })
  const st = SP_STEPS[s.i]
  const frames = [{ name: 'main', active: 1, vars: st.vars.map(([n, ref, ch]) => ({ t: 'String', n, ref, changed: ch })) }]
  return (
    <Viz title="String Pool, == vs equals() and immutability" desc="Literals are interned in a shared pool; new String() is not. See exactly when two variables share one object.">
      <div className="code" style={{ fontSize: 16, marginBottom: 10 }}>{SP_STEPS.slice(0, s.i + 1).map((x, k) => <div key={k} className={k === s.i ? 'hl' : ''}>{x.code}{x.res && <span className={x.res === 'true' ? 'ok' : 'bad'}>   → {x.res}</span>}</div>)}</div>
      <div className="stage"><MemoryScene frames={frames} heap={st.heap} /></div>
      <Narration>{rich(st.note)}</Narration>
      <StepControls s={s} count={SP_STEPS.length} />
    </Viz>
  )
}

/* ============ 3. Dynamic dispatch ============ */
export function Dispatch() {
  return <PipelineViz title="Polymorphism: how the JVM picks the method at runtime" desc="Overloading is decided by the compiler; overriding is decided at runtime using the object's actual class (virtual method table)."
    perRow={3}
    stages={[{ name: 'Compiler check', sub: 'Does Animal have speak()?', icon: '🧾' }, { name: 'Bytecode', sub: 'invokevirtual Animal.speak', icon: '📦' }, { name: 'Runtime object', sub: 'heap object is a Dog', icon: '🐶' }, { name: 'vtable lookup', sub: 'Dog’s method table', icon: '📋', color: '#00d4ff' }, { name: 'Dog.speak()', sub: '"Woof!" runs', icon: '🔊', color: '#2ee59d' }, { name: 'JIT inlining', sub: 'hot call optimised', icon: '⚡', color: '#ffb547' }]}
    code={(i) => ['class Animal { void speak(){ print("..."); } }', 'class Dog extends Animal {', '  @Override void speak(){ print("Woof!"); }', '}', '', 'Animal a = new Dog();   // reference type: Animal', 'a.speak();              // prints Woof!', '', '// static methods are NOT overridden (hidden):', '// they are resolved by reference type at compile time'].map((l, k) => (k === [5, 6, 5, 2, 2, 6][i] ? '▶ ' : '  ') + l).join('\n')}
    steps={[
      { at: 0, note: 'At **compile time** javac only knows the reference type `Animal`. It checks that Animal declares `speak()` — otherwise compile error.' },
      { at: 1, note: 'The compiler emits `invokevirtual Animal.speak` — it does NOT hardcode which version runs.' },
      { at: 2, note: 'At **runtime** the JVM looks at the real object on the heap: it is a **Dog**.' },
      { at: 3, note: 'Each class has a **virtual method table (vtable)**. Dog’s table maps speak → Dog.speak because Dog overrides it.' },
      { at: 4, note: '**Dog.speak()** runs → "Woof!". This is **runtime polymorphism / dynamic method dispatch**.' },
      { at: 5, note: 'If this call is hot and only Dogs are seen, the **JIT** inlines it to skip the lookup (monomorphic call site optimisation).' },
    ]} />
}

/* ============ 4. Class loader delegation ============ */
export function ClassLoader() {
  return <SequenceViz title="Class Loader parent-delegation model" desc="A class loader first asks its parent. Only if no parent can load the class does it load it itself — so nobody can replace java.lang.String with a fake."
    actors={['Your code', 'App ClassLoader', 'Platform ClassLoader', 'Bootstrap ClassLoader']}
    messages={[
      { from: 'Your code', to: 'App ClassLoader', label: 'load com.app.Ticket', note: 'First use of `Ticket` → the **Application (System) ClassLoader** is asked to load it.' },
      { from: 'App ClassLoader', to: 'Platform ClassLoader', label: 'delegate to parent', note: 'Rule #1: **delegate to the parent first**.' },
      { from: 'Platform ClassLoader', to: 'Bootstrap ClassLoader', label: 'delegate to parent', note: 'Platform loader also delegates up to the **Bootstrap** loader (native code, loads java.base).' },
      { from: 'Bootstrap ClassLoader', to: 'Platform ClassLoader', label: 'not found', reply: 1, color: '#ff5c7a', note: 'Bootstrap only knows core JDK classes → **not found**.' },
      { from: 'Platform ClassLoader', to: 'App ClassLoader', label: 'not found', reply: 1, color: '#ff5c7a', note: 'Platform modules (java.sql, etc.) don’t have it either.' },
      { from: 'App ClassLoader', to: 'App ClassLoader', label: 'find on classpath → define', note: 'Now the App loader searches the **classpath/jar**, reads bytes, then **Linking** (verify → prepare → resolve) and **Initialization** (static blocks run).' },
      { from: 'App ClassLoader', to: 'Your code', label: 'Class<Ticket>', reply: 1, note: 'Class is ready; its metadata lives in **Metaspace**, cached for next time.' },
      { from: 'Your code', to: 'App ClassLoader', label: 'load java.lang.String', note: 'Now try a core class…' },
      { from: 'App ClassLoader', to: 'Bootstrap ClassLoader', label: 'delegate up the chain', note: 'Delegated up again…' },
      { from: 'Bootstrap ClassLoader', to: 'Your code', label: 'real java.lang.String ✔', reply: 1, note: 'Bootstrap finds it → the genuine JDK String is always used. A fake String.class on your classpath is ignored → **security**.' },
    ]} />
}

/* ============ 5. Generational GC simulator ============ */
let oid = 0
export function GcGenerations() {
  const CAP = { eden: 12, surv: 6, old: 18 }
  const THRESHOLD = 3
  const [st, setSt] = useState({ eden: [], s0: [], s1: [], old: [], from: 's0', minor: 0, full: 0, promoted: 0, freed: 0, note: 'Click **Allocate objects** to create objects, like a web request creating DTOs.' })
  const color = (o) => (o.dead ? '#3a3f5c' : o.long ? '#ffb547' : '#00d4ff')
  const minorGC = (s, prefix = '') => {
    const to = s.from === 's0' ? 's1' : 's0'
    const live = [...s.eden, ...s[s.from]].filter((o) => !o.dead).map((o) => ({ ...o, age: o.age + 1 }))
    const freed = s.eden.length + s[s.from].length - live.length
    let promote = live.filter((o) => o.age >= THRESHOLD)
    let stay = live.filter((o) => o.age < THRESHOLD)
    let early = 0
    if (stay.length > CAP.surv) { early = stay.length - CAP.surv; promote = [...promote, ...stay.slice(CAP.surv)]; stay = stay.slice(0, CAP.surv) }
    const old = [...s.old, ...promote]
    let note = prefix + `**Minor GC #${s.minor + 1}** (stop-the-world, but fast): only Young gen scanned. ${freed} dead objects freed instantly; ${live.length} survivors copied to **${to.toUpperCase()}** with age+1.`
    if (promote.length) note += ` ${promote.length} object(s) reached age ${THRESHOLD}${early ? ' or survivor overflowed' : ''} → **promoted to Old Gen**.`
    const ns = { ...s, eden: [], [s.from]: [], [to]: stay, from: to, old, minor: s.minor + 1, promoted: s.promoted + promote.length, freed: s.freed + freed, note }
    if (old.length > CAP.old) return fullGC(ns, note + ' Old Gen is now over capacity → ')
    return ns
  }
  const fullGC = (s, prefix = '') => {
    const before = s.old.length + s.eden.length + s.s0.length + s.s1.length
    const keep = (a) => a.filter((o) => !o.dead)
    let old = keep(s.old)
    const ns = { ...s, eden: keep(s.eden), s0: keep(s.s0), s1: keep(s.s1), old, full: s.full + 1 }
    const after = old.length + ns.eden.length + ns.s0.length + ns.s1.length
    let note = prefix + `**Full GC #${ns.full}**: whole heap marked from GC roots, swept & compacted. Freed ${before - after}. This pause is much longer.`
    if (old.length > CAP.old) { note += ' Still full after GC → 💥 **OutOfMemoryError: Java heap space** (a memory leak: long-lived objects never released).'; ns.old = old.slice(0, CAP.old) }
    return { ...ns, note, freed: s.freed + before - after }
  }
  const allocate = () => setSt((s) => {
    let cur = s
    const n = 4
    let prefix = ''
    if (cur.eden.length + n > CAP.eden) { cur = minorGC(cur, '**Eden is full** → allocation triggers '); prefix = cur.note + ' Then: ' }
    const objs = Array.from({ length: n }, () => ({ id: ++oid, age: 0, long: Math.random() < 0.25, dead: false }))
    return { ...cur, eden: [...cur.eden, ...objs], note: prefix + `Allocated ${n} objects in **Eden** (fast bump-the-pointer allocation). Orange = long-lived (e.g. cached data), blue = short-lived (request DTOs).` }
  })
  const finishRequest = () => setSt((s) => {
    const kill = (a) => a.map((o) => (o.long ? o : { ...o, dead: true }))
    return { ...s, eden: kill(s.eden), s0: kill(s.s0), s1: kill(s.s1), note: 'Request finished → short-lived objects are **unreachable from GC roots** (grey) — they are garbage, but memory is not freed until GC runs.' }
  })
  const dropLong = () => setSt((s) => ({ ...s, old: s.old.map((o) => (Math.random() < 0.5 ? { ...o, dead: true } : o)), note: 'Some long-lived objects in Old Gen became unreachable (e.g. cache entries evicted). Only a **Major/Full GC** can reclaim Old Gen.' }))
  const Region = ({ name, items, cap, w, hint, active }) => (
    <div style={{ flex: w, minWidth: 120, border: '1px solid ' + (active ? '#00d4ff' : '#2b3566'), borderRadius: 12, padding: 10, background: '#0b1026' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 800, color: '#b9a8ff' }}><span>{name}</span><span style={{ color: '#8f98c2' }}>{items.length}/{cap}</span></div>
      <div style={{ fontSize: 11, color: '#8f98c2', margin: '2px 0 8px' }}>{hint}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {items.map((o) => <div key={o.id} className="fade-in" title={`obj #${o.id} age ${o.age}`} style={{ width: 30, height: 30, borderRadius: 8, background: color(o), opacity: o.dead ? 0.5 : 1, display: 'grid', placeItems: 'center', fontSize: 10, color: '#000', fontWeight: 800, boxShadow: o.dead ? 'none' : `0 0 8px ${color(o)}` }}>{o.dead ? '✕' : o.age}</div>)}
        {Array.from({ length: Math.max(0, cap - items.length) }).map((_, k) => <div key={'e' + k} style={{ width: 30, height: 30, borderRadius: 8, border: '1px dashed #2b3566' }} />)}
      </div>
    </div>
  )
  return (
    <Viz title="Generational Garbage Collection simulator" desc="Most objects die young. The heap is split so the GC can clean the young generation quickly and often, and the old generation rarely. Number inside each object = its age (GC cycles survived).">
      <div className="stage">
        <div style={{ fontSize: 12, color: '#8f98c2', fontWeight: 800, marginBottom: 6 }}>YOUNG GENERATION</div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Region name="Eden" items={st.eden} cap={CAP.eden} w={2} hint="new objects are born here" />
          <Region name={'Survivor S0' + (st.from === 's0' ? ' (from)' : ' (to)')} items={st.s0} cap={CAP.surv} w={1} hint="survivors of minor GC" active={st.from === 's0'} />
          <Region name={'Survivor S1' + (st.from === 's1' ? ' (from)' : ' (to)')} items={st.s1} cap={CAP.surv} w={1} hint="one survivor is always empty" active={st.from === 's1'} />
        </div>
        <div style={{ fontSize: 12, color: '#8f98c2', fontWeight: 800, margin: '14px 0 6px' }}>OLD (TENURED) GENERATION</div>
        <Region name="Old Gen" items={st.old} cap={CAP.old} w={1} hint={`objects that survived ${THRESHOLD} minor GCs`} />
        <div className="legend"><span style={{ '--c': '#00d4ff' }}>short-lived</span><span style={{ '--c': '#ffb547' }}>long-lived</span><span style={{ '--c': '#3a3f5c' }}>garbage (unreachable)</span></div>
      </div>
      <div className="controls">
        <button className="btn small primary" onClick={allocate}>➕ Allocate objects</button>
        <button className="btn small" onClick={finishRequest}>✅ Request finished</button>
        <button className="btn small" onClick={() => setSt((s) => minorGC(s))}>🧹 Minor GC</button>
        <button className="btn small" onClick={dropLong}>🗑️ Release old objects</button>
        <button className="btn small" onClick={() => setSt((s) => fullGC(s))}>🔥 Full GC</button>
        <span className="spacer" />
        <button className="btn small ghost" onClick={() => setSt({ eden: [], s0: [], s1: [], old: [], from: 's0', minor: 0, full: 0, promoted: 0, freed: 0, note: 'Reset.' })}>⟲ Reset</button>
      </div>
      <div className="kv"><div>Minor GCs <b>{st.minor}</b></div><div>Full GCs <b>{st.full}</b></div><div>Promoted <b>{st.promoted}</b></div><div>Objects freed <b>{st.freed}</b></div></div>
      <Narration>{rich(st.note)}</Narration>
    </Viz>
  )
}

/* ============ 6. HashMap internals ============ */
export function javaHash(str) {
  let h = 0
  for (let i = 0; i < str.length; i++) h = (Math.imul(31, h) + str.charCodeAt(i)) | 0
  return h
}
const bin = (n, bits = 32) => (n >>> 0).toString(2).padStart(32, '0').slice(32 - bits)
const COLLIDE = (() => { const r = []; const p = ['Aa', 'BB']; for (let a = 0; a < 16; a++) r.push([0, 1, 2, 3].map((b) => p[(a >> b) & 1]).join('')); return r })()
const NAMES = ['Ravi', 'Amit', 'Neha', 'Sara', 'John', 'Priya', 'Karan', 'Zoya', 'Dev', 'Ira', 'Om', 'Tina', 'Vikram', 'Mira', 'Arjun', 'Sana', 'Ali', 'Nina', 'Rohan', 'Asha']
export function HashMapLab() {
  const [m, setM] = useState({ cap: 16, buckets: Array.from({ length: 16 }, () => []), trees: {}, size: 0 })
  const [last, setLast] = useState(null)
  const [key, setKey] = useState('Ravi')
  const [hlKey, setHl] = useState(null)
  const calc = (k, cap) => { const h = javaHash(k); const sp = h ^ (h >>> 16); return { h, sp, idx: sp & (cap - 1) } }
  const rebuild = (entries, cap, trees0) => {
    const b = Array.from({ length: cap }, () => [])
    entries.forEach((e) => b[calc(e.k, cap).idx].push(e))
    const trees = {}
    b.forEach((ch, i) => { if (ch.length > 8 && cap >= 64) trees[i] = true })
    return { cap, buckets: b, trees, size: entries.length }
  }
  const put = (k, v) => {
    setM((cur) => {
      const msgs = []
      let s = cur
      const { h, sp, idx } = calc(k, s.cap)
      const chain = s.buckets[idx]
      const exist = chain.find((e) => e.k === k)
      const info = { k, h, sp, idx, cap: s.cap, op: 'put' }
      if (exist) {
        const b = s.buckets.map((c, i) => (i === idx ? c.map((e) => (e.k === k ? { ...e, v } : e)) : c))
        msgs.push(`Key **"${k}"** already exists in bucket ${idx} → equals() matched → **value replaced** (no new node).`)
        setLast({ ...info, msgs }); setHl(k)
        return { ...s, buckets: b }
      }
      let b = s.buckets.map((c, i) => (i === idx ? [...c, { k, v }] : c))
      msgs.push(chain.length ? `Bucket ${idx} already has ${chain.length} node(s) → **collision!** equals() checked against each, none match → new node appended to the chain.` : `Bucket ${idx} is empty → node stored directly. O(1).`)
      let size = s.size + 1
      let ns = { ...s, buckets: b, size }
      let trees = { ...s.trees }
      if (b[idx].length > 8) {
        if (s.cap < 64) { msgs.push(`Chain length is now ${b[idx].length} (> TREEIFY_THRESHOLD 8) but capacity ${s.cap} < 64 → Java **resizes instead of treeifying**.`); ns = rebuild(b.flat(), s.cap * 2, trees); }
        else { trees[idx] = true; ns = { ...ns, trees }; msgs.push(`Chain length ${b[idx].length} > 8 and capacity ≥ 64 → bucket **treeified into a Red-Black tree** → lookups O(log n) instead of O(n).`) }
      }
      if (ns.size > ns.cap * 0.75) {
        msgs.push(`size ${ns.size} > threshold ${ns.cap * 0.75} (capacity ${ns.cap} × load factor 0.75) → **resize to ${ns.cap * 2}** and every entry is re-indexed (rehash).`)
        ns = rebuild(ns.buckets.flat(), ns.cap * 2, ns.trees)
      }
      setLast({ ...info, msgs }); setHl(k)
      return ns
    })
  }
  const get = (k) => {
    const { h, sp, idx } = calc(k, m.cap)
    const chain = m.buckets[idx]
    const pos = chain.findIndex((e) => e.k === k)
    const msgs = [pos >= 0 ? `Go straight to bucket ${idx}, then equals() on ${pos + 1} node(s) → **found ${k} = ${chain[pos].v}**.` : `Bucket ${idx} checked (${chain.length} node(s)), no equals() match → **null**.`]
    if (m.trees[idx]) msgs.push('This bucket is a tree, so the search is O(log n).')
    setLast({ k, h, sp, idx, cap: m.cap, op: 'get', msgs }); setHl(pos >= 0 ? k : null)
  }
  const addMany = (list) => list.forEach((k, i) => setTimeout(() => put(k, i + 1), i * 260))
  const cols = m.cap <= 16 ? 4 : m.cap <= 32 ? 4 : 8
  return (
    <Viz title="HashMap internals — put/get, collisions, resize, treeify" desc="This is a faithful model of Java 8+ HashMap: real String.hashCode(), the (h ^ h>>>16) spread, index = hash & (n-1), load factor 0.75, and treeify when a chain exceeds 8 (only if capacity ≥ 64).">
      <div className="controls" style={{ marginTop: 0, marginBottom: 12 }}>
        <input className="input" value={key} onChange={(e) => setKey(e.target.value)} style={{ width: 160 }} />
        <button className="btn small primary" onClick={() => key && put(key, Math.floor(Math.random() * 100))}>map.put(key)</button>
        <button className="btn small" onClick={() => key && get(key)}>map.get(key)</button>
        <button className="btn small" onClick={() => addMany(NAMES.filter((n) => !m.buckets.flat().some((e) => e.k === n)).slice(0, 6))}>+ 6 names</button>
        <button className="btn small" onClick={() => addMany(COLLIDE.filter((n) => !m.buckets.flat().some((e) => e.k === n)).slice(0, 9))}>💥 9 colliding keys</button>
        <span className="spacer" />
        <button className="btn small ghost" onClick={() => { setM({ cap: 16, buckets: Array.from({ length: 16 }, () => []), trees: {}, size: 0 }); setLast(null) }}>⟲ Reset</button>
      </div>
      <div className="kv" style={{ marginTop: 0 }}><div>capacity <b>{m.cap}</b></div><div>size <b>{m.size}</b></div><div>threshold <b>{m.cap * 0.75}</b></div><div>load <b>{(m.size / m.cap).toFixed(2)}</b></div><div>trees <b>{Object.keys(m.trees).length}</b></div></div>
      {last && (
        <div className="code" style={{ marginTop: 10, fontSize: 12 }}>
          {`${last.op}("${last.k}")\n`}
          {`hashCode()        = ${last.h}\n`}
          {`h                 = ${bin(last.h)}\n`}
          {`h >>> 16          = ${bin(last.h >>> 16)}\n`}
          {`spread = h^(h>>>16)= ${bin(last.sp)}\n`}
          {`n - 1 = ${String(last.cap - 1).padEnd(11)} = ${bin(last.cap - 1)}\n`}
          <span className="hl">{`index = hash & (n-1) = ${last.idx}`}</span>
        </div>
      )}
      <div className="stage" style={{ marginTop: 12 }}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 6 }}>
          {m.buckets.map((ch, i) => (
            <div key={i} style={{ border: '1px solid ' + (last && last.idx === i ? '#00d4ff' : '#232b55'), background: last && last.idx === i ? '#00d4ff14' : '#0b1026', borderRadius: 10, padding: 6, minHeight: 44, transition: 'all .3s' }}>
              <div style={{ fontSize: 10.5, color: '#8f98c2', fontWeight: 800 }}>[{i}] {m.trees[i] ? '🌳 tree' : ch.length > 1 ? `chain ${ch.length}` : ''}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginTop: 3 }}>
                {ch.map((e, k) => (
                  <span key={e.k} className="fade-in" style={{ fontSize: 10.5, fontFamily: 'JetBrains Mono, monospace', padding: '2px 5px', borderRadius: 6, background: e.k === hlKey ? '#7c5cff' : m.trees[i] ? '#2ee59d33' : '#1c2448', color: '#e8ecff' }}>{k > 0 && !m.trees[i] ? '→' : ''}{e.k}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <Narration>{last ? rich(last.msgs.join(' ')) : rich('Type a key and press **map.put(key)**. Try "💥 9 colliding keys": strings like "AaAa" and "BBBB" have the **same hashCode**, so they all land in one bucket — watch Java resize twice, then treeify.')}</Narration>
    </Viz>
  )
}

/* ============ 7. ArrayList vs LinkedList ============ */
export function ListCompare() {
  const [n, setN] = useState(100000)
  const [op, setOp] = useState('insertFront')
  const OPS = {
    get: ['get(n/2)', 1, Math.floor(n / 2), 'ArrayList jumps straight to index (base + i × size) → O(1). LinkedList must walk node by node from the nearest end → O(n).'],
    addEnd: ['add(x) at end', 1, 1, 'Both O(1). ArrayList occasionally resizes (copy to an array 1.5× larger) — amortised O(1).'],
    insertFront: ['add(0, x)', n, 1, 'ArrayList must **shift every element one position right** → O(n). LinkedList just relinks the head → O(1).'],
    removeMid: ['remove(n/2)', Math.floor(n / 2), Math.floor(n / 2) + 1, 'ArrayList shifts the second half left (n/2 moves, but a fast memory copy). LinkedList must first WALK n/2 nodes to find it, then relink. Both O(n) — and ArrayList usually wins thanks to CPU caches.'],
    iterate: ['iterate all', n, n, 'Both O(n), but ArrayList is far faster in practice: elements are contiguous in memory (cache-friendly); LinkedList nodes are scattered on the heap (cache misses + 24-byte node overhead).'],
  }
  const [label, aOps, lOps, note] = OPS[op]
  const steps = useMemo(() => {
    const base = ['A', 'B', 'C', 'D', 'E', 'F']
    if (op === 'insertFront') {
      const arr = []; for (let k = base.length; k >= 0; k--) { const a = [...base.slice(0, k), null, ...base.slice(k)]; arr.push({ a, l: base, ptr: -1, msg: k === base.length ? 'ArrayList: make room at the end…' : `ArrayList: shift ${base[k]} right` }) }
      arr.push({ a: ['X', ...base], l: ['X', ...base], ptr: 0, msg: 'Insert X at index 0. LinkedList did it in ONE step: new node → next = old head.' })
      return arr
    }
    if (op === 'get' || op === 'removeMid') return [0, 1, 2, 3].map((p) => ({ a: base, l: base, ptr: p, aPtr: 3, msg: p < 3 ? `LinkedList: hop to node ${p} (following next pointers)…` : 'Found index 3. ArrayList reached it in one jump.' }))
    return [{ a: [...base, 'X'], l: [...base, 'X'], ptr: 6, msg: 'Append at end: both O(1).' }]
  }, [op])
  const s = useStepper(steps.length, { ms: 700 })
  const st = steps[Math.min(s.i, steps.length - 1)]
  const Cell = ({ v, on }) => <div style={{ width: 46, height: 40, display: 'grid', placeItems: 'center', border: '1px solid ' + (on ? '#00d4ff' : '#2b3566'), background: v ? (on ? '#00d4ff33' : '#121833') : 'transparent', borderRadius: 8, fontWeight: 800, transition: 'all .3s' }}>{v || ''}</div>
  return (
    <Viz title="ArrayList vs LinkedList — real cost of operations" desc="Pick an operation and a list size. See the number of element moves / node hops each structure needs.">
      <div className="controls" style={{ marginTop: 0 }}>
        {Object.entries(OPS).map(([k, v]) => <button key={k} className={'btn small' + (op === k ? ' on' : '')} onClick={() => { setOp(k); s.reset() }}>{v[0]}</button>)}
        <span className="spacer" />
        <label style={{ fontSize: 13, color: '#8f98c2' }}>n = <b style={{ color: '#fff' }}>{n.toLocaleString()}</b></label>
        <input type="range" min={1} max={6} value={Math.log10(n)} onChange={(e) => setN(10 ** +e.target.value)} />
      </div>
      <div className="two-col" style={{ marginTop: 12 }}>
        <div className="stage">
          <b>ArrayList</b> <span className="pill">contiguous array</span>
          <div style={{ display: 'flex', gap: 4, marginTop: 12 }}>{st.a.map((v, k) => <Cell key={k} v={v} on={st.aPtr === k || (op === 'insertFront' && v === null)} />)}</div>
          <h2 style={{ margin: '16px 0 0' }} className={aOps > 1000 ? 'bad' : 'ok'}>{aOps.toLocaleString()} ops</h2>
        </div>
        <div className="stage">
          <b>LinkedList</b> <span className="pill">doubly-linked nodes</span>
          <div style={{ display: 'flex', gap: 4, marginTop: 12, alignItems: 'center' }}>{st.l.map((v, k) => <div key={k} style={{ display: 'flex', alignItems: 'center' }}>{k > 0 && <span style={{ color: '#8f98c2' }}>⇄</span>}<Cell v={v} on={st.ptr === k} /></div>)}</div>
          <h2 style={{ margin: '16px 0 0' }} className={lOps > 1000 ? 'bad' : 'ok'}>{lOps.toLocaleString()} ops</h2>
        </div>
      </div>
      <Narration>{rich(st.msg + ' — ' + note)}</Narration>
      <StepControls s={s} count={steps.length} />
    </Viz>
  )
}

/* ============ 8. Exception propagation ============ */
const EX_CODE = ['void main() {', '  try {', '    controller();', '  } catch (ServiceException e) {', '    log.error("Handled", e);', '  }', '}', 'void controller() {', '  try { service(); }', '  finally { log("controller finally"); }', '}', 'void service() {', '  try { repo(); }', '  catch (SQLException e) {', '    throw new ServiceException("save failed", e);', '  }', '}', 'void repo() throws SQLException {', '  throw new SQLException("duplicate key");', '}']
const EX_STEPS = [
  { l: 3, stack: ['main'], note: 'main() calls controller() inside a try block.' },
  { l: 9, stack: ['main', 'controller'], note: 'controller() pushes a frame and calls service().' },
  { l: 13, stack: ['main', 'controller', 'service'], note: 'service() calls repo() inside try.' },
  { l: 19, stack: ['main', 'controller', 'service', 'repo'], ex: 'SQLException', note: 'repo() **throws** a checked SQLException. Normal execution stops immediately.' },
  { l: 14, stack: ['main', 'controller', 'service'], ex: 'SQLException', note: 'The JVM **unwinds**: repo’s frame is popped. It searches the caller for a matching catch → service has `catch (SQLException e)` ✔.' },
  { l: 15, stack: ['main', 'controller', 'service'], ex: 'ServiceException', note: 'service wraps it: `new ServiceException(msg, e)` → **exception chaining** keeps the original as the "Caused by".' },
  { l: 10, stack: ['main', 'controller'], ex: 'ServiceException', note: 'service frame popped. controller has no catch, but has **finally** → finally ALWAYS runs before the exception continues upward.' },
  { l: 4, stack: ['main'], ex: 'ServiceException', note: 'controller frame popped. main catches ServiceException ✔.' },
  { l: 5, stack: ['main'], note: 'Logged with full stack trace: `ServiceException: save failed … Caused by: SQLException: duplicate key`. If NOBODY catches it, the thread dies and the JVM prints the stack trace.' },
]
export function ExceptionFlow() {
  const s = useStepper(EX_STEPS.length, { ms: 2400 })
  const st = EX_STEPS[s.i]
  return (
    <Viz title="Exception propagation & stack unwinding" desc="Follow an exception from where it is thrown, through each frame, until a matching catch. Note when finally runs and how chaining keeps the root cause.">
      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 14 }}>
        <CodePanel lines={EX_CODE} hl={st.l} />
        <div className="stage">
          <div style={{ fontWeight: 800, color: '#8f98c2', fontSize: 12, marginBottom: 8 }}>CALL STACK (top = current)</div>
          <div style={{ display: 'flex', flexDirection: 'column-reverse', gap: 6 }}>
            {st.stack.map((f, k) => <div key={f} className="fade-in" style={{ padding: '10px 12px', borderRadius: 10, background: k === st.stack.length - 1 ? '#7c5cff33' : '#121833', border: '1px solid ' + (k === st.stack.length - 1 ? '#7c5cff' : '#2b3566'), fontFamily: 'JetBrains Mono, monospace', fontSize: 13 }}>{f}()</div>)}
          </div>
          {st.ex && <div className="fade-in" style={{ marginTop: 14, padding: 12, borderRadius: 10, background: '#ff5c7a22', border: '1px solid #ff5c7a', fontWeight: 800 }}>💥 in flight: {st.ex}{st.ex === 'ServiceException' && <div style={{ fontWeight: 500, fontSize: 12, color: '#ffb547' }}>cause: SQLException</div>}</div>}
        </div>
      </div>
      <Narration>{rich(st.note)}</Narration>
      <StepControls s={s} count={EX_STEPS.length} />
    </Viz>
  )
}

/* ============ 9. Stream pipeline ============ */
export function StreamPipeline() {
  const DATA = [5, 12, 7, 20, 3, 18, 9, 15]
  const [sorted, setSorted] = useState(false)
  const events = useMemo(() => {
    const ev = []; const out = []
    const src = sorted ? [...DATA].sort((a, b) => a - b) : DATA
    if (sorted) {
      DATA.forEach((x) => ev.push({ x, stage: 1, note: `sorted() is **stateful**: it must collect ALL elements first (buffering ${x}) — laziness/short-circuit is lost for upstream.`, out: [] }))
      ev.push({ x: null, stage: 1, note: 'All buffered and sorted → now elements flow downstream one at a time.', out: [] })
    }
    for (const x of src) {
      if (out.length >= 2) break
      ev.push({ x, stage: sorted ? 2 : 1, note: `Element **${x}** pulled from source → filter(x > 6)?`, out: [...out] })
      if (x <= 6) { ev.push({ x, stage: sorted ? 2 : 1, drop: 1, note: `${x} > 6 is false → **dropped**. Next element is pulled.`, out: [...out] }); continue }
      ev.push({ x, stage: sorted ? 3 : 2, note: `${x} passed filter → map(x * 2) = ${x * 2}. Note: it goes ALL the way down before the next element starts (**vertical processing**).`, out: [...out] })
      ev.push({ x: x * 2, stage: sorted ? 4 : 3, note: `${x * 2} reaches limit(2) (${out.length + 1}/2).`, out: [...out] })
      out.push(x * 2)
      ev.push({ x: x * 2, stage: sorted ? 5 : 4, note: `${x * 2} collected into the result list.` + (out.length === 2 ? ' **limit reached → stream short-circuits**: remaining elements are NEVER read.' : ''), out: [...out] })
    }
    ev.push({ x: null, stage: -1, note: `Done. Result = [${out.join(', ')}]. Elements touched: far fewer than ${DATA.length}. Nothing ran until **collect()** (terminal op) was called — intermediate ops are lazy.`, out: [...out] })
    return ev
  }, [sorted])
  const s = useStepper(events.length, { ms: 1400 })
  const ev = events[Math.min(s.i, events.length - 1)]
  const stages = sorted ? ['source', 'sorted()', 'filter(x>6)', 'map(x*2)', 'limit(2)', 'collect()'] : ['source', 'filter(x>6)', 'map(x*2)', 'limit(2)', 'collect()']
  return (
    <Viz title="Stream pipeline — lazy, vertical, short-circuiting" desc="list.stream().filter(x -> x > 6).map(x -> x * 2).limit(2).collect(toList()). Toggle sorted() to see how a stateful operation changes the flow.">
      <div className="controls" style={{ marginTop: 0 }}>
        <button className={'btn small' + (sorted ? ' on' : '')} onClick={() => { setSorted((v) => !v); s.reset() }}>{sorted ? '✓ ' : ''}add .sorted()</button>
        <span className="pill">source: [{DATA.join(', ')}]</span>
      </div>
      <div className="stage" style={{ marginTop: 10 }}>
        <svg viewBox="0 0 900 200">
          {stages.map((name, k) => {
            const x = 20 + k * (860 / stages.length)
            const w = 860 / stages.length - 16
            const on = ev.stage === k
            return (
              <g key={name}>
                <rect x={x} y={20} width={w} height={60} rx={12} fill={on ? '#7c5cff44' : '#121833'} stroke={on ? (ev.drop ? '#ff5c7a' : '#00d4ff') : '#2b3566'} strokeWidth={on ? 2.5 : 1} />
                <text x={x + w / 2} y={55} textAnchor="middle" fill="#fff" fontWeight="800" fontSize={13} fontFamily="JetBrains Mono, monospace">{name}</text>
                {k < stages.length - 1 && <Arrow x1={x + w} y1={50} x2={x + w + 16} y2={50} color="#39427a" />}
                {on && ev.x !== null && <g className="fade-in"><circle cx={x + w / 2} cy={130} r={24} fill={ev.drop ? '#ff5c7a' : '#00d4ff'} /><text x={x + w / 2} y={136} textAnchor="middle" fontWeight="900" fill="#000" fontSize={15}>{ev.x}</text></g>}
              </g>
            )
          })}
        </svg>
        <div className="kv"><div>result <b>[{ev.out.join(', ')}]</b></div></div>
      </div>
      <Narration>{rich(ev.note)}</Narration>
      <StepControls s={s} count={events.length} />
    </Viz>
  )
}
