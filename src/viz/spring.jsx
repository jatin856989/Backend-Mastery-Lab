import { useState, useMemo, useEffect } from 'react'
import { Viz, Narration, StepControls, useStepper, rich, Arrow, Box, SequenceViz, PipelineViz, StateMachineViz } from '../components/engine.jsx'
import { CodePanel } from './java.jsx'

/* ============ IoC container ============ */
const BEANS = {
  ticketController: { x: 450, y: 40, deps: ['ticketService'], type: '@RestController' },
  ticketService: { x: 300, y: 150, deps: ['ticketRepository', 'ceipalClient', 'notificationService'], type: '@Service' },
  notificationService: { x: 650, y: 150, deps: ['emailSender'], type: '@Service' },
  ticketRepository: { x: 120, y: 270, deps: ['dataSource'], type: 'JpaRepository' },
  ceipalClient: { x: 380, y: 270, deps: ['restClient'], type: '@Component' },
  emailSender: { x: 700, y: 270, deps: [], type: '@Component' },
  dataSource: { x: 120, y: 370, deps: [], type: 'auto-config (Hikari)' },
  restClient: { x: 380, y: 370, deps: [], type: '@Bean' },
}
export function IocContainer() {
  const [circular, setCircular] = useState(false)
  const steps = useMemo(() => {
    const beans = JSON.parse(JSON.stringify(BEANS))
    if (circular) beans.notificationService.deps = ['emailSender', 'ticketService']
    const st = {}; Object.keys(beans).forEach((k) => (st[k] = 'none'))
    const out = [{ st: { ...st }, msg: '**Component scan** starts at the package of @SpringBootApplication and finds classes annotated with @Component/@Service/@Repository/@RestController, plus @Bean methods and auto-configurations.' }]
    Object.keys(beans).forEach((k) => (st[k] = 'def'))
    out.push({ st: { ...st }, msg: 'Each one becomes a **BeanDefinition** (class, scope, dependencies) in the registry. Nothing is instantiated yet.' })
    let failed = false
    const create = (name, path) => {
      if (failed) return
      if (st[name] === 'ready') return
      if (st[name] === 'creating') { failed = true; out.push({ st: { ...st, [name]: 'error' }, msg: `💥 **BeanCurrentlyInCreationException**: ${[...path, name].join(' → ')}. Circular dependency with constructor injection! Spring Boot 2.6+ fails at startup. Fix: redesign (extract a third bean), @Lazy, or events.`, err: 1 }); return }
      st[name] = 'creating'
      out.push({ st: { ...st }, cur: name, msg: `Need **${name}**. Its constructor needs: ${beans[name].deps.join(', ') || 'nothing'}. ${beans[name].deps.length ? 'Create those first (depth-first).' : 'Instantiate it now.'}` })
      beans[name].deps.forEach((d) => create(d, [...path, name]))
      if (failed) return
      st[name] = 'ready'
      out.push({ st: { ...st }, cur: name, msg: `✅ **${name}** created via constructor with its dependencies **injected**, then BeanPostProcessors run (AOP proxies wrap it if needed). Stored in the singleton cache.` })
    }
    create('ticketController', [])
    Object.keys(beans).forEach((b) => create(b, []))
    if (!failed) out.push({ st: { ...st }, msg: 'All singletons ready → ApplicationContext refreshed → Tomcat starts accepting requests. Your classes never called `new` — the **container controls creation (IoC)** and **injects dependencies (DI)**.' })
    return { out, beans }
  }, [circular])
  const s = useStepper(steps.out.length, { ms: 1500 })
  const cur = steps.out[Math.min(s.i, steps.out.length - 1)]
  const color = { none: '#2b3566', def: '#8f98c2', creating: '#ffb547', ready: '#2ee59d', error: '#ff5c7a' }
  return (
    <Viz title="IoC container building your dependency graph" desc="Spring reads bean definitions, then creates beans depth-first: dependencies before dependents. Toggle a circular dependency to see startup fail.">
      <div className="controls" style={{ marginTop: 0 }}><button className={'btn small' + (circular ? ' on' : '')} onClick={() => { setCircular((c) => !c); s.reset() }}>{circular ? '✓ ' : ''}NotificationService also needs TicketService (circular)</button></div>
      <div className="stage" style={{ marginTop: 10 }}>
        <svg viewBox="0 0 900 420">
          {Object.entries(steps.beans).flatMap(([n, b]) => b.deps.map((d) => {
            const t = steps.beans[d]
            return <Arrow key={n + d} x1={b.x + 80} y1={b.y + 50} x2={t.x + 80} y2={t.y} color={cur.st[n] === 'error' || cur.st[d] === 'error' ? '#ff5c7a' : '#39427a'} />
          }))}
          {Object.entries(steps.beans).map(([n, b]) => <Box key={n} x={b.x} y={b.y} w={160} h={50} label={n} sub={b.type} color={color[cur.st[n]]} active={cur.st[n] !== 'none' && cur.st[n] !== 'def'} dim={cur.st[n] === 'none'} fs={12.5} />)}
        </svg>
        <div className="legend"><span style={{ '--c': '#8f98c2' }}>definition registered</span><span style={{ '--c': '#ffb547' }}>currently in creation</span><span style={{ '--c': '#2ee59d' }}>ready & injected</span><span style={{ '--c': '#ff5c7a' }}>failure</span></div>
      </div>
      <Narration>{rich(cur.msg)}</Narration>
      <StepControls s={s} count={steps.out.length} />
    </Viz>
  )
}

