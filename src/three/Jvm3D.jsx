import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, RoundedBox, Html, Stars } from '@react-three/drei'
import { useRef, useState } from 'react'
import { Viz, Narration, rich } from '../components/engine.jsx'

const PARTS = [
  { id: 'class', label: '.class files / JAR', pos: [-9, 0, 0], size: [2.2, 2.2, 2.2], color: '#ff9d5c', info: '**Bytecode** produced by javac. Platform-independent instructions that the JVM reads. Inside a Spring Boot fat jar, your classes live in BOOT-INF/classes.' },
  { id: 'loader', label: 'Class Loader Subsystem', pos: [-5.2, 0, 0], size: [2.6, 3.6, 2.6], color: '#ffb547', info: '**Loading** (Bootstrap → Platform → Application loaders, parent-first) → **Linking** (verify bytecode, prepare static fields with defaults, resolve symbolic references) → **Initialization** (run static blocks).' },
  { id: 'meta', label: 'Metaspace (native memory)', pos: [-0.5, 3.4, -1], size: [4.4, 1.2, 2.2], color: '#b9a8ff', info: '**Metaspace** stores class metadata: class structure, method bytecode, constant pool. Lives in native memory (outside heap) since Java 8 — replaced PermGen. Limit with -XX:MaxMetaspaceSize.' },
  { id: 'young', label: 'Heap · Young Gen (Eden + S0 + S1)', pos: [-1.6, 0.2, 0], size: [3, 2.6, 3], color: '#00d4ff', info: '**Young Generation**: new objects are allocated in Eden. Minor GC copies survivors between Survivor spaces, ageing them. Most objects die here, which makes minor GC cheap.' },
  { id: 'old', label: 'Heap · Old Gen', pos: [1.9, 0.2, 0], size: [3.4, 2.6, 3], color: '#2ee59d', info: '**Old (Tenured) Generation**: long-lived objects promoted from Young Gen (age threshold ~15). Cleaned by major/mixed/full GC — the source of long pauses if misconfigured. Shared by all threads.' },
  { id: 'stack', label: 'JVM Stacks (1 per thread)', pos: [-0.5, -3.2, 0], size: [4.4, 1.4, 2.4], color: '#ff6bd6', info: '**Stack** per thread: one frame per method call, holding local variables, operand stack and return address. LIFO, freed automatically. Too-deep recursion → StackOverflowError. Size via -Xss.' },
  { id: 'pc', label: 'PC Registers + Native Method Stacks', pos: [-0.5, -5, 0], size: [4.4, 0.8, 2.4], color: '#7ce7ff', info: '**PC (Program Counter) register**: per thread, address of the current bytecode instruction. **Native method stack**: for C/C++ code called via JNI (Java Native Interface).' },
  { id: 'interp', label: 'Interpreter', pos: [6, 2, 0], size: [2.6, 1.4, 2.4], color: '#ff5c7a', info: '**Interpreter** executes bytecode instruction by instruction. Starts instantly but is slow for hot code.' },
  { id: 'jit', label: 'JIT Compiler (C1/C2)', pos: [6, 0, 0], size: [2.6, 1.4, 2.4], color: '#ffb547', info: '**JIT (Just-In-Time) compiler** profiles code; methods called often ("hot") are compiled to native machine code with inlining, escape analysis and loop optimisations. That is why Java "warms up".' },
  { id: 'gc', label: 'Garbage Collector', pos: [6, -2, 0], size: [2.6, 1.4, 2.4], color: '#2ee59d', info: '**Garbage Collector** (G1 by default; ZGC for low latency) finds objects unreachable from GC roots and reclaims memory, compacting to avoid fragmentation.' },
  { id: 'os', label: 'OS · CPU · JNI libs', pos: [10, 0, 0], size: [2, 4.8, 2], color: '#8f98c2', info: 'The **Execution Engine** finally runs machine instructions on the real CPU via the operating system. **JNI** connects to native libraries.' },
]

function Part({ p, sel, onSel }) {
  const ref = useRef()
  const [hover, setHover] = useState(false)
  useFrame(({ clock }) => { if (sel) ref.current.position.y = p.pos[1] + Math.sin(clock.elapsedTime * 3) * 0.12; else ref.current.position.y = p.pos[1] })
  return (
    <group ref={ref} position={p.pos}>
      <RoundedBox args={p.size} radius={0.18} smoothness={4}
        onClick={(e) => { e.stopPropagation(); onSel(p.id) }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer' }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = 'auto' }}>
        <meshStandardMaterial color={p.color} transparent opacity={sel ? 0.95 : hover ? 0.8 : 0.55} emissive={p.color} emissiveIntensity={sel ? 0.9 : 0.25} />
      </RoundedBox>
      <Html center position={[0, p.size[1] / 2 + 0.45, 0]} distanceFactor={16}>
        <div className="planet-label" style={{ transform: 'none', borderColor: p.color }} onClick={() => onSel(p.id)}>{p.label}</div>
      </Html>
    </group>
  )
}

function Particles() {
  const group = useRef()
  const path = [[-9, 0, 0], [-5.2, 0, 0], [-0.5, 3.4, -1], [-1.6, 0.2, 0], [6, 2, 0], [6, 0, 0], [10, 0, 0]]
  useFrame(({ clock }) => {
    group.current.children.forEach((m, k) => {
      const t = ((clock.elapsedTime * 0.25 + k / group.current.children.length) % 1) * (path.length - 1)
      const i = Math.floor(t), f = t - i
      const a = path[i], b = path[i + 1]
      m.position.set(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f + 1.8)
    })
  })
  return <group ref={group}>{Array.from({ length: 14 }).map((_, k) => <mesh key={k}><sphereGeometry args={[0.12, 12, 12]} /><meshBasicMaterial color="#ffffff" /></mesh>)}</group>
}

export default function Jvm3D() {
  const [sel, setSel] = useState('young')
  const p = PARTS.find((x) => x.id === sel)
  return (
    <Viz title="JVM architecture in 3D" desc="Drag to rotate, scroll to zoom, click any block. The white particles follow your code: .class → class loader → metaspace → heap → interpreter/JIT → CPU.">
      <div className="canvas3d">
        <Canvas camera={{ position: [0, 4, 17], fov: 55 }}>
          <color attach="background" args={['#060914']} />
          <ambientLight intensity={0.5} />
          <pointLight position={[0, 10, 10]} intensity={200} />
          <Stars radius={60} count={1500} factor={3} fade />
          {PARTS.map((x) => <Part key={x.id} p={x} sel={sel === x.id} onSel={setSel} />)}
          <Particles />
          <mesh position={[0.1, 0.2, 0]}><boxGeometry args={[7.4, 3.2, 3.4]} /><meshBasicMaterial color="#00d4ff" wireframe transparent opacity={0.12} /></mesh>
          <OrbitControls enablePan={false} minDistance={8} maxDistance={30} />
        </Canvas>
      </div>
      <div className="controls">{PARTS.map((x) => <button key={x.id} className={'btn small' + (sel === x.id ? ' on' : '')} onClick={() => setSel(x.id)}>{x.label.split(' (')[0]}</button>)}</div>
      <Narration><b style={{ color: p.color }}>{p.label}: </b>{rich(p.info)}</Narration>
    </Viz>
  )
}
