import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, RoundedBox, Html } from '@react-three/drei'
import { useRef, useState } from 'react'
import { Viz, Narration, rich, useInterval } from '../components/engine.jsx'

let pid = 0
const VCOL = { v1: '#00d4ff', v2: '#2ee59d' }
const NODE_X = [-6, 0, 6]

function Pod({ pod, index }) {
  const ref = useRef()
  const target = [NODE_X[pod.node] + ((index % 2) - 0.5) * 1.6, 0.9, Math.floor(index / 2) * 1.6 - 1.6]
  useFrame((_, d) => {
    const m = ref.current
    m.position.x += (target[0] - m.position.x) * Math.min(1, d * 6)
    m.position.z += (target[2] - m.position.z) * Math.min(1, d * 6)
    const ty = pod.phase === 'Pending' ? 3 : pod.phase === 'Terminating' ? -0.5 : target[1]
    m.position.y += (ty - m.position.y) * Math.min(1, d * 4)
    m.rotation.y += d * (pod.phase === 'Running' ? 0.6 : 3)
  })
  return (
    <group ref={ref} position={[target[0], 4, target[2]]}>
      <RoundedBox args={[1.1, 1.1, 1.1]} radius={0.15}>
        <meshStandardMaterial color={pod.phase === 'Terminating' ? '#ff5c7a' : VCOL[pod.version]} emissive={VCOL[pod.version]} emissiveIntensity={pod.phase === 'Running' ? 0.6 : 0.15} transparent opacity={pod.phase === 'Pending' ? 0.45 : 0.95} />
      </RoundedBox>
      <Html center position={[0, 1, 0]} distanceFactor={14}><div className="planet-label" style={{ transform: 'none', fontSize: 10 }}>{pod.version} · {pod.phase}</div></Html>
    </group>
  )
}

function NodePlate({ i, down }) {
  return (
    <group position={[NODE_X[i], 0, 0]}>
      <RoundedBox args={[4.6, 0.3, 5.6]} radius={0.1}><meshStandardMaterial color={down ? '#5a1b2b' : '#1c2448'} emissive={down ? '#ff5c7a' : '#7c5cff'} emissiveIntensity={0.25} /></RoundedBox>
      <Html center position={[0, -0.6, 3]} distanceFactor={14}><div className="planet-label" style={{ transform: 'none' }}>{down ? '💀 ' : '🖥️ '}worker-node-{i + 1}</div></Html>
    </group>
  )
}