/* ============ Bean lifecycle ============ */
export function BeanLifecycle() {
  const code = ['@Service', 'public class CeipalSyncService implements InitializingBean, DisposableBean, BeanNameAware {', '  private final CeipalClient client;', '  public CeipalSyncService(CeipalClient c) { this.client = c; } // 1 + 2', '  public void setBeanName(String n) { }                         // 3', '  @PostConstruct void init() { warmUpCache(); }                 // 5', '  public void afterPropertiesSet() { }                          // 5', '  @PreDestroy void stop() { flushPending(); }                   // 9', '  public void destroy() { }                                     // 9', '}']
  const hl = [3, 3, 4, 0, 5, 0, 0, 0, 7]
  return <PipelineViz title="Spring bean lifecycle" desc="From constructor to destruction: the hooks you can use and where AOP proxies are born." perRow={3}
    stages={[{ name: 'Instantiate', sub: 'constructor called', icon: '🏗️' }, { name: 'Populate', sub: 'dependencies injected', icon: '💉' }, { name: 'Aware callbacks', sub: 'BeanNameAware, ContextAware', icon: '🏷️' }, { name: 'BPP before-init', sub: 'postProcessBefore…', icon: '🔧', color: '#ffb547' }, { name: 'Init methods', sub: '@PostConstruct, afterPropertiesSet', icon: '🚦', color: '#2ee59d' }, { name: 'BPP after-init', sub: 'AOP PROXY created here', icon: '🎭', color: '#ff6bd6' }, { name: 'Ready', sub: 'in singleton cache', icon: '✅', color: '#2ee59d' }, { name: 'Context closing', sub: 'shutdown hook', icon: '🛑', color: '#ff5c7a' }, { name: 'Destroy', sub: '@PreDestroy, destroy()', icon: '🧹', color: '#ff5c7a' }]}
    code={(i) => code.map((l, k) => (k === hl[i] ? '▶ ' : '  ') + l).join('\n')}
    steps={[
      { at: 0, note: '**Instantiation**: Spring calls the constructor (via reflection). With constructor injection, dependencies are passed right here.' },
      { at: 1, note: '**Populate properties**: setter/field injection (@Autowired) and @Value happen now. Constructor-injected beans are already complete.' },
      { at: 2, note: '**Aware interfaces**: setBeanName, setBeanFactory, setApplicationContext — rarely needed in modern code.' },
      { at: 3, note: '**BeanPostProcessor.postProcessBeforeInitialization** runs for every bean (this is how @PostConstruct is actually invoked by CommonAnnotationBeanPostProcessor).' },
      { at: 4, note: '**Initialization**: @PostConstruct → afterPropertiesSet() → custom init-method. Safe place to validate config or warm up caches — all dependencies are ready.' },
      { at: 5, note: '**postProcessAfterInitialization**: AbstractAutoProxyCreator wraps the bean in a **proxy** if it has @Transactional, @Async, @Cacheable or aspects. Other beans receive the PROXY, not your object!' },
      { at: 6, note: 'Bean is **ready** and stored in the singleton cache; every injection point gets the same instance.' },
      { at: 7, note: 'App shutdown (SIGTERM, context.close()) → container starts destroying singletons in reverse dependency order.' },
      { at: 8, note: '**Destruction**: @PreDestroy → DisposableBean.destroy() → destroy-method. Release resources, flush buffers. ⚠️ Prototype beans are NOT destroyed by Spring.' },
    ]} />
}

/* ============ AOP proxy & self-invocation ============ */
export function AopProxy() {
  const [scn, setScn] = useState('external')
  const msgs = {
    external: [
      { from: 'Controller', to: 'Proxy', label: 'placeOrder()', note: 'The controller holds a reference to the **proxy** (CGLIB subclass) — not to OrderService itself.' },
      { from: 'Proxy', to: 'DB', label: 'BEGIN (TransactionInterceptor)', note: 'Before advice: TransactionInterceptor gets a connection from Hikari, sets autocommit=false → **transaction started**.' },
      { from: 'Proxy', to: 'OrderService', label: 'invoke target.placeOrder()', note: 'Proxy delegates to the real object.' },
      { from: 'OrderService', to: 'DB', label: 'INSERT order', note: 'Your business code runs inside the transaction.' },
      { from: 'OrderService', to: 'Proxy', label: 'return', reply: 1, note: 'Method returns normally.' },
      { from: 'Proxy', to: 'DB', label: 'COMMIT', note: 'After advice: **commit** (or rollback on RuntimeException).' },
      { from: 'Proxy', to: 'Controller', label: 'result', reply: 1, note: '✅ Works because the call came through the proxy.' },
    ],
    self: [
      { from: 'Controller', to: 'Proxy', label: 'placeOrder()  (no @Transactional)', note: 'placeOrder() itself is not transactional; it internally calls `this.saveAudit()` which IS `@Transactional(REQUIRES_NEW)`.' },
      { from: 'Proxy', to: 'OrderService', label: 'invoke target', note: 'No advice for placeOrder → straight to the real object.' },
      { from: 'OrderService', to: 'OrderService', label: 'this.saveAudit()', color: '#ff5c7a', note: '⚠️ `this` is the **real object**, not the proxy! The call never passes through TransactionInterceptor.' },
      { from: 'OrderService', to: 'DB', label: 'INSERT audit (NO transaction!)', color: '#ff5c7a', note: '❌ @Transactional is **silently ignored** — runs in autocommit mode. Same problem for @Async, @Cacheable, @Retryable. Also: annotations on **private** methods never work.' },
      { from: 'OrderService', to: 'Controller', label: 'return', reply: 1, note: 'Fix: move saveAudit() to **another bean** (AuditService) and inject it; or inject self via @Lazy; or use TransactionTemplate programmatically.' },
    ],
  }
  return (
    <div>
      <div className="controls" style={{ marginTop: 0, marginBottom: 10 }}>
        <button className={'btn small' + (scn === 'external' ? ' on' : '')} onClick={() => setScn('external')}>✅ Call through proxy</button>
        <button className={'btn small' + (scn === 'self' ? ' on' : '')} onClick={() => setScn('self')}>❌ Self-invocation (this.method())</button>
      </div>
      <SequenceViz key={scn} title="Spring AOP proxies & the self-invocation trap" desc="@Transactional, @Async and @Cacheable are implemented by a proxy wrapped around your bean. Calls that skip the proxy skip the feature."
        actors={['Controller', 'Proxy', 'OrderService', 'DB']} messages={msgs[scn]} />
    </div>
  )
}

/* ============ MVC flow ============ */
export function MvcFlow() {
  const [err, setErr] = useState(false)
  const steps = [
    { at: 0, note: 'Client sends `POST /api/tickets` with JSON. Tomcat’s acceptor hands the socket to a **worker thread** from its pool (default 200 threads).' },
    { at: 1, note: '**Servlet Filters** run first (Spring Security chain, CORS, request logging, correlation-id MDC filter). They can reject the request before Spring MVC sees it.' },
    { at: 2, note: '**DispatcherServlet** — the front controller. Every request goes through it.' },
    { at: 3, note: '**HandlerMapping** finds which controller method matches the URL + HTTP method (@PostMapping("/api/tickets")).' },
    { at: 4, note: '**HandlerInterceptor.preHandle()** runs (e.g. timing, tenant checks). Returning false stops the request.' },
    { at: 5, note: '**HandlerAdapter + argument resolvers**: Jackson (HttpMessageConverter) turns the JSON body into your DTO; @Valid triggers Bean Validation; @PathVariable/@RequestParam are bound.' },
    { at: 6, note: 'Your **@RestController** method runs and calls the service layer.' },
    ...(err ? [
      { at: 7, bad: 1, note: 'Service throws `ResourceNotFoundException`…' },
      { at: 8, bad: 1, note: '**HandlerExceptionResolver** → your **@RestControllerAdvice** @ExceptionHandler builds a 404 ProblemDetail JSON. Without it, Boot returns its default error body.' },
    ] : [
      { at: 7, note: 'Service → Repository → MySQL inside a @Transactional boundary. Returns a domain object, mapped to a response DTO.' },
      { at: 8, note: 'Return value goes back through the adapter: **HttpMessageConverter (Jackson)** serialises the DTO to JSON, status 201.' },
    ]),
    { at: 9, note: 'Interceptor postHandle/afterCompletion, then filters unwind, and the response is written to the socket. The Tomcat thread returns to the pool.' },
  ]
  return (
    <div>
      <div className="controls" style={{ marginTop: 0, marginBottom: 10 }}><button className={'btn small' + (err ? ' on' : '')} onClick={() => setErr((e) => !e)}>{err ? '✓ ' : ''}Throw an exception in the service</button></div>
      <PipelineViz key={String(err)} title="Life of a request in Spring MVC" desc="Follow one HTTP request through Tomcat, filters, DispatcherServlet, Jackson and your controller — and back." perRow={5}
        stages={[{ name: 'Tomcat thread', icon: '🐱' }, { name: 'Filter chain', icon: '🧱', sub: 'security, CORS, MDC' }, { name: 'DispatcherServlet', icon: '🚦', color: '#00d4ff' }, { name: 'HandlerMapping', icon: '🗺️' }, { name: 'Interceptor', icon: '🪝', sub: 'preHandle' }, { name: 'Arg resolvers', icon: '🧬', sub: 'Jackson, @Valid' }, { name: 'Controller', icon: '🎮', color: '#2ee59d' }, { name: err ? 'Exception!' : 'Service → DB', icon: err ? '💥' : '🗄️' }, { name: err ? '@ControllerAdvice' : 'Jackson → JSON', icon: err ? '🧯' : '📦' }, { name: 'Response', icon: '📬', sub: err ? '404 ProblemDetail' : '201 Created' }]}
        steps={steps} />
    </div>
  )
}

