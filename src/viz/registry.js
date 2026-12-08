import { lazy } from 'react'
const g = (loader, name) => lazy(() => loader().then((m) => ({ default: m[name] })))
const java = () => import('./java.jsx')
const conc = () => import('./concurrency.jsx')
const spring = () => import('./spring.jsx')
const data = () => import('./data.jsx')
const dist = () => import('./distributed.jsx')
const misc = () => import('./misc.jsx')
const git = () => import('./git.jsx')

export const VIZ = {
  'stack-heap': g(java, 'StackHeap'), 'string-pool': g(java, 'StringPool'), dispatch: g(java, 'Dispatch'),
  'jvm-3d': lazy(() => import('../three/Jvm3D.jsx')), 'gc-generations': g(java, 'GcGenerations'), classloader: g(java, 'ClassLoader'),
  hashmap: g(java, 'HashMapLab'), 'list-compare': g(java, 'ListCompare'), 'exception-flow': g(java, 'ExceptionFlow'), 'stream-pipeline': g(java, 'StreamPipeline'),
  'race-condition': g(conc, 'RaceCondition'), 'thread-pool': g(conc, 'ThreadPool'), deadlock: g(conc, 'Deadlock'), 'virtual-threads': g(conc, 'VirtualThreads'), 'thread-states': g(conc, 'ThreadStates'),
  'ioc-container': g(spring, 'IocContainer'), 'bean-lifecycle': g(spring, 'BeanLifecycle'), 'aop-proxy': g(spring, 'AopProxy'),
  'mvc-flow': g(spring, 'MvcFlow'), 'auto-config': g(spring, 'AutoConfig'), 'boot-startup': g(spring, 'BootStartup'),
  'http-journey': g(spring, 'HttpJourney'), idempotency: g(spring, 'Idempotency'), pagination: g(spring, 'Pagination'),
  'entity-states': g(spring, 'EntityStates'), 'n-plus-one': g(spring, 'NPlusOne'), 'tx-propagation': g(spring, 'TxPropagation'), 'optimistic-lock': g(spring, 'OptimisticLock'),
  'security-chain': g(spring, 'SecurityChain'), 'jwt-lab': g(spring, 'JwtLab'), 'oauth-flow': g(spring, 'OAuthFlow'),
  joins: g(data, 'Joins'), 'window-fns': g(data, 'WindowFns'), 'sql-order': g(data, 'SqlOrder'),
  'bplus-tree': g(data, 'BPlusTree'), 'isolation-levels': g(data, 'IsolationLevels'), 'index-lab': g(data, 'IndexLab'),
  'circuit-breaker': g(dist, 'CircuitBreaker'), saga: g(dist, 'Saga'), outbox: g(dist, 'Outbox'),
  'kafka-lab': g(dist, 'KafkaLab'), delivery: g(dist, 'Delivery'),
  'cache-aside': g(dist, 'CacheAside'), 'lru-cache': g(dist, 'LruCache'), stampede: g(dist, 'Stampede'),
  'rate-limiter': g(dist, 'RateLimiter'), 'consistent-hashing': g(dist, 'ConsistentHashing'), 'load-balancer': g(dist, 'LoadBalancer'), cap: g(dist, 'Cap'),
  'quartz-cluster': g(dist, 'QuartzCluster'), 'sync-job': g(dist, 'SyncJob'),
  'design-patterns': g(misc, 'DesignPatterns'), solid: g(misc, 'Solid'), 'test-pyramid': g(misc, 'TestPyramid'), mockito: g(misc, 'Mockito'),
  'docker-layers': g(misc, 'DockerLayers'), 'k8s-3d': lazy(() => import('../three/K8s3D.jsx')), cicd: g(misc, 'Cicd'),
  tracing: g(misc, 'Tracing'), percentiles: g(misc, 'Percentiles'),
  sorting: g(misc, 'Sorting'), 'binary-search': g(misc, 'BinarySearch'), 'graph-search': g(misc, 'GraphSearch'), 'sliding-window': g(misc, 'SlidingWindow'),
  'tcp-handshake': g(misc, 'Tcp'), 'tls-handshake': g(misc, 'Tls'), osi: g(misc, 'Osi'), 'star-builder': g(misc, 'StarBuilder'),
  'git-sim': g(git, 'GitSim'), 'git-areas': g(git, 'GitAreas'), 'gh-flow': g(git, 'GhFlow'), 'gh-actions': g(git, 'GhActions'), 'git-commands': g(git, 'GitCommands'),
}
