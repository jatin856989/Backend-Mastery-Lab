import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, Stars, Html, Float, Sparkles } from '@react-three/drei'
import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { TOPICS, PHASES } from '../data/topics.js'

function Sun() {
  const ref = useRef()
  useFrame((_, d) => { ref.current.rotation.y += d * 0.2 })
  return (
    <group>
      <mesh ref={ref}>
        <icosahedronGeometry args={[1.6, 3]} />
        <meshStandardMaterial color="#7c5cff" emissive="#5b3bff" emissiveIntensity={1.4} wireframe />
      </mesh>
      <mesh>
        <sphereGeometry args={[1.15, 48, 48]} />
        <meshStandardMaterial color="#00d4ff" emissive="#0aa3ff" emissiveIntensity={1.6} />
      </mesh>
      <pointLight intensity={60} distance={60} color="#b9a8ff" />
      <Html center position={[0, -2.3, 0]}><div className="planet-label" style={{ transform: 'none' }}>☕ Backend Java Engineer</div></Html>
    </group>
  )
}

function Ring({ radius, color }) {
  const pts = useMemo(() => {
    const a = []
    for (let i = 0; i <= 128; i++) { const t = (i / 128) * Math.PI * 2; a.push(Math.cos(t) * radius, 0, Math.sin(t) * radius) }
    return new Float32Array(a)
  }, [radius])
  return (
    <line>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[pts, 3]} /></bufferGeometry>
      <lineBasicMaterial color={color} transparent opacity={0.25} />
    </line>
  )
}

function Planet({ topic, radius, angle0, speed, onOpen }) {
  const ref = useRef()
  const [hover, setHover] = useState(false)
  useFrame(({ clock }) => {
    const t = angle0 + clock.getElapsedTime() * speed
    ref.current.position.set(Math.cos(t) * radius, Math.sin(t * 2) * 0.35, Math.sin(t) * radius)
    ref.current.rotation.y += 0.01
  })
  const size = 0.45 + Math.min(0.35, topic.labs.length * 0.06)
  return (
    <group ref={ref}>
      <mesh onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer' }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = 'auto' }}
        onClick={() => onOpen(topic)} scale={hover ? 1.35 : 1}>
        <sphereGeometry args={[size, 32, 32]} />
        <meshStandardMaterial color={topic.color} emissive={topic.color} emissiveIntensity={hover ? 1.1 : 0.45} roughness={0.35} metalness={0.3} />
      </mesh>
      {topic.labs.length > 2 && (
        <mesh rotation={[Math.PI / 2.4, 0, 0]}>
          <torusGeometry args={[size * 1.55, 0.03, 8, 64]} />
          <meshBasicMaterial color={topic.color} transparent opacity={0.6} />
        </mesh>
      )}
      <Html center distanceFactor={14} zIndexRange={[10, 0]}>
        <div className="planet-label" onClick={() => onOpen(topic)} style={hover ? { background: topic.color, color: '#000' } : null}>
          {topic.icon} {topic.title}
        </div>
      </Html>
    </group>
  )
}

export default function Galaxy() {
  const nav = useNavigate()
  const byPhase = useMemo(() => {
    const m = {}
    TOPICS.forEach((t) => { (m[t.phase] ||= []).push(t) })
    return m
  }, [])
  return (
    <Canvas camera={{ position: [0, 13, 24], fov: 52 }} dpr={[1, 2]}>
      <color attach="background" args={['#05060f']} />
      <fog attach="fog" args={['#05060f', 30, 70]} />
      <ambientLight intensity={0.35} />
      <Stars radius={90} depth={50} count={5000} factor={4} fade speed={0.6} />
      <Sparkles count={120} scale={34} size={2.2} speed={0.3} color="#b9a8ff" />
      <Float speed={1.2} floatIntensity={0.6}><Sun /></Float>
      {Object.entries(byPhase).map(([ph, list]) => {
        const radius = 3.2 + Number(ph) * 2.7
        return (
          <group key={ph}>
            <Ring radius={radius} color={PHASES[ph].color} />
            {list.map((t, k) => (
              <Planet key={t.slug} topic={t} radius={radius} angle0={(k / list.length) * Math.PI * 2 + Number(ph)} speed={0.06 / Math.sqrt(Number(ph))} onOpen={(tp) => nav('/topic/' + tp.slug)} />
            ))}
          </group>
        )
      })}
      <OrbitControls enablePan={false} minDistance={8} maxDistance={45} autoRotate autoRotateSpeed={0.35} maxPolarAngle={Math.PI / 1.9} />
    </Canvas>
  )
}