/* ============ Auto-configuration ============ */
const STARTERS = [
  { id: 'web', label: 'spring-boot-starter-web', cls: 'DispatcherServlet, Tomcat' },
  { id: 'jpa', label: 'spring-boot-starter-data-jpa', cls: 'EntityManager, Hibernate' },
  { id: 'mysql', label: 'mysql-connector-j', cls: 'com.mysql.cj.jdbc.Driver' },
  { id: 'security', label: 'spring-boot-starter-security', cls: 'SecurityFilterChain' },
  { id: 'actuator', label: 'spring-boot-starter-actuator', cls: 'HealthEndpoint' },
  { id: 'redis', label: 'spring-boot-starter-data-redis', cls: 'RedisConnectionFactory' },
  { id: 'quartz', label: 'spring-boot-starter-quartz', cls: 'org.quartz.Scheduler' },
]
export function AutoConfig() {
  const [on, setOn] = useState({ web: true, jpa: true, mysql: true })
  const [own, setOwn] = useState(false)
  const rules = [
    { name: 'ServletWebServerFactoryAutoConfiguration', cond: '@ConditionalOnClass(ServletRequest) + @ConditionalOnWebApplication', ok: on.web, beans: 'TomcatServletWebServerFactory (embedded Tomcat on :8080)' },
    { name: 'DispatcherServletAutoConfiguration', cond: '@ConditionalOnClass(DispatcherServlet)', ok: on.web, beans: 'DispatcherServlet' },
    { name: 'JacksonAutoConfiguration', cond: '@ConditionalOnClass(ObjectMapper)', ok: on.web, beans: 'ObjectMapper' },
    { name: 'DataSourceAutoConfiguration', cond: '@ConditionalOnClass(DataSource) + @ConditionalOnMissingBean(DataSource)', ok: (on.jpa || on.mysql) && !own, why: own ? 'you defined your own DataSource @Bean → yours wins (@ConditionalOnMissingBean)' : !(on.jpa || on.mysql) ? 'no JDBC on classpath' : '', beans: 'HikariDataSource (reads spring.datasource.*)' },
    { name: 'HibernateJpaAutoConfiguration', cond: '@ConditionalOnClass(EntityManager) + DataSource bean present', ok: on.jpa && (on.mysql || own), why: on.jpa && !on.mysql && !own ? 'no DataSource → would fail: "Failed to determine a suitable driver class"' : '', beans: 'EntityManagerFactory, JpaTransactionManager' },
    { name: 'JpaRepositoriesAutoConfiguration', cond: '@ConditionalOnBean(DataSource) + @ConditionalOnClass(JpaRepository)', ok: on.jpa && (on.mysql || own), beans: 'proxies for your Repository interfaces' },
    { name: 'SecurityAutoConfiguration', cond: '@ConditionalOnClass(DefaultAuthenticationEventPublisher)', ok: on.security, beans: 'default SecurityFilterChain (everything requires login + generated password in logs!)' },
    { name: 'HealthEndpointAutoConfiguration', cond: '@ConditionalOnClass(HealthEndpoint)', ok: on.actuator, beans: '/actuator/health (+ DB & Redis health indicators automatically)' },
    { name: 'RedisAutoConfiguration', cond: '@ConditionalOnClass(RedisOperations)', ok: on.redis, beans: 'LettuceConnectionFactory, RedisTemplate, StringRedisTemplate' },
    { name: 'QuartzAutoConfiguration', cond: '@ConditionalOnClass(Scheduler)', ok: on.quartz, beans: 'SchedulerFactoryBean (JDBC job store if spring.quartz.job-store-type=jdbc)' },
  ]
  return (
    <Viz title="Auto-configuration: conditions decide which beans exist" desc="Spring Boot ships hundreds of auto-configuration classes, each guarded by @Conditional annotations. Tick jars on the classpath and watch the Conditions Evaluation Report (run your app with --debug to see the real one).">
      <div className="two-col">
        <div className="stage">
          <b>📦 Classpath (pom.xml)</b>
          {STARTERS.map((st) => <label key={st.id} style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '9px 0', fontSize: 13.5, cursor: 'pointer' }}><input type="checkbox" checked={!!on[st.id]} onChange={(e) => setOn((o) => ({ ...o, [st.id]: e.target.checked }))} /><span className="mono">{st.label}</span></label>)}
          <hr style={{ borderColor: '#232b55' }} />
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5 }}><input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} />I declared my own <span className="mono">@Bean DataSource</span></label>
        </div>
        <div className="stage" style={{ maxHeight: 460, overflow: 'auto' }}>
          <b>📋 Conditions Evaluation Report</b>
          {rules.map((r) => (
            <div key={r.name} className="fade-in" style={{ margin: '8px 0', padding: 10, borderRadius: 10, border: '1px solid ' + (r.ok ? '#2ee59d55' : '#2b3566'), background: r.ok ? '#2ee59d12' : 'transparent', opacity: r.ok ? 1 : 0.6 }}>
              <div style={{ fontWeight: 800, fontSize: 13 }}>{r.ok ? '✅ matched' : '⛔ did not match'} · {r.name}</div>
              <div className="mono" style={{ fontSize: 11, color: '#8f98c2' }}>{r.cond}</div>
              {r.ok ? <div style={{ fontSize: 12, color: '#2ee59d' }}>→ creates {r.beans}</div> : r.why && <div style={{ fontSize: 12, color: '#ffb547' }}>{r.why}</div>}
            </div>
          ))}
        </div>
      </div>
      <Narration>{rich('Key idea: **@ConditionalOnClass** (is the library present?) + **@ConditionalOnMissingBean** (did you define your own?) → Boot only fills the gaps and always backs off when you provide a bean. The list of candidates lives in `META-INF/spring/…AutoConfiguration.imports`.')}</Narration>
    </Viz>
  )
}

