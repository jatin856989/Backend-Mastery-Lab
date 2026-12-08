import { useState, useMemo, useRef, useEffect } from 'react'
import { Viz, Narration, StepControls, useStepper, rich, Arrow, Box, SequenceViz, PipelineViz, useInterval } from '../components/engine.jsx'

/* ============ Design patterns playground ============ */
export function DesignPatterns() {
  const [tab, setTab] = useState('strategy')
  const [strategy, setStrategy] = useState('festive')
  const [subs, setSubs] = useState({ email: true, sms: false, slack: true })
  const [events, setEvents] = useState([])
  const [decor, setDecor] = useState({ logging: true, retry: false, cache: false })
  const [b, setB] = useState({ title: 'Laptop not booting', priority: '', assignee: '', tags: '' })
  const strategies = { festive: ['FestiveDiscount', (p) => p * 0.7, '30% off'], loyalty: ['LoyaltyDiscount', (p) => p - 200, '₹200 off'], none: ['NoDiscount', (p) => p, 'no discount'] }
  const tabs = { strategy: 'Strategy', observer: 'Observer', decorator: 'Decorator', builder: 'Builder' }
  const layers = [decor.logging && 'LoggingClient', decor.retry && 'RetryClient', decor.cache && 'CachingClient'].filter(Boolean)
  return (
    <Viz title="Design patterns playground" desc="Each pattern as a tiny live app. Change the inputs and see the code shape that makes it work.">
      <div className="controls" style={{ marginTop: 0 }}>{Object.entries(tabs).map(([k, l]) => <button key={k} className={'btn small' + (tab === k ? ' on' : '')} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === 'strategy' && <div className="two-col" style={{ marginTop: 12 }}>
        <div className="stage">
          <b>Checkout total for ₹1,000</b>
          <div className="controls">{Object.entries(strategies).map(([k, [n]]) => <button key={k} className={'btn small' + (strategy === k ? ' on' : '')} onClick={() => setStrategy(k)}>{n}</button>)}</div>
          <div style={{ fontSize: 48, fontWeight: 900, color: '#2ee59d', marginTop: 12 }}>₹{strategies[strategy][1](1000)}</div>
          <div className="pill">{strategies[strategy][2]}</div>
        </div>
        <div className="code">{`interface DiscountStrategy { double apply(double price); }\n\n@Component("festive") class FestiveDiscount implements DiscountStrategy {...}\n@Component("loyalty") class LoyaltyDiscount implements DiscountStrategy {...}\n\n@Service class CheckoutService {\n  private final Map<String, DiscountStrategy> strategies; // Spring injects all!\n  double total(double p, String type) {\n    return strategies.get(type).apply(p);   // ▶ "${strategy}" → ${strategies[strategy][0]}\n  }\n}\n// No if-else chain. New discount = new class (Open/Closed principle).`}</div>
      </div>}
      {tab === 'observer' && <div className="two-col" style={{ marginTop: 12 }}>
        <div className="stage">
          <b>Subscribers of TicketClosedEvent</b>
          {Object.keys(subs).map((k) => <label key={k} style={{ display: 'block', margin: '8px 0' }}><input type="checkbox" checked={subs[k]} onChange={(e) => setSubs((s) => ({ ...s, [k]: e.target.checked }))} /> {k}Listener</label>)}
          <button className="btn small primary" onClick={() => setEvents((e) => [...Object.keys(subs).filter((k) => subs[k]).map((k) => `📣 ${k}Listener notified: ticket #${100 + e.length} closed`), ...e].slice(0, 10))}>publish TicketClosedEvent</button>
          <div className="log" style={{ marginTop: 10 }}>{events.map((e, k) => <div key={k}>{e}</div>)}</div>
        </div>
        <div className="code">{`// Publisher doesn't know who listens (loose coupling)\npublisher.publishEvent(new TicketClosedEvent(ticketId));\n\n@Component class EmailListener {\n  @EventListener\n  void on(TicketClosedEvent e) { ... }\n}\n// Same idea: Kafka consumers, GUI listeners, webhooks.\n// @TransactionalEventListener(AFTER_COMMIT) → only after DB commit.`}</div>
      </div>}
      {tab === 'decorator' && <div className="two-col" style={{ marginTop: 12 }}>
        <div className="stage">
          <b>Wrap the CeipalClient</b>
          {Object.keys(decor).map((k) => <label key={k} style={{ display: 'block', margin: '8px 0' }}><input type="checkbox" checked={decor[k]} onChange={(e) => setDecor((s) => ({ ...s, [k]: e.target.checked }))} /> {k}</label>)}
          <div style={{ marginTop: 12 }}>
            {[...layers, 'HttpCeipalClient'].map((l, i) => <div key={l} className="fade-in" style={{ marginLeft: i * 18, padding: 10, borderRadius: 10, border: '1px solid ' + (l === 'HttpCeipalClient' ? '#2ee59d' : '#7c5cff'), marginTop: 6, background: '#0b1026' }}>{i < layers.length ? '🎁 ' : '🎯 '}{l}</div>)}
          </div>
        </div>
        <div className="code">{`interface TicketSource { List<Ticket> fetch(); }\n\nTicketSource src = new HttpCeipalClient();\n${layers.map((l) => `src = new ${l}(src);   // same interface, adds behaviour`).join('\n')}\n\nsrc.fetch(); // call flows ${[...layers].reverse().length ? 'outer → inner: ' + [...layers].reverse().concat('Http').join(' → ') : 'directly'}\n// Java I/O: new BufferedReader(new InputStreamReader(in))`}</div>
      </div>}
      {tab === 'builder' && <div className="two-col" style={{ marginTop: 12 }}>
        <div className="stage">
          {Object.keys(b).map((k) => <div key={k} style={{ marginBottom: 8 }}><label style={{ fontSize: 12, color: '#8f98c2' }}>{k}{k === 'title' ? ' (required)' : ' (optional)'}</label><input className="input" style={{ width: '100%' }} value={b[k]} onChange={(e) => setB((o) => ({ ...o, [k]: e.target.value }))} /></div>)}
        </div>
        <div className="code">{`Ticket t = Ticket.builder()\n    .title("${b.title}")\n${Object.entries(b).filter(([k, v]) => k !== 'title' && v).map(([k, v]) => `    .${k}("${v}")`).join('\n')}${Object.entries(b).some(([k, v]) => k !== 'title' && v) ? '\n' : ''}    .build();   // validates & creates an immutable object\n\n// vs telescoping constructor:\n// new Ticket("${b.title}", null, null, null) 😵 which null is which?\n// Lombok: @Builder generates this for you.`}</div>
      </div>}
      <Narration>{rich({ strategy: '**Strategy**: a family of interchangeable algorithms behind one interface, chosen at runtime. Spring makes it trivial by injecting a Map of all implementations.', observer: '**Observer**: subjects publish events; any number of observers react. Adding a new reaction needs no change in the publisher.', decorator: '**Decorator**: wrap an object with another implementing the same interface to add behaviour (logging, retry, caching) without changing the original class. Spring AOP proxies are a close cousin (Proxy pattern).', builder: '**Builder**: build complex objects step by step with readable, named setters; ideal when there are many optional fields.' }[tab])}</Narration>
    </Viz>
  )
}

/* ============ SOLID ============ */
const SOLID = [
  ['S', 'Single Responsibility', 'class TicketService {\n  void save(Ticket t) {...}\n  void sendEmail(Ticket t) {...}\n  byte[] exportPdf() {...}\n  void syncFromCeipal() {...}\n}', 'class TicketService      { void save(...) }\nclass TicketNotifier     { void notify(...) }\nclass TicketPdfExporter  { byte[] export(...) }\nclass CeipalSyncJob      { void sync() }', 'One class had 4 reasons to change. Split so each class has ONE reason to change — easier to test and modify.'],
  ['O', 'Open / Closed', 'double fee(String type) {\n  if (type.equals("UPI")) return 0;\n  else if (type.equals("CARD")) return 2;\n  else if (type.equals("WALLET")) return 1;\n  // every new type = edit here 😬\n}', 'interface PaymentMethod { double fee(); }\nclass Upi implements PaymentMethod {...}\nclass Card implements PaymentMethod {...}\n// new method → add a class, touch nothing else', 'Open for extension, closed for modification: add behaviour by adding code, not by editing tested code.'],
  ['L', 'Liskov Substitution', 'class Bird { void fly() {...} }\nclass Penguin extends Bird {\n  void fly() { throw new UnsupportedOperationException(); }\n}', 'class Bird {}\ninterface Flyable { void fly(); }\nclass Sparrow extends Bird implements Flyable {...}\nclass Penguin extends Bird {...}', 'Subclasses must work everywhere the parent works. If a child throws or weakens behaviour, the hierarchy is wrong.'],
  ['I', 'Interface Segregation', 'interface Worker {\n  void code(); void test(); void deploy(); void cook();\n}\nclass Developer implements Worker {\n  void cook() { /* ??? */ }\n}', 'interface Coder { void code(); }\ninterface Tester { void test(); }\ninterface Deployer { void deploy(); }\nclass Developer implements Coder, Tester {...}', 'Many small, focused interfaces beat one fat interface. Clients should not depend on methods they don’t use.'],
  ['D', 'Dependency Inversion', 'class TicketService {\n  private MySqlTicketRepo repo = new MySqlTicketRepo();\n  private SmtpEmailSender mail = new SmtpEmailSender();\n}', 'class TicketService {\n  private final TicketRepository repo;   // interface\n  private final Notifier notifier;       // interface\n  TicketService(TicketRepository r, Notifier n) {...} // injected by Spring\n}', 'High-level code depends on abstractions, not concrete classes → swap implementations, mock in tests. Spring DI is built on this.'],
]
export function Solid() {
  const [i, setI] = useState(0)
  const [after, setAfter] = useState(false)
  const p = SOLID[i]
  return (
    <Viz title="SOLID — spot the violation, see the fix" desc="Each principle with a realistic 'before' and 'after'.">
      <div className="controls" style={{ marginTop: 0 }}>{SOLID.map((x, k) => <button key={x[0]} className={'btn small' + (i === k ? ' on' : '')} onClick={() => { setI(k); setAfter(false) }}><b>{x[0]}</b> · {x[1]}</button>)}</div>
      <div className="controls"><button className={'btn small' + (!after ? ' on' : '')} onClick={() => setAfter(false)}>❌ Before</button><button className={'btn small' + (after ? ' on' : '')} onClick={() => setAfter(true)}>✅ After</button></div>
      <div className="code fade-in" key={i + '' + after} style={{ marginTop: 10, fontSize: 14, borderColor: after ? '#2ee59d88' : '#ff5c7a88' }}>{after ? p[3] : p[2]}</div>
      <Narration>{rich(`**${p[1]}**: ${p[4]}`)}</Narration>
    </Viz>
  )
}

/* ============ Test pyramid ============ */
export function TestPyramid() {
  const [sel, setSel] = useState(0)
  const L = [
    { n: 'Unit tests', c: '#2ee59d', w: 860, count: '~70%', speed: 'ms each', tools: 'JUnit 5, Mockito, AssertJ', what: 'One class in isolation, dependencies mocked. e.g. TicketMapper maps Ceipal DTO correctly; SyncService skips invalid records.' },
    { n: 'Integration tests', c: '#00d4ff', w: 600, count: '~20%', speed: 'seconds', tools: '@DataJpaTest, @WebMvcTest, Testcontainers, WireMock', what: 'Several real components together: repository queries on a real MySQL container, controller JSON + validation, HTTP client against WireMock (timeouts, 500s).' },
    { n: 'End-to-end', c: '#ff6bd6', w: 320, count: '~10%', speed: 'minutes', tools: 'RestAssured, Playwright/Selenium, Postman/Newman', what: 'Whole system deployed: login → create ticket → appears in portal. Slow and flaky — keep few, cover critical journeys only.' },
  ]
  return (
    <Viz title="The test pyramid" desc="Many fast, cheap tests at the bottom; few slow, expensive ones at the top. Click a layer.">
      <div className="stage">
        <svg viewBox="0 0 900 300">
          {L.map((l, k) => { const y = 210 - k * 90, x = (900 - l.w) / 2; return <g key={l.n} onClick={() => setSel(k)} style={{ cursor: 'pointer' }}><rect x={x} y={y} width={l.w} height={80} rx={12} fill={sel === k ? l.c + '55' : l.c + '18'} stroke={l.c} strokeWidth={sel === k ? 3 : 1.5} /><text x={450} y={y + 36} textAnchor="middle" fill="#fff" fontWeight="900" fontSize={18}>{l.n}</text><text x={450} y={y + 58} textAnchor="middle" fill="#cfd6ff" fontSize={13}>{l.count} · {l.speed}</text></g> })}
          <text x={30} y={40} fill="#8f98c2" fontSize={12}>▲ slower, costlier, more confidence per test</text>
          <text x={30} y={290} fill="#8f98c2" fontSize={12}>▼ faster, cheaper, pinpoint failures</text>
        </svg>
      </div>
      <Narration>{rich(`**${L[sel].n}** — tools: ${L[sel].tools}. ${L[sel].what}`)}</Narration>
    </Viz>
  )
}

/* ============ Mockito ============ */
export function Mockito() {
  return <SequenceViz title="Mockito: stub, act, verify" desc="Unit-testing TicketService without a database or real Ceipal API."
    actors={['Test (JUnit)', 'TicketService', 'mock CeipalClient', 'mock TicketRepo']}
    messages={[
      { from: 'Test (JUnit)', to: 'mock CeipalClient', label: '@Mock → fake object created', note: '`@ExtendWith(MockitoExtension.class)`; `@Mock CeipalClient client; @Mock TicketRepo repo; @InjectMocks TicketService service;` → Mockito builds fakes and injects them via the constructor.' },
      { from: 'Test (JUnit)', to: 'mock CeipalClient', label: 'when(client.fetch()).thenReturn(2 tickets)', note: '**Arrange / stub**: define what the mock returns. Unstubbed methods return defaults (null, 0, empty list).' },
      { from: 'Test (JUnit)', to: 'TicketService', label: 'service.sync()', note: '**Act**: call the real method under test.' },
      { from: 'TicketService', to: 'mock CeipalClient', label: 'fetch()', note: 'Service calls the mock — returns the stubbed 2 tickets instantly.' },
      { from: 'mock CeipalClient', to: 'TicketService', label: '[t1, t2]', reply: 1, note: 'No network, no flakiness.' },
      { from: 'TicketService', to: 'mock TicketRepo', label: 'upsertAll([t1, t2])', note: 'Mock records every interaction.' },
      { from: 'Test (JUnit)', to: 'mock TicketRepo', label: 'verify(repo).upsertAll(captor.capture())', color: '#2ee59d', note: '**Assert / verify**: check the interaction happened with the right arguments (ArgumentCaptor), e.g. `assertThat(captor.getValue()).hasSize(2)`. Also `verify(repo, never()).deleteAll()`.' },
      { from: 'Test (JUnit)', to: 'mock CeipalClient', label: 'when(...).thenThrow(new TimeoutException())', color: '#ffb547', note: 'Second test: simulate failure paths easily — the main reason to mock. Assert that the sync records a FAILED audit and does not move the watermark.' },
    ]} />
}

/* ============ Docker layers ============ */
const LAYERS = [
  { id: 'base', cmd: 'FROM eclipse-temurin:21-jre-alpine', size: '190 MB', dep: [] },
  { id: 'deps', cmd: 'COPY pom.xml . && RUN mvn dependency:go-offline', size: '140 MB', dep: ['pom'] },
  { id: 'src', cmd: 'COPY src ./src', size: '2 MB', dep: ['src'] },
  { id: 'build', cmd: 'RUN mvn package -DskipTests', size: '60 MB', dep: [] },
  { id: 'jar', cmd: 'COPY target/app.jar app.jar', size: '60 MB', dep: [] },
  { id: 'entry', cmd: 'ENTRYPOINT ["java","-jar","app.jar"]', size: '0 B', dep: [] },
]
export function DockerLayers() {
  const [changed, setChanged] = useState(null)
  const [badOrder, setBadOrder] = useState(false)
  const layers = badOrder ? [LAYERS[0], { id: 'all', cmd: 'COPY . .   (pom + src together)', size: '2 MB', dep: ['pom', 'src'] }, { ...LAYERS[1], cmd: 'RUN mvn dependency:go-offline', dep: [] }, LAYERS[3], LAYERS[4], LAYERS[5]] : LAYERS
  let invalid = false
  const res = layers.map((l) => { if (changed && l.dep.includes(changed)) invalid = true; return { ...l, cached: !invalid } })
  const time = changed ? res.filter((l) => !l.cached).reduce((a, l) => a + (l.id === 'deps' ? 90 : l.id === 'build' ? 40 : 2), 0) : 0
  return (
    <Viz title="Docker image layers & build cache" desc="Each Dockerfile instruction creates a cached layer. When a layer's input changes, it and EVERY layer after it are rebuilt. Order matters!">
      <div className="controls" style={{ marginTop: 0 }}>
        <button className={'btn small' + (changed === 'src' ? ' on' : '')} onClick={() => setChanged('src')}>✏️ Edit a Java file</button>
        <button className={'btn small' + (changed === 'pom' ? ' on' : '')} onClick={() => setChanged('pom')}>📦 Add a dependency to pom.xml</button>
        <button className="btn small" onClick={() => setChanged(null)}>Clean state</button>
        <button className={'btn small' + (badOrder ? ' on' : '')} onClick={() => setBadOrder((b) => !b)}>❌ Bad order: COPY . . first</button>
      </div>
      <div className="stage" style={{ marginTop: 10 }}>
        {[...res].reverse().map((l) => (
          <div key={l.id} className="fade-in" style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 14px', margin: '5px 0', borderRadius: 10, background: !changed ? '#121833' : l.cached ? '#2ee59d14' : '#ff5c7a22', border: '1px solid ' + (!changed ? '#2b3566' : l.cached ? '#2ee59d66' : '#ff5c7a') }}>
            <span className="mono" style={{ fontSize: 12.5 }}>{l.cmd}</span>
            <span style={{ fontSize: 12 }}>{l.size} · {!changed ? '' : l.cached ? '✅ CACHED' : '🔨 REBUILD'}</span>
          </div>
        ))}
        <div className="kv"><div>rebuild time ≈ <b className={time > 60 ? 'bad' : 'ok'}>{time}s</b></div></div>
      </div>
      <Narration>{rich(!changed ? 'Layers stack bottom-up. Pick a change to see what Docker reuses.' : badOrder ? '❌ Because pom.xml and src were copied together, **any code change invalidates the dependency layer** → Maven re-downloads everything on every build (slow CI).' : changed === 'src' ? '✅ Only the source and later layers rebuild — dependencies come from cache. That’s why we copy pom.xml and download dependencies **before** copying src.' : 'Changing pom.xml correctly invalidates the dependency layer (it must re-download). This happens rarely.')}</Narration>
      <div className="code" style={{ marginTop: 10, fontSize: 12 }}>{'# Multi-stage build: build tools stay out of the final image\nFROM maven:3.9-eclipse-temurin-21 AS build\nWORKDIR /app\nCOPY pom.xml .\nRUN mvn -q dependency:go-offline\nCOPY src ./src\nRUN mvn -q package -DskipTests\n\nFROM eclipse-temurin:21-jre-alpine\nRUN addgroup -S app && adduser -S app -G app\nUSER app\nCOPY --from=build /app/target/*.jar app.jar\nEXPOSE 8080\nENTRYPOINT ["java","-XX:MaxRAMPercentage=75","-jar","/app.jar"]'}</div>
    </Viz>
  )
}

/* ============ CI/CD ============ */
export function Cicd() {
  const [fail, setFail] = useState(false)
  const steps = [
    { at: 0, note: 'Developer pushes a branch / opens a **Pull Request**. A webhook triggers the pipeline (GitHub Actions, Jenkins, GitLab CI).' },
    { at: 1, note: '**Build**: `mvn -B verify` compiles with cached dependencies.' },
    ...(fail ? [{ at: 2, bad: 1, note: '❌ A unit test fails → pipeline stops, PR shows a red ✗, merge is **blocked** by branch protection. Bug caught in minutes, not in production.' }] : [
      { at: 2, note: '**Tests**: unit + integration (Testcontainers). Coverage report via JaCoCo.' },
      { at: 3, note: '**Quality gates**: SonarQube (bugs, code smells, coverage), dependency vulnerability scan (OWASP Dependency-Check / Snyk / Trivy).' },
      { at: 4, note: '**Package**: build the Docker image, tag it with the commit SHA, push to the registry (ECR / Docker Hub / GHCR).' },
      { at: 5, note: '**Deploy to staging** automatically (Helm / Argo CD / kubectl). Run smoke tests & API tests.' },
      { at: 6, note: '**Approval gate** (Continuous Delivery) — or fully automatic (Continuous Deployment).' },
      { at: 7, note: '**Production** rollout: rolling or canary. Watch error rate & latency dashboards; automatic rollback if health checks fail.' },
    ]),
  ]
  return (
    <div>
      <div className="controls" style={{ marginTop: 0, marginBottom: 10 }}><button className={'btn small' + (fail ? ' on' : '')} onClick={() => setFail((f) => !f)}>{fail ? '✓ ' : ''}Break a unit test</button></div>
      <PipelineViz key={String(fail)} title="CI/CD pipeline: from git push to production" desc="CI = every change is built and tested automatically. CD = it is always deployable (Delivery) or deployed automatically (Deployment)." perRow={4}
        stages={[{ name: 'git push / PR', icon: '🌿' }, { name: 'Build', icon: '🔨', sub: 'mvn verify' }, { name: 'Test', icon: '🧪', sub: 'unit + integration' }, { name: 'Quality & security', icon: '🛡️', sub: 'Sonar, CVE scan' }, { name: 'Docker image', icon: '🐳', sub: 'tag = git SHA' }, { name: 'Staging', icon: '🎭', sub: 'smoke tests' }, { name: 'Approval', icon: '✋' }, { name: 'Production', icon: '🚀', sub: 'canary / rolling', color: '#2ee59d' }]}
        steps={steps} />
    </div>
  )
}

/* ============ Tracing ============ */
export function Tracing() {
  const [sel, setSel] = useState(null)
  const spans = [
    { n: 'API Gateway  GET /portal/tickets', s: 0, d: 1240, depth: 0, svc: 'gateway' },
    { n: 'auth: validate JWT', s: 5, d: 15, depth: 1, svc: 'gateway' },
    { n: 'trace-service  GET /tickets', s: 25, d: 1200, depth: 1, svc: 'trace' },
    { n: 'MySQL  SELECT tickets', s: 35, d: 40, depth: 2, svc: 'mysql' },
    { n: 'Redis  GET employee:*', s: 80, d: 6, depth: 2, svc: 'redis' },
    { n: 'ceipal-manager  GET /ess/details', s: 90, d: 1100, depth: 2, svc: 'ceipal', slow: 1 },
    { n: 'HTTP  Ceipal API getEssticketDetails', s: 100, d: 1080, depth: 3, svc: 'external', slow: 1 },
    { n: 'Jackson serialize', s: 1195, d: 20, depth: 2, svc: 'trace' },
  ]
  const C = { gateway: '#7c5cff', trace: '#00d4ff', mysql: '#ffb547', redis: '#ff5c7a', ceipal: '#2ee59d', external: '#ff6bd6' }
  const scale = 600 / 1240
  return (
    <Viz title="Distributed trace waterfall (OpenTelemetry / Zipkin / Jaeger)" desc="One request, one trace id (passed in the traceparent header), many spans across services. Where did the 1.24 s go? Click a span.">
      <div className="stage">
        <div className="mono" style={{ fontSize: 12, color: '#8f98c2', marginBottom: 8 }}>trace_id = 4bf92f3577b34da6a3ce929d0e0e4736</div>
        {spans.map((s, k) => (
          <div key={k} onClick={() => setSel(k)} style={{ display: 'grid', gridTemplateColumns: '270px 1fr', alignItems: 'center', gap: 10, padding: '5px 0', cursor: 'pointer', background: sel === k ? '#7c5cff18' : undefined }}>
            <div style={{ paddingLeft: s.depth * 16, fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.slow ? '🔥 ' : ''}{s.n}</div>
            <div style={{ position: 'relative', height: 20 }}><div style={{ position: 'absolute', left: s.s * scale, width: Math.max(4, s.d * scale), height: 18, borderRadius: 5, background: C[s.svc], opacity: 0.85 }} /><span style={{ position: 'absolute', left: s.s * scale + Math.max(4, s.d * scale) + 6, fontSize: 11, color: '#8f98c2' }}>{s.d} ms</span></div>
          </div>
        ))}
      </div>
      <Narration>{rich(sel === null ? 'The waterfall immediately shows that **1,080 ms of 1,240 ms** is the external Ceipal call — not your DB or code. Fixes: cache details, call asynchronously, add a timeout + circuit breaker, or fetch in the background sync job.' : `**${spans[sel].n}** — started at +${spans[sel].s} ms, took ${spans[sel].d} ms. Every log line of this span carries the same trace id (via MDC), so you can jump from the trace to the exact logs in Kibana/Loki.`)}</Narration>
    </Viz>
  )
}

/* ============ Percentiles ============ */
export function Percentiles() {
  const [tail, setTail] = useState(3)
  const data = useMemo(() => { let seed = 3; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }; return Array.from({ length: 1000 }, (_, i) => (i < tail * 10 ? 800 + r() * 1700 : 30 + Math.pow(r(), 2) * 120)).sort((a, b) => a - b) }, [tail])
  const pct = (p) => data[Math.min(data.length - 1, Math.floor((p / 100) * data.length))]
  const avg = data.reduce((a, b) => a + b, 0) / data.length
  const bins = Array.from({ length: 50 }, (_, i) => data.filter((v) => v >= i * 50 && v < (i + 1) * 50).length)
  const max = Math.max(...bins)
  return (
    <Viz title="Latency percentiles: why p99 matters" desc="1,000 requests. Most are fast, a few are very slow (GC pause, cold cache, slow dependency). Increase the slow tail and compare average vs percentiles.">
      <div className="controls" style={{ marginTop: 0 }}><label>slow requests: <b>{tail}%</b></label><input type="range" min={0} max={10} value={tail} onChange={(e) => setTail(+e.target.value)} /></div>
      <div className="stage" style={{ marginTop: 10 }}>
        <svg viewBox="0 0 900 220">
          {bins.map((b, i) => <rect key={i} x={20 + i * 17.2} y={190 - (b / max) * 170} width={15} height={(b / max) * 170} fill={i * 50 > pct(99) ? '#ff5c7a' : i * 50 > pct(95) ? '#ffb547' : '#00d4ff'} rx={2} />)}
          {[['avg', avg, '#fff'], ['p50', pct(50), '#2ee59d'], ['p95', pct(95), '#ffb547'], ['p99', pct(99), '#ff5c7a']].map(([n, v, c], k) => <g key={n}><line x1={20 + (v / 50) * 17.2} y1={10} x2={20 + (v / 50) * 17.2} y2={192} stroke={c} strokeDasharray="4 3" /><text x={24 + (v / 50) * 17.2} y={18 + k * 14} fill={c} fontSize={11} fontWeight="800">{n}</text></g>)}
          <text x={20} y={212} fill="#8f98c2" fontSize={11}>0 ms</text><text x={840} y={212} fill="#8f98c2" fontSize={11}>2500 ms</text>
        </svg>
        <div className="kv"><div>average <b>{avg.toFixed(0)} ms</b></div><div>p50 (median) <b>{pct(50).toFixed(0)} ms</b></div><div>p95 <b>{pct(95).toFixed(0)} ms</b></div><div>p99 <b className="bad">{pct(99).toFixed(0)} ms</b></div><div>max <b>{data[data.length - 1].toFixed(0)} ms</b></div></div>
      </div>
      <Narration>{rich(`The average (${avg.toFixed(0)} ms) looks fine, but **1 in 100 users waits ≥ ${pct(99).toFixed(0)} ms**. A page making 20 backend calls hits a p99 on most loads! SLOs are therefore written on percentiles ("p99 < 500 ms"). Micrometer: \`management.metrics.distribution.percentiles-histogram.http.server.requests=true\`.`)}</Narration>
    </Viz>
  )
}

/* ============ Sorting ============ */
function genSort(algo, arr0) {
  const a = [...arr0], fr = []
  const push = (cmp = [], sw = [], done = [], note = '') => fr.push({ a: [...a], cmp, sw, done: [...done], note })
  const done = []
  if (algo === 'bubble') { for (let i = 0; i < a.length; i++) { for (let j = 0; j < a.length - i - 1; j++) { push([j, j + 1], [], done, `compare ${a[j]} & ${a[j + 1]}`); if (a[j] > a[j + 1]) { [a[j], a[j + 1]] = [a[j + 1], a[j]]; push([], [j, j + 1], done, 'swap') } } done.push(a.length - i - 1) } }
  if (algo === 'insertion') { for (let i = 1; i < a.length; i++) { let j = i; push([j], [], done, `insert ${a[j]} into the sorted left part`); while (j > 0 && a[j - 1] > a[j]) { [a[j], a[j - 1]] = [a[j - 1], a[j]]; push([], [j, j - 1], done, 'shift left'); j-- } } }
  if (algo === 'merge') { const ms = (l, r) => { if (r - l < 1) return; const m = (l + r) >> 1; ms(l, m); ms(m + 1, r); const L = a.slice(l, m + 1), R = a.slice(m + 1, r + 1); let i = 0, j = 0, k = l; while (i < L.length || j < R.length) { if (j >= R.length || (i < L.length && L[i] <= R[j])) a[k++] = L[i++]; else a[k++] = R[j++]; push([], [k - 1], [], `merge [${l}..${m}] + [${m + 1}..${r}]`) } }; ms(0, a.length - 1) }
  if (algo === 'quick') { const qs = (l, r) => { if (l >= r) { if (l === r) done.push(l); return } const p = a[r]; let i = l; for (let j = l; j < r; j++) { push([j, r], [], done, `pivot ${p}: is ${a[j]} < pivot?`); if (a[j] < p) { [a[i], a[j]] = [a[j], a[i]]; push([], [i, j], done, 'move to left side'); i++ } } [a[i], a[r]] = [a[r], a[i]]; done.push(i); push([], [i], done, `pivot ${p} placed at final index ${i}`); qs(l, i - 1); qs(i + 1, r) }; qs(0, a.length - 1) }
  push([], [], a.map((_, i) => i), 'Sorted ✅')
  return fr
}
export function Sorting() {
  const [algo, setAlgo] = useState('quick')
  const [seed, setSeed] = useState(1)
  const arr = useMemo(() => { let s = seed * 97; return Array.from({ length: 22 }, () => { s = (s * 16807) % 2147483647; return 5 + (s % 95) }) }, [seed])
  const frames = useMemo(() => genSort(algo, arr), [algo, arr])
  const s = useStepper(frames.length, { ms: 120 })
  const f = frames[Math.min(s.i, frames.length - 1)]
  const info = { bubble: 'Bubble sort O(n²): repeatedly swap adjacent out-of-order pairs; the largest "bubbles" to the end each pass.', insertion: 'Insertion sort O(n²), but O(n) on nearly-sorted data — that’s why TimSort uses it for small runs.', merge: 'Merge sort O(n log n) always, stable, needs O(n) extra space. Java’s TimSort (objects) is merge + insertion.', quick: 'Quick sort O(n log n) average, O(n²) worst, in place. Java uses Dual-Pivot Quicksort for primitive arrays.' }
  return (
    <Viz title="Sorting algorithms visualized" desc="Yellow = comparing, pink = writing/swapping, green = in final position.">
      <div className="controls" style={{ marginTop: 0 }}>{['bubble', 'insertion', 'merge', 'quick'].map((k) => <button key={k} className={'btn small' + (algo === k ? ' on' : '')} onClick={() => { setAlgo(k); s.reset() }}>{k} sort</button>)}<button className="btn small" onClick={() => { setSeed((x) => x + 1); s.reset() }}>🎲 shuffle</button></div>
      <div className="stage" style={{ marginTop: 10 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 220 }}>
          {f.a.map((v, k) => <div key={k} style={{ flex: 1, height: v * 2.1, borderRadius: '6px 6px 0 0', background: f.done.includes(k) ? '#2ee59d' : f.sw.includes(k) ? '#ff6bd6' : f.cmp.includes(k) ? '#ffb547' : '#7c5cff', transition: 'height .1s' }} />)}
        </div>
        <div className="kv"><div>steps <b>{s.i + 1}/{frames.length}</b></div><div>{f.note}</div></div>
      </div>
      <Narration>{rich(info[algo])}</Narration>
      <StepControls s={s} count={frames.length} />
    </Viz>
  )
}

/* ============ Binary search ============ */
export function BinarySearch() {
  const arr = useMemo(() => Array.from({ length: 31 }, (_, i) => i * 3 + 2), [])
  const [target, setTarget] = useState(65)
  const frames = useMemo(() => { const fr = []; let lo = 0, hi = arr.length - 1; while (lo <= hi) { const mid = lo + ((hi - lo) >> 1); fr.push({ lo, hi, mid, note: `lo=${lo}, hi=${hi} → mid=${mid}, arr[mid]=${arr[mid]}. ${arr[mid] === target ? '**Found!**' : arr[mid] < target ? `${arr[mid]} < ${target} → discard LEFT half` : `${arr[mid]} > ${target} → discard RIGHT half`}` }); if (arr[mid] === target) return fr; if (arr[mid] < target) lo = mid + 1; else hi = mid - 1 } fr.push({ lo, hi, mid: -1, note: `lo > hi → **not found** (insertion point = ${lo}).` }); return fr }, [target, arr])
  const s = useStepper(frames.length, { ms: 1400 })
  const f = frames[Math.min(s.i, frames.length - 1)]
  return (
    <Viz title="Binary search — O(log n)" desc={`31 sorted numbers need at most 5 comparisons (log₂ 32). 1 billion elements need only ~30.`}>
      <div className="controls" style={{ marginTop: 0 }}>target: <input className="input" type="number" value={target} onChange={(e) => { setTarget(+e.target.value); s.reset() }} style={{ width: 80 }} /></div>
      <div className="stage" style={{ marginTop: 10, display: 'flex', gap: 3, flexWrap: 'wrap' }}>
        {arr.map((v, k) => <div key={k} style={{ width: 38, padding: '8px 0', textAlign: 'center', borderRadius: 8, fontFamily: 'JetBrains Mono, monospace', fontSize: 12.5, opacity: k < f.lo || k > f.hi ? 0.2 : 1, background: k === f.mid ? (v === target ? '#2ee59d' : '#ffb547') : '#121833', color: k === f.mid ? '#000' : '#fff', border: '1px solid #2b3566', transition: 'all .3s' }}>{v}</div>)}
      </div>
      <Narration>{rich(f.note + ' Pattern also used for "binary search on the answer": smallest capacity / speed that satisfies a condition.')}</Narration>
      <StepControls s={s} count={frames.length} />
    </Viz>
  )
}

/* ============ Graph BFS/DFS ============ */
export function GraphSearch() {
  const R = 12, C = 22
  const [walls, setWalls] = useState(() => new Set(['3,5', '4,5', '5,5', '6,5', '7,5', '8,5', '2,12', '3,12', '4,12', '5,12', '6,12', '9,16', '8,16', '7,16', '6,16', '5,16']))
  const [algo, setAlgo] = useState('bfs')
  const start = '6,1', goal = '5,20'
  const frames = useMemo(() => {
    const seen = new Set([start]), parent = {}, fr = []
    const ds = [start]
    while (ds.length) {
      const cur = algo === 'bfs' ? ds.shift() : ds.pop()
      fr.push({ seen: new Set(seen), cur })
      if (cur === goal) break
      const [r, c] = cur.split(',').map(Number)
      for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
        const nr = r + dr, nc = c + dc, k = nr + ',' + nc
        if (nr < 0 || nc < 0 || nr >= R || nc >= C || walls.has(k) || seen.has(k)) continue
        seen.add(k); parent[k] = cur; ds.push(k)
      }
    }
    const path = new Set(); let p = goal; if (parent[goal]) while (p) { path.add(p); p = parent[p] }
    fr.push({ seen, cur: null, path })
    return fr
  }, [walls, algo])
  const s = useStepper(frames.length, { ms: 40 })
  const f = frames[Math.min(s.i, frames.length - 1)]
  const toggle = (k) => { if (k === start || k === goal) return; setWalls((w) => { const n = new Set(w); n.has(k) ? n.delete(k) : n.add(k); return n }); s.reset() }
  return (
    <Viz title="BFS vs DFS on a grid" desc="Click cells to draw walls. BFS (queue) explores in rings and finds the SHORTEST path in unweighted graphs; DFS (stack) dives deep first.">
      <div className="controls" style={{ marginTop: 0 }}><button className={'btn small' + (algo === 'bfs' ? ' on' : '')} onClick={() => { setAlgo('bfs'); s.reset() }}>BFS (queue)</button><button className={'btn small' + (algo === 'dfs' ? ' on' : '')} onClick={() => { setAlgo('dfs'); s.reset() }}>DFS (stack)</button></div>
      <div className="stage" style={{ marginTop: 10 }}>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${C}, 1fr)`, gap: 2 }}>
          {Array.from({ length: R * C }).map((_, i) => { const k = Math.floor(i / C) + ',' + (i % C); const bg = k === start ? '#2ee59d' : k === goal ? '#ff6bd6' : walls.has(k) ? '#39427a' : f.path?.has(k) ? '#ffb547' : k === f.cur ? '#fff' : f.seen.has(k) ? '#00d4ff55' : '#0b1026'; return <div key={k} onClick={() => toggle(k)} style={{ aspectRatio: '1', borderRadius: 3, background: bg, cursor: 'pointer' }} /> })}
        </div>
        <div className="kv"><div>cells visited <b>{f.seen.size}</b></div>{f.path && <div>path length <b>{f.path.size ? f.path.size - 1 : '∞'}</b></div>}</div>
      </div>
      <Narration>{rich(algo === 'bfs' ? '**BFS** uses a Queue: visit all neighbours at distance 1, then 2, … → guaranteed shortest path (Rotting Oranges, Word Ladder, shortest path in a maze). Time O(V+E).' : '**DFS** uses a Stack/recursion: go as deep as possible, then backtrack. Path found is NOT necessarily shortest. Great for connectivity, cycle detection, topological sort, Number of Islands.')}</Narration>
      <StepControls s={s} count={frames.length} />
    </Viz>
  )
}

/* ============ Sliding window ============ */
export function SlidingWindow() {
  const [str, setStr] = useState('abcabcbbxyzw')
  const frames = useMemo(() => { const fr = []; const last = {}; let l = 0, best = 0, bl = 0; for (let r = 0; r < str.length; r++) { const ch = str[r]; let note = `expand right → '${ch}'`; if (last[ch] !== undefined && last[ch] >= l) { note = `'${ch}' repeats inside window → move left to ${last[ch] + 1}`; l = last[ch] + 1 } last[ch] = r; if (r - l + 1 > best) { best = r - l + 1; bl = l; note += ` → new best length ${best}` } fr.push({ l, r, best, bl, note }) } return fr }, [str])
  const s = useStepper(frames.length, { ms: 1000 })
  const f = frames[Math.min(s.i, frames.length - 1)] || { l: 0, r: -1, best: 0, bl: 0, note: '' }
  return (
    <Viz title="Sliding window — longest substring without repeating characters" desc="Instead of checking all O(n²) substrings, grow the window on the right and shrink it on the left when the condition breaks → O(n).">
      <div className="controls" style={{ marginTop: 0 }}><input className="input" value={str} onChange={(e) => { setStr(e.target.value.slice(0, 20)); s.reset() }} /></div>
      <div className="stage" style={{ marginTop: 10, display: 'flex', gap: 4 }}>
        {str.split('').map((c, k) => <div key={k} style={{ width: 40, height: 46, display: 'grid', placeItems: 'center', borderRadius: 8, fontWeight: 900, fontFamily: 'JetBrains Mono, monospace', background: k >= f.l && k <= f.r ? '#7c5cff55' : '#121833', border: '2px solid ' + (k === f.r ? '#00d4ff' : k === f.l ? '#ff6bd6' : '#2b3566'), transition: 'all .3s' }}>{c}</div>)}
      </div>
      <div className="kv"><div>window <b>"{str.slice(f.l, f.r + 1)}"</b></div><div>best <b>{f.best} ("{str.slice(f.bl, f.bl + f.best)}")</b></div></div>
      <Narration>{rich(f.note + '. A HashMap stores the last index of each character.')}</Narration>
      <StepControls s={s} count={Math.max(1, frames.length)} />
    </Viz>
  )
}

/* ============ TCP / TLS / OSI ============ */
export function Tcp() {
  return <SequenceViz title="TCP 3-way handshake, data transfer & 4-way teardown" desc="How a reliable connection is opened and closed."
    actors={['Client', 'Server']}
    messages={[
      { from: 'Client', to: 'Server', label: 'SYN  seq=100', note: 'Client: "I want to connect, my sequence numbers start at 100." State: SYN_SENT.' },
      { from: 'Server', to: 'Client', label: 'SYN-ACK  seq=300, ack=101', reply: 1, note: 'Server agrees, sends its own starting sequence 300 and acknowledges 100+1. State: SYN_RECEIVED.' },
      { from: 'Client', to: 'Server', label: 'ACK  ack=301', note: 'Client acknowledges → both ESTABLISHED. Cost: **1 round trip** before any data → why connection pooling / keep-alive matters.' },
      { from: 'Client', to: 'Server', label: 'DATA  GET /tickets (seq=101)', note: 'Data is numbered; receiver ACKs; lost packets are **retransmitted**; flow & congestion control adapt the speed.' },
      { from: 'Server', to: 'Client', label: 'ACK + DATA 200 OK', reply: 1, note: 'Response bytes, in order, guaranteed.' },
      { from: 'Client', to: 'Server', label: 'FIN', note: 'Client is done sending.' },
      { from: 'Server', to: 'Client', label: 'ACK', reply: 1, note: 'Server acknowledges (may still send remaining data).' },
      { from: 'Server', to: 'Client', label: 'FIN', reply: 1, note: 'Server is done too.' },
      { from: 'Client', to: 'Server', label: 'ACK', note: 'Client waits in **TIME_WAIT** (2×MSL) so delayed packets don’t confuse a new connection. Many TIME_WAIT sockets = too many short-lived connections → use pooling.' },
    ]} />
}
export function Tls() {
  return <SequenceViz title="TLS 1.3 handshake (HTTPS)" desc="Asymmetric crypto to agree on keys + authenticate the server, then fast symmetric encryption for data. Only 1 round trip in TLS 1.3."
    actors={['Client', 'Server', 'Certificate Authority']}
    messages={[
      { from: 'Client', to: 'Server', label: 'ClientHello: ciphers + key share (ECDHE)', note: 'Client lists supported cipher suites and already sends its **Diffie-Hellman key share** (TLS 1.3 guesses the group to save a round trip).' },
      { from: 'Server', to: 'Client', label: 'ServerHello + key share', reply: 1, note: 'Server picks cipher (e.g. TLS_AES_128_GCM_SHA256) and sends its key share. Both sides can now compute the same **shared secret** — it never travelled over the network.' },
      { from: 'Server', to: 'Client', label: 'Certificate + CertificateVerify (encrypted)', reply: 1, note: 'Server sends its certificate (domain + public key, signed by a CA) and proves it owns the private key by signing the handshake.' },
      { from: 'Client', to: 'Certificate Authority', label: 'verify chain with trusted root CA', note: 'Client checks: signature chain up to a root CA in its trust store, domain name matches, not expired/revoked. Prevents man-in-the-middle.' },
      { from: 'Server', to: 'Client', label: 'Finished', reply: 1, note: 'MAC over the whole handshake to detect tampering.' },
      { from: 'Client', to: 'Server', label: 'Finished + encrypted HTTP request', color: '#2ee59d', note: 'Application data is encrypted with **AES-GCM** (symmetric, fast). Confidentiality + integrity + server authentication. **mTLS**: the client also presents a certificate (service-to-service).' },
    ]} />
}
export function Osi() {
  const L = [['7 Application', 'HTTP: GET /tickets + headers', '#7c5cff'], ['6 Presentation', 'TLS encryption, JSON/UTF-8 encoding', '#b9a8ff'], ['5 Session', 'connection/session management', '#7ce7ff'], ['4 Transport', 'TCP header: src port 51544 → dst port 443, seq, ack', '#00d4ff'], ['3 Network', 'IP header: 10.0.0.5 → 13.233.10.5, TTL', '#2ee59d'], ['2 Data Link', 'Ethernet frame: MAC addresses + checksum', '#ffb547'], ['1 Physical', 'bits as electrical / light / radio signals', '#ff5c7a']]
  const s = useStepper(L.length, { ms: 1300 })
  return (
    <Viz title="OSI model — encapsulation" desc="Your HTTP request is wrapped by each lower layer with its own header, sent as bits, and unwrapped in reverse on the server.">
      <div className="stage">
        {L.map(([n, d, c], k) => <div key={n} style={{ display: 'grid', gridTemplateColumns: '170px 1fr', gap: 12, alignItems: 'center', margin: '6px 0', opacity: k <= s.i ? 1 : 0.25, transition: 'all .4s' }}><b style={{ color: c }}>{n}</b><div style={{ display: 'flex', gap: 3 }}>{L.slice(1, k + 1).reverse().map(([nn, , cc]) => <span key={nn} style={{ padding: '6px 8px', borderRadius: 6, background: cc + '33', border: '1px solid ' + cc, fontSize: 11 }}>{nn.split(' ')[1]} hdr</span>)}<span style={{ padding: '6px 10px', borderRadius: 6, background: '#7c5cff33', border: '1px solid #7c5cff', fontSize: 11.5 }}>{k === 0 ? d : 'HTTP data'}</span></div></div>)}
      </div>
      <Narration>{rich(`**Layer ${L[s.i][0]}**: ${L[s.i][1]}. Backend devs live in layers 7 (HTTP, REST, gRPC) and 4 (TCP/UDP, ports, timeouts). L4 load balancers route on IP/port; L7 load balancers can route on URL path and headers.`)}</Narration>
      <StepControls s={s} count={L.length} />
    </Viz>
  )
}

/* ============ STAR builder ============ */
export function StarBuilder() {
  const [f, setF] = useState({ S: 'Our Trace portal needed employee ESS tickets from Ceipal, which had no sync and data was entered manually.', T: 'I was responsible for integrating the two new Ceipal ESS ticket APIs into the TraceCeipalManager service.', A: 'I built a Quartz job with incremental sync using a last-updated watermark, paginated API calls with timeouts and retries, mapped responses into our domain model and used upserts on the external ticket id so re-runs never duplicate data. I added an audit table and alerts for failures.', R: 'Tickets now sync automatically every 15 minutes, manual entry was eliminated, and failed runs are visible within minutes. I learned how to design idempotent integrations.' })
  const [t, setT] = useState(0)
  const [run, setRun] = useState(false)
  useInterval(() => setT((x) => x + 1), 1000, run)
  const words = Object.values(f).join(' ').split(/\s+/).filter(Boolean).length
  const L = { S: ['Situation', 'Context: project, team, problem (1–2 sentences)', '#7c5cff'], T: ['Task', 'YOUR responsibility / goal', '#00d4ff'], A: ['Action', 'What YOU did, technically and step by step — the longest part (use "I")', '#2ee59d'], R: ['Result', 'Measurable outcome + what you learned', '#ffb547'] }
  return (
    <Viz title="STAR answer builder" desc="Write your story in four parts. Aim for 60–120 seconds when spoken (~150–250 words). Use the timer and read it aloud.">
      <div className="two-col">
        <div>{Object.entries(L).map(([k, [n, hint, c]]) => <div key={k} style={{ marginBottom: 10 }}><b style={{ color: c }}>{k} · {n}</b> <span style={{ fontSize: 12, color: '#8f98c2' }}>{hint}</span><textarea className="input" rows={k === 'A' ? 5 : 2} style={{ width: '100%', marginTop: 4, fontFamily: 'Inter' }} value={f[k]} onChange={(e) => setF((o) => ({ ...o, [k]: e.target.value }))} /></div>)}</div>
        <div className="stage">
          <b>Your answer</b>
          <p style={{ lineHeight: 1.8 }}>{Object.entries(L).map(([k, [, , c]]) => <span key={k} style={{ borderBottom: '2px solid ' + c }}>{f[k]} </span>)}</p>
          <div className="kv"><div>words <b className={words < 120 || words > 280 ? 'warn' : 'ok'}>{words}</b></div><div>≈ spoken <b>{Math.round(words / 2.3)} s</b></div><div>timer <b>{t}s</b></div></div>
          <div className="controls"><button className="btn small primary" onClick={() => setRun((r) => !r)}>{run ? '⏹ Stop' : '🎙️ Practice aloud'}</button><button className="btn small" onClick={() => setT(0)}>reset timer</button><button className="btn small" onClick={() => navigator.clipboard?.writeText(Object.values(f).join(' ')).catch(() => {})}>📋 copy</button></div>
        </div>
      </div>
      <Narration>{rich('Prepare 4–5 stories (a challenge, a bug you debugged, a conflict, a mistake, learning something fast) and reuse them across questions. Interviewers will dig into the **Action** — be ready to explain every technical choice.')}</Narration>
    </Viz>
  )
}