export default function K8s3D() {
  const [st, setSt] = useState({ replicas: 3, version: 'v1', pods: [], down: [false, false, false], note: 'A **Deployment** declares: "I want 3 replicas of my Spring Boot image". The controller loop keeps reality equal to that desired state.' })
  useInterval(() => setSt((s) => {
    let pods = s.pods.filter((p) => !(p.phase === 'Terminating' && p.t > 1)).map((p) => ({ ...p, t: (p.t || 0) + 1 }))
    pods = pods.map((p) => (p.phase === 'Pending' && p.t > 2 ? { ...p, phase: 'Running', t: 0 } : p))
    pods = pods.map((p) => (s.down[p.node] && p.phase !== 'Terminating' ? { ...p, phase: 'Terminating', t: 0 } : p))
    const live = pods.filter((p) => p.phase !== 'Terminating')
    const liveNodes = [0, 1, 2].filter((n) => !s.down[n])
    const pick = () => liveNodes.sort((a, b) => live.filter((p) => p.node === a).length - live.filter((p) => p.node === b).length)[0]
    let note = s.note
    const cur = live.filter((p) => p.version === s.version)
    const old = live.filter((p) => p.version !== s.version)
    if (old.length) {
      // rolling update: maxSurge 1, maxUnavailable 0
      const readyNew = cur.filter((p) => p.phase === 'Running').length
      if (cur.length < s.replicas && live.length <= s.replicas && liveNodes.length) { pods.push({ id: ++pid, node: pick(), version: s.version, phase: 'Pending', t: 0 }); note = `Rolling update: start 1 new **${s.version}** pod (maxSurge = 1)…` }
      else if (readyNew > s.replicas - old.length) { const o = old[0]; pods = pods.map((p) => (p.id === o.id ? { ...p, phase: 'Terminating', t: 0 } : p)); note = `New pod passed its **readiness probe** → Service sends it traffic → one old ${o.version} pod terminated (maxUnavailable = 0, zero downtime).` }
    } else if (cur.length < s.replicas && liveNodes.length) { pods.push({ id: ++pid, node: pick(), version: s.version, phase: 'Pending', t: 0 }); note = `Desired ${s.replicas}, actual ${cur.length} → **ReplicaSet creates a pod**; scheduler places it on the least-loaded healthy node.` }
    else if (cur.length > s.replicas) { const o = cur[cur.length - 1]; pods = pods.map((p) => (p.id === o.id ? { ...p, phase: 'Terminating', t: 0 } : p)); note = `Desired ${s.replicas}, actual ${cur.length} → terminate one pod (SIGTERM → graceful shutdown).` }
    if (note === s.note && !old.length && cur.length === s.replicas && cur.every((p) => p.phase === 'Running') && !s.note.startsWith('✅')) note = `✅ Actual state = desired state: ${s.replicas} × ${s.version} pods running. The controller keeps watching (reconciliation loop).`
    return { ...s, pods, note }
  }), 700)
  const killPod = () => setSt((s) => { const r = s.pods.filter((p) => p.phase === 'Running'); if (!r.length) return s; const v = r[Math.floor(Math.random() * r.length)]; return { ...s, pods: s.pods.map((p) => (p.id === v.id ? { ...p, phase: 'Terminating', t: 0 } : p)), note: '💥 A pod crashed (OOMKilled / liveness probe failed). Watch: the controller notices actual < desired and **self-heals** by creating a replacement.' } })
  const byNode = [0, 1, 2].map((n) => st.pods.filter((p) => p.node === n))
  const running = st.pods.filter((p) => p.phase === 'Running').length
  return (
    <Viz title="Kubernetes cluster in 3D — desired state & self-healing" desc="3 worker nodes. Scale the Deployment, crash pods, kill a whole node, or roll out v2 — the control loop always converges to the desired state.">
      <div className="canvas3d" style={{ height: 420 }}>
        <Canvas camera={{ position: [0, 9, 14], fov: 50 }}>
          <color attach="background" args={['#060914']} />
          <ambientLight intensity={0.6} /><pointLight position={[0, 12, 8]} intensity={260} />
          {[0, 1, 2].map((i) => <NodePlate key={i} i={i} down={st.down[i]} />)}
          {byNode.map((list) => list.map((p, k) => <Pod key={p.id} pod={p} index={k} />))}
          <mesh position={[0, 5.2, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[2, 0.08, 12, 64]} /><meshBasicMaterial color="#ff6bd6" /></mesh>
          <Html center position={[0, 6, 0]} distanceFactor={14}><div className="planet-label" style={{ transform: 'none', borderColor: '#ff6bd6' }}>Service: trace-api (load-balances to {running} ready pods)</div></Html>
          <OrbitControls enablePan={false} minDistance={8} maxDistance={30} />
        </Canvas>
      </div>
      <div className="controls">
        <button className="btn small" onClick={() => setSt((s) => ({ ...s, replicas: Math.max(0, s.replicas - 1) }))}>– replica</button>
        <span className="pill">replicas: {st.replicas}</span>
        <button className="btn small" onClick={() => setSt((s) => ({ ...s, replicas: Math.min(9, s.replicas + 1) }))}>+ replica</button>
        <button className="btn small" onClick={killPod}>💥 crash a pod</button>
        <button className="btn small primary" onClick={() => setSt((s) => ({ ...s, version: s.version === 'v1' ? 'v2' : 'v1', note: `kubectl set image deployment/trace-api app=trace-api:${s.version === 'v1' ? 'v2' : 'v1'} → **rolling update** begins.` }))}>🚀 roll out {st.version === 'v1' ? 'v2' : 'v1'}</button>
        {[0, 1, 2].map((i) => <button key={i} className={'btn small' + (st.down[i] ? ' on' : '')} onClick={() => setSt((s) => ({ ...s, down: s.down.map((d, k) => (k === i ? !d : d)), note: !s.down[i] ? `Node ${i + 1} failed → its pods are lost; the scheduler **reschedules** them on healthy nodes.` : `Node ${i + 1} is back and schedulable.` }))}>{st.down[i] ? 'revive' : 'kill'} node {i + 1}</button>)}
      </div>
      <Narration>{rich(st.note)}</Narration>
      <div className="code" style={{ marginTop: 10, fontSize: 12 }}>{`apiVersion: apps/v1\nkind: Deployment\nmetadata: { name: trace-api }\nspec:\n  replicas: ${st.replicas}\n  strategy: { rollingUpdate: { maxSurge: 1, maxUnavailable: 0 } }\n  template:\n    spec:\n      containers:\n      - name: app\n        image: trace-api:${st.version}\n        resources: { requests: { cpu: 500m, memory: 512Mi }, limits: { memory: 1Gi } }\n        readinessProbe: { httpGet: { path: /actuator/health/readiness, port: 8080 } }\n        livenessProbe:  { httpGet: { path: /actuator/health/liveness,  port: 8080 } }`}</div>
    </Viz>
  )
}