/* ============ Boot startup ============ */
export function BootStartup() {
  return <PipelineViz title="What happens inside SpringApplication.run()" desc="From `java -jar app.jar` to 'Started Application in 3.2 seconds'." perRow={4}
    stages={[{ name: 'JarLauncher', icon: '☕', sub: 'fat jar class loader' }, { name: 'Detect app type', icon: '🔎', sub: 'servlet / reactive' }, { name: 'Environment', icon: '🌍', sub: 'properties & profiles' }, { name: 'Create context', icon: '🧰' }, { name: 'Load definitions', icon: '📇', sub: 'scan + auto-config' }, { name: 'Refresh context', icon: '🔄', sub: 'create singletons' }, { name: 'Start Tomcat', icon: '🐱', sub: 'port 8080' }, { name: 'Runners & Ready', icon: '✅', sub: 'ApplicationReadyEvent', color: '#2ee59d' }]}
    steps={[
      { at: 0, note: '`java -jar` runs Spring Boot’s **JarLauncher**, which builds a class loader able to read nested jars in BOOT-INF/lib, then calls your main().' },
      { at: 1, note: '`SpringApplication.run()` checks the classpath: Servlet API present → **SERVLET** app; only WebFlux → REACTIVE; neither → plain app.' },
      { at: 2, note: 'Prepares the **Environment**: command-line args > env variables > application-{profile}.yml > application.yml. Active profiles resolved. Banner printed.' },
      { at: 3, note: 'Creates the **ApplicationContext** (AnnotationConfigServletWebServerApplicationContext) and runs ApplicationContextInitializers.' },
      { at: 4, note: '**Component scan** + **auto-configuration import** register BeanDefinitions; @Conditional checks are evaluated.' },
      { at: 5, note: '**refresh()**: BeanFactoryPostProcessors, then every non-lazy singleton is created, injected, initialised and proxied. Most startup time is spent here.' },
      { at: 6, note: 'The embedded **web server starts** and binds the port; DispatcherServlet registered.' },
      { at: 7, note: '**CommandLineRunner / ApplicationRunner** beans run, then **ApplicationReadyEvent** is published → the app is ready (readiness probe turns UP).' },
    ]} />
}

/* ============ HTTP journey ============ */
export function HttpJourney() {
  return <SequenceViz title="Journey of an HTTP request" desc="What happens between `curl https://api.trace.com/tickets/42` and the JSON response."
    actors={['Client', 'DNS', 'Load Balancer', 'Spring Boot', 'MySQL']}
    messages={[
      { from: 'Client', to: 'DNS', label: 'api.trace.com ?', note: '**DNS lookup**: browser/OS cache → resolver → root → .com → authoritative server. Result is cached for its TTL.' },
      { from: 'DNS', to: 'Client', label: '13.233.10.5', reply: 1, note: 'IP address of the load balancer.' },
      { from: 'Client', to: 'Load Balancer', label: 'TCP SYN / SYN-ACK / ACK', note: '**TCP 3-way handshake** opens a reliable connection (1 round trip).' },
      { from: 'Client', to: 'Load Balancer', label: 'TLS handshake', color: '#ffb547', note: '**TLS 1.3 handshake** (1 round trip): certificate verified, session keys agreed. Load balancer usually terminates TLS.' },
      { from: 'Client', to: 'Load Balancer', label: 'GET /tickets/42  Authorization: Bearer…', note: 'Encrypted HTTP request. Keep-alive lets later requests reuse this connection.' },
      { from: 'Load Balancer', to: 'Spring Boot', label: 'forward to healthy pod', note: 'L7 load balancer picks a healthy instance (round robin / least connections) and adds X-Forwarded-For.' },
      { from: 'Spring Boot', to: 'MySQL', label: 'SELECT * FROM ticket WHERE id=42', note: 'Filters → DispatcherServlet → controller → service → repository. Connection borrowed from HikariCP.' },
      { from: 'MySQL', to: 'Spring Boot', label: 'row', reply: 1, note: 'Primary-key lookup through the clustered B+ tree index → ~1 ms.' },
      { from: 'Spring Boot', to: 'Load Balancer', label: '200 OK {json}', reply: 1, note: 'Jackson serialises the DTO. Status code + headers (Content-Type, Cache-Control, ETag).' },
      { from: 'Load Balancer', to: 'Client', label: '200 OK {json}', reply: 1, note: 'Response travels back. Total latency = DNS + TCP + TLS + server time + transfer.' },
    ]} />
}

/* ============ Idempotency ============ */
export function Idempotency() {
  const [key, setKey] = useState(false)
  const base = [
    { from: 'Client', to: 'Payment API', label: `POST /payments ₹500${key ? '  Idempotency-Key: 7f3a…' : ''}`, note: key ? 'Client generates a UUID **Idempotency-Key** once per logical operation and sends it.' : 'Client sends a payment request without any key.' },
    ...(key ? [{ from: 'Payment API', to: 'DB', label: 'INSERT key 7f3a (unique)', note: 'Server stores the key first (unique constraint / Redis SETNX).' }] : []),
    { from: 'Payment API', to: 'DB', label: 'charge ₹500', note: 'Money is charged.' },
    { from: 'Payment API', to: 'Client', label: '201 Created', reply: 1, color: '#ff5c7a', note: '…but the response is **lost** (network timeout). The client does not know if it worked.' },
    { from: 'Client', to: 'Payment API', label: `RETRY POST /payments${key ? '  Key: 7f3a…' : ''}`, color: '#ffb547', note: 'Client retries — correct behaviour for a timeout.' },
    ...(key ? [
      { from: 'Payment API', to: 'DB', label: 'key 7f3a exists → load saved result', note: 'Key already exists → **do not charge again**; return the stored response.' },
      { from: 'Payment API', to: 'Client', label: '201 Created (same payment id)', reply: 1, color: '#2ee59d', note: '✅ Charged exactly once. POST became **idempotent**.' },
    ] : [
      { from: 'Payment API', to: 'DB', label: 'charge ₹500 AGAIN', color: '#ff5c7a', note: '❌ Server cannot tell it is a retry → **customer charged twice**.' },
      { from: 'Payment API', to: 'Client', label: '201 Created', reply: 1, note: 'Fix: idempotency keys, or for sync jobs an **upsert by external id** so re-running is safe.' },
    ]),
  ]
  return (
    <div>
      <div className="controls" style={{ marginTop: 0, marginBottom: 10 }}>
        <button className={'btn small' + (!key ? ' on' : '')} onClick={() => setKey(false)}>❌ Without Idempotency-Key</button>
        <button className={'btn small' + (key ? ' on' : '')} onClick={() => setKey(true)}>✅ With Idempotency-Key</button>
      </div>
      <SequenceViz key={String(key)} title="Making POST safe to retry" desc="Timeouts happen. Retries are necessary. Without idempotency, retries create duplicates." actors={['Client', 'Payment API', 'DB']} messages={base} />
    </div>
  )
}

/* ============ Pagination ============ */
export function Pagination() {
  const [page, setPage] = useState(3)
  const size = 4, rows = 28
  const offset = page * size
  return (
    <Viz title="Offset vs keyset (cursor) pagination" desc="`LIMIT 4 OFFSET n` makes the DB read and throw away n rows. Keyset uses the index to jump straight to the last-seen id.">
      <div className="controls" style={{ marginTop: 0 }}>
        <label style={{ fontSize: 13 }}>page <b>{page + 1}</b></label>
        <input type="range" min={0} max={6} value={page} onChange={(e) => setPage(+e.target.value)} />
      </div>
      <div className="two-col" style={{ marginTop: 10 }}>
        {[['offset', `SELECT * FROM ticket ORDER BY id LIMIT ${size} OFFSET ${offset}`], ['keyset', `SELECT * FROM ticket WHERE id > ${offset} ORDER BY id LIMIT ${size}`]].map(([m, sql]) => (
          <div key={m} className="stage">
            <b>{m === 'offset' ? 'Offset pagination' : 'Keyset pagination'}</b>
            <div className="code" style={{ margin: '8px 0', fontSize: 11.5 }}>{sql}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4 }}>
              {Array.from({ length: rows }).map((_, k) => {
                const ret = k >= offset && k < offset + size
                const scanned = m === 'offset' ? k < offset : false
                return <div key={k} style={{ padding: '6px 0', textAlign: 'center', borderRadius: 6, fontSize: 11.5, fontFamily: 'JetBrains Mono, monospace', background: ret ? '#2ee59d44' : scanned ? '#ff5c7a33' : '#121833', border: '1px solid ' + (ret ? '#2ee59d' : scanned ? '#ff5c7a66' : '#232b55') }}>{k + 1}</div>
              })}
            </div>
            <div className="kv"><div>rows read <b className={m === 'offset' && offset > 8 ? 'bad' : 'ok'}>{m === 'offset' ? offset + size : size}</b></div><div>at page 50,000 of 1M rows <b className={m === 'offset' ? 'bad' : 'ok'}>{m === 'offset' ? '~200,000 read' : '4 read'}</b></div></div>
          </div>
        ))}
      </div>
      <div className="legend"><span style={{ '--c': '#ff5c7a' }}>read then discarded</span><span style={{ '--c': '#2ee59d' }}>returned</span></div>
      <Narration>{rich('Offset is simple and supports "jump to page 7", but gets slower on deep pages and can **skip/duplicate rows** if data changes between requests. Keyset (`WHERE id > :lastId`) is O(log n) via the index and stable — ideal for feeds and for **syncing large datasets** (e.g. Ceipal imports). Spring Data: `Pageable` (offset) or `ScrollPosition`/`Window` (keyset, Spring Data 3.1+).')}</Narration>
    </Viz>
  )
}

/* ============ Entity states ============ */
export function EntityStates() {
  return <StateMachineViz title="JPA entity lifecycle states" desc="An entity moves between Transient, Managed, Detached and Removed. Only MANAGED entities are tracked by dirty checking."
    initial="T" height={380}
    states={{ T: { x: 130, y: 90, label: 'TRANSIENT', color: '#8f98c2', note: '`new Ticket()` — a plain Java object. Hibernate does not know it. No id yet.' }, M: { x: 450, y: 190, label: 'MANAGED', color: '#2ee59d' }, D: { x: 770, y: 90, label: 'DETACHED', color: '#ffb547' }, R: { x: 450, y: 330, label: 'REMOVED', color: '#ff5c7a' }, DB: { x: 770, y: 310, label: 'DELETED', color: '#7c5cff' } }}
    transitions={[{ from: 'T', to: 'M', label: 'persist()' }, { from: 'M', to: 'D', label: 'tx ends / detach()', off: -12 }, { from: 'D', to: 'M', label: 'merge()', off: -12 }, { from: 'M', to: 'R', label: 'remove()', off: -12 }, { from: 'R', to: 'M', label: 'persist()', off: -12 }, { from: 'R', to: 'DB', label: 'flush/commit' }]}
    actions={[
      { label: 'em.persist(ticket)', from: ['T', 'R'], to: 'M', note: '**MANAGED**: now in the persistence context (first-level cache). INSERT will be sent at flush (IDENTITY ids insert immediately). Any change to its fields is now tracked.' },
      { label: 'ticket.setStatus("CLOSED")', from: ['M'], to: 'M', note: 'Managed entity changed → at commit Hibernate compares it with the snapshot (**dirty checking**) and issues `UPDATE ticket SET status=?` automatically. No save() call needed!' },
      { label: 'transaction commits', from: ['M'], to: 'D', note: 'Persistence context closed → entity is **DETACHED**. Changes are no longer tracked. Accessing an uninitialised lazy collection now → LazyInitializationException.' },
      { label: 'ticket.setTitle("x") (detached)', from: ['D'], to: 'D', note: '❗ Changing a detached entity does nothing to the DB. It must be merged.' },
      { label: 'em.merge(ticket)', from: ['D'], to: 'M', note: '**merge()** copies the detached state onto a managed instance (loaded by id) and returns THAT managed copy. Spring Data `save()` calls merge for non-new entities.' },
      { label: 'em.remove(ticket)', from: ['M'], to: 'R', note: '**REMOVED**: scheduled for deletion. Can be persisted again before flush.' },
      { label: 'flush / commit', from: ['R'], to: 'DB', note: '`DELETE FROM ticket WHERE id=?` executed. Object is now just a Java object again.' },
    ]} />
}

/* ============ N+1 ============ */
export function NPlusOne() {
  const [mode, setMode] = useState('lazy')
  const N = 5
  const queries = useMemo(() => {
    if (mode === 'lazy') return [{ sql: 'SELECT * FROM ticket WHERE status = \'OPEN\'', note: 'Query 1: load 5 tickets. employee is a LAZY proxy.' }, ...Array.from({ length: N }, (_, k) => ({ sql: `SELECT * FROM employee WHERE id = ${101 + k}`, note: `Loop touches ticket.getEmployee().getName() for ticket ${k + 1} → proxy initialises → **extra query #${k + 2}**.`, bad: 1 }))]
    if (mode === 'fetch') return [{ sql: 'SELECT t.*, e.* FROM ticket t\n  JOIN employee e ON e.id = t.employee_id\n WHERE t.status = \'OPEN\'', note: '`@Query("select t from Ticket t join fetch t.employee where t.status = :s")` → **ONE query** returns tickets + employees.' }]
    if (mode === 'graph') return [{ sql: 'SELECT t.*, e.* FROM ticket t\n  LEFT JOIN employee e ON e.id = t.employee_id\n WHERE t.status = \'OPEN\'', note: '`@EntityGraph(attributePaths = "employee")` on the repository method → same single join, no JPQL needed.' }]
    return [{ sql: 'SELECT * FROM ticket WHERE status = \'OPEN\'', note: 'Query 1: tickets.' }, { sql: 'SELECT * FROM employee WHERE id IN (101,102,103,104,105)', note: '`hibernate.default_batch_fetch_size=50` → lazy proxies are loaded in **batches with IN (...)** → 2 queries instead of N+1. Great for collections where JOIN FETCH would multiply rows.' }]
  }, [mode])
  const s = useStepper(queries.length, { ms: 1200 })
  return (
    <Viz title="The N+1 query problem" desc="for (Ticket t : repo.findByStatus(OPEN)) print(t.getEmployee().getName()); — looks innocent, but how many SQL queries does it run?">
      <div className="controls" style={{ marginTop: 0 }}>{[['lazy', '❌ Lazy loop (N+1)'], ['fetch', '✅ JOIN FETCH'], ['graph', '✅ @EntityGraph'], ['batch', '✅ @BatchSize']].map(([k, l]) => <button key={k} className={'btn small' + (mode === k ? ' on' : '')} onClick={() => { setMode(k); s.reset() }}>{l}</button>)}</div>
      <div className="two-col" style={{ marginTop: 10 }}>
        <div className="stage">
          <b>SQL log (spring.jpa.show-sql=true)</b>
          {queries.slice(0, s.i + 1).map((q, k) => <div key={k} className="code fade-in" style={{ marginTop: 6, fontSize: 11.5, borderColor: q.bad ? '#ff5c7a88' : '#2ee59d55' }}>{`-- query ${k + 1}\n${q.sql}`}</div>)}
        </div>
        <div className="stage" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 80, fontWeight: 900, color: queries.length > 2 ? '#ff5c7a' : '#2ee59d' }}>{s.i + 1}</div>
          <div>queries so far (total {queries.length})</div>
          <div className="kv" style={{ justifyContent: 'center' }}><div>with 1,000 tickets <b className={mode === 'lazy' ? 'bad' : 'ok'}>{mode === 'lazy' ? '1,001 queries' : mode === 'batch' ? '21 queries' : '1 query'}</b></div><div>est. time @2ms <b>{mode === 'lazy' ? '~2 s' : mode === 'batch' ? '~42 ms' : '~5 ms'}</b></div></div>
        </div>
      </div>
      <Narration>{rich(queries[Math.min(s.i, queries.length - 1)].note)}</Narration>
      <StepControls s={s} count={queries.length} />
    </Viz>
  )
}

/* ============ Transaction propagation ============ */
const TXS = {
  required: { code: ['@Transactional', 'void syncTickets() {', '  repo.saveAll(tickets);', '  try { auditService.log("sync"); }', '  catch (RuntimeException e) { /* ignore */ }', '}', '', '// AuditService', '@Transactional  // REQUIRED (default)', 'void log(String m) {', '  auditRepo.save(new Audit(m));', '  throw new RuntimeException("audit failed");', '}'], steps: [
    { l: 1, tx: [{ n: 'TX-1 (outer)', st: 'active' }], msg: 'syncTickets() starts **TX-1** (connection #1, autocommit off).' },
    { l: 3, tx: [{ n: 'TX-1 (outer)', st: 'active', w: 'tickets saved' }], msg: 'saveAll runs inside TX-1.' },
    { l: 9, tx: [{ n: 'TX-1 (outer + inner)', st: 'active', w: 'tickets + audit' }], msg: 'auditService.log() is **REQUIRED** → it **joins TX-1** (same connection). No new transaction.' },
    { l: 12, tx: [{ n: 'TX-1', st: 'rollback-only', w: 'marked rollback-only!' }], msg: 'Inner method throws RuntimeException → proxy marks the **shared** TX-1 as **rollback-only**.' },
    { l: 5, tx: [{ n: 'TX-1', st: 'rollback-only' }], msg: 'Outer code catches and ignores the exception… and tries to commit.' },
    { l: 6, tx: [{ n: 'TX-1', st: 'rolled back' }], msg: '💥 **UnexpectedRollbackException**: "Transaction silently rolled back because it has been marked as rollback-only". Tickets are NOT saved! Catching an exception from a REQUIRED method does not save the outer tx.' },
  ] },
  new: { code: ['@Transactional', 'void syncTickets() {', '  auditService.log("sync started");', '  repo.saveAll(tickets);', '  throw new SyncException("Ceipal down");', '}', '', '// AuditService', '@Transactional(propagation = REQUIRES_NEW)', 'void log(String m) {', '  auditRepo.save(new Audit(m));', '}'], steps: [
    { l: 1, tx: [{ n: 'TX-1 (outer)', st: 'active' }], msg: 'syncTickets() starts **TX-1**.' },
    { l: 9, tx: [{ n: 'TX-1', st: 'suspended' }, { n: 'TX-2 (REQUIRES_NEW)', st: 'active' }], msg: '**REQUIRES_NEW** suspends TX-1 and opens an **independent TX-2 on a second connection** (needs 2 pool connections!).' },
    { l: 11, tx: [{ n: 'TX-1', st: 'suspended' }, { n: 'TX-2', st: 'committed', w: 'audit row' }], msg: 'log() returns → **TX-2 commits immediately**. The audit row is now permanent.' },
    { l: 4, tx: [{ n: 'TX-1', st: 'active', w: 'tickets' }, { n: 'TX-2', st: 'committed', w: 'audit row' }], msg: 'TX-1 resumes, saves tickets…' },
    { l: 5, tx: [{ n: 'TX-1', st: 'rolled back' }, { n: 'TX-2', st: 'committed', w: 'audit row ✔' }], msg: 'RuntimeException → **TX-1 rolls back**, but the audit log written in TX-2 **survives**. Perfect for audit/error logs. ⚠️ Remember checked exceptions do NOT roll back unless rollbackFor = Exception.class.' },
  ] },
}
export function TxPropagation() {
  const [m, setM] = useState('required')
  const d = TXS[m]
  const s = useStepper(d.steps.length, { ms: 2300 })
  const st = d.steps[Math.min(s.i, d.steps.length - 1)]
  const c = { active: '#00d4ff', suspended: '#8f98c2', committed: '#2ee59d', 'rolled back': '#ff5c7a', 'rollback-only': '#ffb547' }
  return (
    <Viz title="@Transactional propagation: REQUIRED vs REQUIRES_NEW" desc="Two classic interview scenarios that surprise people in production.">
      <div className="controls" style={{ marginTop: 0 }}><button className={'btn small' + (m === 'required' ? ' on' : '')} onClick={() => { setM('required'); s.reset() }}>REQUIRED + caught exception</button><button className={'btn small' + (m === 'new' ? ' on' : '')} onClick={() => { setM('new'); s.reset() }}>REQUIRES_NEW audit log</button></div>
      <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 14, marginTop: 10 }}>
        <CodePanel lines={d.code} hl={st.l} />
        <div className="stage">
          <b>Transactions & connections</b>
          {st.tx.map((t) => <div key={t.n} className="fade-in" style={{ marginTop: 10, padding: 14, borderRadius: 12, border: '2px solid ' + c[t.st], background: c[t.st] + '18' }}><b>{t.n}</b><div className="pill" style={{ color: c[t.st], marginTop: 6 }}>{t.st.toUpperCase()}</div>{t.w && <div style={{ fontSize: 12.5, marginTop: 6 }}>pending writes: {t.w}</div>}</div>)}
        </div>
      </div>
      <Narration>{rich(st.msg)}</Narration>
      <StepControls s={s} count={d.steps.length} />
    </Viz>
  )
}

/* ============ Optimistic locking ============ */
export function OptimisticLock() {
  return <SequenceViz title="Optimistic locking with @Version" desc="Two users edit the same ticket. Without locking, the last write silently wins (lost update). With @Version, the second update fails safely."
    actors={['Alice', 'Bob', 'App (Hibernate)', 'MySQL']}
    messages={[
      { from: 'Alice', to: 'App (Hibernate)', label: 'GET ticket 42', note: 'Alice opens ticket 42.' },
      { from: 'App (Hibernate)', to: 'MySQL', label: 'SELECT … → status=OPEN, version=3', note: 'Entity has `@Version private int version;` → current version = 3.' },
      { from: 'Bob', to: 'App (Hibernate)', label: 'GET ticket 42', note: 'Bob opens the same ticket — also sees version 3.' },
      { from: 'Alice', to: 'App (Hibernate)', label: 'set status = CLOSED', note: 'Alice saves first.' },
      { from: 'App (Hibernate)', to: 'MySQL', label: 'UPDATE … SET status=CLOSED, version=4 WHERE id=42 AND version=3', color: '#2ee59d', note: 'Hibernate adds `AND version = 3` and increments the version. **1 row updated** ✔.' },
      { from: 'Bob', to: 'App (Hibernate)', label: 'set priority = HIGH', note: 'Bob saves his stale copy (version 3).' },
      { from: 'App (Hibernate)', to: 'MySQL', label: 'UPDATE … WHERE id=42 AND version=3', color: '#ff5c7a', note: 'Row now has version 4 → **0 rows updated**.' },
      { from: 'App (Hibernate)', to: 'Bob', label: 'OptimisticLockException → 409 Conflict', reply: 1, color: '#ff5c7a', note: 'Hibernate throws **ObjectOptimisticLockingFailureException**. Return 409 "ticket changed, please reload", or retry automatically. No DB locks were held while users were thinking → great for web apps. For high-contention rows (wallet balance) use pessimistic `SELECT … FOR UPDATE`.' },
    ]} />
}

/* ============ Security filter chain ============ */
export function SecurityChain() {
  const [scn, setScn] = useState('ok')
  const S = {
    ok: { stop: 6, steps: [0, 1, 2, 3, 4, 5, 6], notes: ['Request `GET /api/admin/tickets` with `Authorization: Bearer eyJ…`.', '**DelegatingFilterProxy → FilterChainProxy** picks the matching SecurityFilterChain.', 'CorsFilter / CsrfFilter (CSRF disabled for stateless JWT APIs).', '**BearerTokenAuthenticationFilter** extracts the JWT and asks the AuthenticationManager → JwtAuthenticationProvider verifies **signature + expiry + issuer**.', 'Valid → an `Authentication` (user + authorities ROLE_ADMIN) is stored in the **SecurityContextHolder** (ThreadLocal).', '**AuthorizationFilter**: rule `/api/admin/** hasRole(ADMIN)` → granted.', '✅ Request reaches DispatcherServlet → controller. `@PreAuthorize` checks can run again at method level.'] },
    none: { stop: 5, bad: 1, steps: [0, 1, 2, 3, 5, 7], notes: ['Request without Authorization header.', 'FilterChainProxy selects the chain.', 'CORS/CSRF filters pass.', 'No bearer token → filter does nothing → user is **anonymous**.', 'AuthorizationFilter: anonymous user on protected URL → AccessDeniedException…', '**ExceptionTranslationFilter** → AuthenticationEntryPoint → **401 Unauthorized** (+ WWW-Authenticate header).'] },
    expired: { stop: 3, bad: 1, steps: [0, 1, 2, 3, 7], notes: ['Request with an expired JWT.', 'FilterChainProxy selects the chain.', 'CORS/CSRF pass.', 'JwtDecoder: `exp` is in the past → **JwtValidationException** → authentication fails.', '**401 Unauthorized** — client should use its refresh token to get a new access token.'] },
    role: { stop: 5, bad: 1, steps: [0, 1, 2, 3, 4, 5, 7], notes: ['Valid JWT, but user only has ROLE_USER.', 'Chain selected.', 'CORS/CSRF pass.', 'Token valid → authenticated.', 'Authentication saved in SecurityContext.', 'AuthorizationFilter: hasRole(ADMIN) ✗ → AccessDeniedException.', 'ExceptionTranslationFilter → AccessDeniedHandler → **403 Forbidden** (authenticated, but not allowed).'] },
  }[scn]
  const stages = [{ name: 'HTTP request', icon: '📨' }, { name: 'FilterChainProxy', icon: '⛓️' }, { name: 'CORS / CSRF', icon: '🛡️' }, { name: 'Bearer token filter', icon: '🎫', sub: 'verify JWT' }, { name: 'SecurityContext', icon: '👤', sub: 'ThreadLocal' }, { name: 'AuthorizationFilter', icon: '🚧', sub: 'role rules' }, { name: 'Controller', icon: '✅', color: '#2ee59d' }, { name: scn === 'role' ? '403 Forbidden' : '401 Unauthorized', icon: '⛔', color: '#ff5c7a' }]
  return (
    <div>
      <div className="controls" style={{ marginTop: 0, marginBottom: 10 }}>{[['ok', '✅ Valid admin JWT'], ['none', 'No token'], ['expired', 'Expired token'], ['role', 'Wrong role']].map(([k, l]) => <button key={k} className={'btn small' + (scn === k ? ' on' : '')} onClick={() => setScn(k)}>{l}</button>)}</div>
      <PipelineViz key={scn} title="Spring Security filter chain" desc="Security is a chain of servlet filters in front of DispatcherServlet. Pick a scenario and follow the request." perRow={4} stages={stages}
        steps={S.steps.map((at, k) => ({ at, note: S.notes[k], bad: S.bad && at === 7 }))} />
    </div>
  )
}

/* ============ JWT lab (real HMAC-SHA256 in the browser) ============ */
const b64u = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const b64uStr = (str) => b64u(new TextEncoder().encode(str))
const fromB64u = (s) => { try { return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0))) } catch { return '⚠️ invalid base64' } }
async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64u(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)))
}
export function JwtLab() {
  const now = Math.floor(Date.now() / 1000)
  const [header] = useState('{"alg":"HS256","typ":"JWT"}')
  const [payload, setPayload] = useState(JSON.stringify({ sub: 'ankit', roles: ['ROLE_USER'], iat: now, exp: now + 900 }, null, 1))
  const [secret, setSecret] = useState('my-256-bit-server-secret')
  const [token, setToken] = useState('')
  const [verify, setVerify] = useState('')
  const [vres, setVres] = useState(null)
  useEffect(() => {
    let ok = true
    try { JSON.parse(payload) } catch { return }
    const h = b64uStr(header), p = b64uStr(JSON.stringify(JSON.parse(payload)))
    hmac(secret, h + '.' + p).then((sig) => { if (ok) { const t = `${h}.${p}.${sig}`; setToken(t); setVerify(t) } })
    return () => { ok = false }
  }, [header, payload, secret])
  useEffect(() => {
    const parts = verify.split('.')
    if (parts.length !== 3) { setVres({ ok: false, msg: 'A JWT must have 3 parts: header.payload.signature' }); return }
    hmac(secret, parts[0] + '.' + parts[1]).then((sig) => {
      let p = {}; try { p = JSON.parse(fromB64u(parts[1])) } catch { /* ignore */ }
      const expired = p.exp && p.exp < Math.floor(Date.now() / 1000)
      if (sig !== parts[2]) setVres({ ok: false, msg: '❌ Signature INVALID — the payload or header was modified (or wrong secret). Server rejects with 401.', p })
      else if (expired) setVres({ ok: false, msg: '⏰ Signature valid but token EXPIRED (exp in the past) → 401.', p })
      else setVres({ ok: true, msg: '✅ Signature valid & not expired → user authenticated without any DB lookup (stateless).', p })
    })
  }, [verify, secret])
  const [h, p, sg] = token.split('.')
  const tamper = () => { const parts = verify.split('.'); const pl = JSON.parse(fromB64u(parts[1])); pl.roles = ['ROLE_ADMIN']; setVerify(parts[0] + '.' + b64uStr(JSON.stringify(pl)) + '.' + parts[2]) }
  return (
    <Viz title="JWT lab — real HMAC-SHA256 signing in your browser" desc="Edit the payload or secret and the token is re-signed live using the Web Crypto API. Then play attacker: change your role in the token and see verification fail.">
      <div className="two-col">
        <div>
          <b>Header</b><div className="code" style={{ color: '#ff6bd6' }}>{header}</div>
          <b style={{ display: 'block', marginTop: 10 }}>Payload (claims) — editable</b>
          <textarea className="input" rows={7} style={{ width: '100%', color: '#c8bbff' }} value={payload} onChange={(e) => setPayload(e.target.value)} />
          <b style={{ display: 'block', marginTop: 10 }}>Server secret (never leaves the server)</b>
          <input className="input" style={{ width: '100%', color: '#00d4ff' }} value={secret} onChange={(e) => setSecret(e.target.value)} />
        </div>
        <div>
          <b>Encoded token</b>
          <div className="code" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}><span style={{ color: '#ff6bd6' }}>{h}</span>.<span style={{ color: '#c8bbff' }}>{p}</span>.<span style={{ color: '#00d4ff' }}>{sg}</span></div>
          <p style={{ fontSize: 12.5, color: '#8f98c2' }}>signature = HMACSHA256(base64url(header) + "." + base64url(payload), secret). The payload is only **encoded**, not encrypted — anyone can read it, so never put secrets inside.</p>
          <b>Token received by the API (try editing it)</b>
          <textarea className="input" rows={4} style={{ width: '100%', wordBreak: 'break-all' }} value={verify} onChange={(e) => setVerify(e.target.value)} />
          <div className="controls"><button className="btn small" onClick={tamper}>😈 Change role to ADMIN in token</button><button className="btn small" onClick={() => setVerify(token)}>Restore</button></div>
        </div>
      </div>
      {vres && <Narration><span className={vres.ok ? 'ok' : 'bad'}>{vres.msg}</span>{vres.p && <div className="mono" style={{ fontSize: 12, marginTop: 6, color: '#8f98c2' }}>decoded claims: {JSON.stringify(vres.p)}</div>}</Narration>}
    </Viz>
  )
}

/* ============ OAuth2 ============ */
export function OAuthFlow() {
  return <SequenceViz title="OAuth 2.0 Authorization Code flow + PKCE (with OIDC login)" desc="How 'Login with Google/Keycloak' works and how your Spring Boot API (resource server) validates the token."
    actors={['User', 'Frontend app', 'Auth Server', 'Your API']}
    messages={[
      { from: 'User', to: 'Frontend app', label: 'click "Login"', note: 'User wants to log in.' },
      { from: 'Frontend app', to: 'Frontend app', label: 'make code_verifier + code_challenge', note: '**PKCE** (Proof Key for Code Exchange): app creates a random `code_verifier` and sends only its SHA-256 hash (`code_challenge`).' },
      { from: 'Frontend app', to: 'Auth Server', label: 'redirect /authorize?client_id&scope=openid&code_challenge', note: 'Browser is redirected to the authorization server (Keycloak, Okta, Google).' },
      { from: 'User', to: 'Auth Server', label: 'enter password + consent', note: 'The user types the password **only at the auth server** — your app never sees it.' },
      { from: 'Auth Server', to: 'Frontend app', label: 'redirect back with ?code=XYZ', reply: 1, note: 'A short-lived, one-time **authorization code** comes back via redirect.' },
      { from: 'Frontend app', to: 'Auth Server', label: 'POST /token code + code_verifier', note: 'App exchanges the code. The server hashes code_verifier and compares to code_challenge → a stolen code is useless without the verifier.' },
      { from: 'Auth Server', to: 'Frontend app', label: 'access_token (JWT) + id_token + refresh_token', reply: 1, note: '**access_token** to call APIs, **id_token** (OIDC) with user identity, **refresh_token** to renew silently.' },
      { from: 'Frontend app', to: 'Your API', label: 'GET /tickets  Authorization: Bearer <access_token>', note: 'Calls your Spring Boot API.' },
      { from: 'Your API', to: 'Auth Server', label: 'fetch JWKS public keys (cached)', note: '`spring-boot-starter-oauth2-resource-server` downloads the auth server’s public keys once (jwk-set-uri) and caches them.' },
      { from: 'Your API', to: 'Frontend app', label: '200 OK', reply: 1, note: 'Signature (RS256), exp, issuer, audience verified locally → scopes/roles mapped to authorities → response. Service-to-service calls use the **Client Credentials** grant instead.' },
    ]} />
}
