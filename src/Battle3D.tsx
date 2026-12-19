import { useEffect, useRef, useState } from "react"
import * as THREE from "three"
import { asset } from "@/art"
import { playSfx } from "@/audio"
import { Button } from "@/components/ui/button"
import { championClass } from "@/shared/army.ts"
import { championById } from "@/shared/catalog.ts"
import type { UnitClass } from "@/shared/army.ts"
import type { BattleResult, Faction } from "@/shared/types.ts"

type Pose = "idle" | "run" | "attack" | "shoot" | "hit" | "dead"

type Fighter = {
  id: string
  name: string
  side: "atk" | "def"
  cls: UnitClass
  faction: Faction
  hero: boolean
  art: string
  hp: number
  maxHp: number
  alive: boolean
  x: number
  z: number
  state: Pose
  stateT: number
  flash: number
  knock: number
  fall: number
  struck: boolean
}

type ArrowShot = { on: boolean; t: number; fromX: number; fromZ: number; toX: number; toZ: number; hit: number }

const VIKINGS = ["ryan", "ralph", "billy", "gavin", "haydin", "lana", "emma", "donna", "kali", "anna", "landin", "james", "jayden", "jesse", "alain", "area"]
const GROGS = ["gorgrath", "mogdura", "brakka", "zug", "sharga", "krull", "grimtusk", "urzog"]

export function Battle3D({
  battle,
  auto,
  onClose,
  onFallback,
}: {
  battle: BattleResult
  auto: boolean
  onClose: () => void
  onFallback: () => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<{ strike: (kind: "melee" | "shot" | "charge") => void; cast: (id: string) => void; retreat: () => void } | null>(null)
  const speedRef = useRef(1)
  const autoRef = useRef(false)
  const fallbackRef = useRef(onFallback)
  fallbackRef.current = onFallback
  const [phase, setPhase] = useState("The lines form")
  const [kills, setKills] = useState(0)
  const [combo, setCombo] = useState(0)
  const [done, setDone] = useState(false)
  const [target, setTarget] = useState("the line")
  const [autoPlay, setAutoPlay] = useState(auto)
  const [rate, setRate] = useState(1)
  const [casts, setCasts] = useState<Record<string, number>>({})
  const labels = useRef<HTMLDivElement>(null)
  autoRef.current = autoPlay
  speedRef.current = rate
  const leadAtk = battle.attackerChamps[0]
  const leadDef = battle.defenderChamps[0]

  useEffect(() => {
    const el = host.current
    if (!el) return
    const canvas = document.createElement("canvas")
    canvas.style.width = "100%"
    canvas.style.height = "100%"
    canvas.style.touchAction = "none"
    el.appendChild(canvas)
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: true })
    } catch {
      fallbackRef.current()
      return
    }
    if (!renderer.getContext()) {
      fallbackRef.current()
      return
    }

    const stage = el
    const scene = new THREE.Scene()
    scene.background = new THREE.Color("#8ec4ea")
    scene.fog = new THREE.Fog("#c5e2f4", 28, 48)
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80)
    camera.position.set(0.8, 6.0, 8.3)
    camera.lookAt(0, 0.55, -1.85)

    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.42

    const hemi = new THREE.HemisphereLight("#fff6dc", "#4d7a38", 1.2)
    scene.add(hemi)
    const key = new THREE.DirectionalLight("#ffe2b0", 1.95)
    key.position.set(-4.5, 9.5, 5.5)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.camera.near = 1
    key.shadow.camera.far = 28
    key.shadow.camera.left = -10
    key.shadow.camera.right = 10
    key.shadow.camera.top = 8
    key.shadow.camera.bottom = -8
    scene.add(key)
    const fill = new THREE.DirectionalLight("#c5d0dc", 0.7)
    fill.position.set(6, 5, 4)
    scene.add(fill)
    const fireLight = new THREE.PointLight("#ff7a32", 2.4, 12, 1.6)
    fireLight.position.set(-5.4, 1.4, 2.6)
    scene.add(fireLight)

    const boardTex = new THREE.CanvasTexture(paintBoard(battle.defenderFaction === "grog"))
    boardTex.colorSpace = THREE.SRGBColorSpace
    boardTex.anisotropy = 8
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 20),
      new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.92, metalness: 0.04 }),
    )
    board.rotation.x = -Math.PI / 2
    board.receiveShadow = true
    scene.add(board)

    const table = new THREE.Mesh(
      new THREE.BoxGeometry(17.4, 0.38, 12.2),
      new THREE.MeshStandardMaterial({ color: "#2a1c12", roughness: 0.7, metalness: 0.08 }),
    )
    table.position.y = -0.22
    table.visible = false
    table.receiveShadow = true
    scene.add(table)
    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(17.7, 0.18, 12.5),
      new THREE.MeshStandardMaterial({ color: "#1a120c", roughness: 0.55, metalness: 0.12 }),
    )
    rim.position.y = -0.42
    rim.visible = false
    scene.add(rim)

    dressBoard(scene, battle.defenderFaction === "grog")

    const fighters = buildRoster(battle, 8)
    const textures = new Map<string, THREE.Texture>()
    const loader = new THREE.TextureLoader()
    const ids = [...new Set(fighters.map((u) => u.art))]
    stage.dataset.ready = "yes"
    let pending = ids.length
    const markReady = () => {
      pending -= 1
      if (pending <= 0) stage.dataset.ready = "yes"
    }
    for (const id of ids) {
      loader.load(
        asset(`standees/${id}.png`),
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace
          tex.anisotropy = 8
          textures.set(id, tex)
          markReady()
        },
        undefined,
        () => markReady(),
      )
    }

    const pieces = new Map<string, THREE.Group>()
    const standeeMats = new Map<string, THREE.MeshBasicMaterial>()
    for (const u of fighters) {
      const piece = makePiece(u)
      pieces.set(u.id, piece)
      scene.add(piece)
    }

    const arrows: ArrowShot[] = Array.from({ length: 28 }, () => ({ on: false, t: 0, fromX: 0, fromZ: 0, toX: 0, toZ: 0, hit: -1 }))
    const shafts = arrows.map(() => {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6),
        new THREE.MeshStandardMaterial({ color: "#d8c08a", roughness: 0.45, metalness: 0.2 }),
      )
      mesh.visible = false
      mesh.castShadow = true
      scene.add(mesh)
      return mesh
    })
    const sparks = Array.from({ length: 40 }, () => {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 6, 6),
        new THREE.MeshBasicMaterial({ color: "#c42820" }),
      )
      mesh.visible = false
      scene.add(mesh)
      return { mesh, life: 0, vx: 0, vy: 0, vz: 0 }
    })
    const embers = Array.from({ length: 28 }, (_, i) => {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(i % 4 === 0 ? 0.08 : 0.03, 6, 6),
        new THREE.MeshBasicMaterial({ color: i % 4 === 0 ? "#8a8a8a" : "#ff8a30", transparent: true, opacity: 0.7 }),
      )
      mesh.position.set(-5.4 + Math.random() * 0.4, 0.4, 2.6 + Math.random() * 0.4)
      scene.add(mesh)
      return mesh
    })

    const cd = { charge: 0, volley: 0, wall: 0 }
    let kills = 0
    let combo = 0
    let comboLeft = 0
    let shake = 0
    let age = 0
    let formLeft = 0.85
    let alive = true
    let ended = false
    const focus = { id: fighters.find((u) => u.side === "def")?.id ?? "" }
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()

    function spawnSpark(x: number, y: number, z: number) {
      const slot = sparks.find((s) => s.life <= 0)
      if (!slot) return
      slot.life = 0.4
      slot.vx = (Math.random() - 0.5) * 2.4
      slot.vy = 1.4 + Math.random() * 1.6
      slot.vz = (Math.random() - 0.5) * 2.4
      slot.mesh.position.set(x, y, z)
      slot.mesh.visible = true
    }

    function hurt(u: Fighter, amount: number) {
      if (!u.alive || ended) return
      const favored = battle.win ? "atk" : "def"
      const scaled = u.side === favored ? amount * 0.62 : amount * 1.28
      if (u.side === favored && u.hp - scaled <= 0 && fighters.filter((f) => f.alive && f.side === favored).length <= 1) return
      u.hp -= scaled
      u.flash = 0.22
      u.knock = u.side === "atk" ? -0.18 : 0.18
      shake = Math.min(0.18, shake + 0.06)
      spawnSpark(u.x, 1.1, u.z)
      spawnSpark(u.x + 0.1, 1.3, u.z)
      if (u.hp <= 0) {
        u.alive = false
        u.state = "dead"
        u.stateT = 0
        kills += 1
        combo += 1
        comboLeft = 2.2
        setKills(kills)
        setCombo(combo)
        playSfx(u.faction === "grog" ? "roar" : "shield")
      } else {
        u.state = "hit"
        u.stateT = 0
        playSfx("clash")
      }
    }

    function loose(from: Fighter, to: Fighter, count = 1) {
      for (let n = 0; n < count; n++) {
        const slot = arrows.find((a) => !a.on)
        if (!slot) return
        slot.on = true
        slot.t = -n * 0.06
        slot.fromX = from.x
        slot.fromZ = from.z + (n - (count - 1) / 2) * 0.18
        slot.toX = to.x + (n - (count - 1) / 2) * 0.22
        slot.toZ = to.z
        slot.hit = fighters.indexOf(to)
      }
      playSfx("arrow")
    }

    function nearest(from: Fighter) {
      let best: Fighter | null = null
      let bestD = 99
      for (const other of fighters) {
        if (!other.alive || other.side === from.side) continue
        if (focus.id && other.id === focus.id) return other
        const d = Math.hypot(other.x - from.x, (other.z - from.z) * 0.6)
        if (d < bestD) { bestD = d; best = other }
      }
      return best
    }

    function strike(kind: "melee" | "shot" | "charge") {
      if (ended) return
      if (kind === "charge") {
        if (cd.charge > 0) return
        cd.charge = 5
        formLeft = 0
        playSfx("horn")
        setPhase("Charge")
        stage.dataset.phase = "charge"
        for (const u of fighters) if (u.alive && u.side === "atk") { u.state = "run"; u.stateT = 0 }
      } else if (kind === "shot") {
        if (cd.volley > 0) return
        cd.volley = 3.5
        setPhase("Shafts in the air")
        for (const u of fighters) if (u.alive && u.side === "atk" && u.cls === "archer") {
          u.state = "shoot"
          u.stateT = 0
          const foe = nearest(u)
          if (foe) loose(u, foe, 4)
        }
      } else {
        if (cd.wall > 0) return
        cd.wall = 6
        playSfx("shield")
        setPhase("Shield wall")
      }
    }

    function finish() {
      if (ended) return
      ended = true
      setDone(true)
      setPhase(battle.win ? "Victory" : "Defeat")
      playSfx(battle.win ? "horn" : "drums")
    }

    function worldOf(u: Fighter) {
      return { x: u.x * 5.4 + u.knock, z: u.z * 4.2 }
    }

    const beams: { mesh: THREE.Mesh; life: number }[] = []
    const castCd: Record<string, number> = {}
    function cast(id: string) {
      if (ended || (castCd[id] ?? 0) > 0) return
      const champ = battle.attackerChamps.find((c) => c.id === id)
      const def = championById(id)
      if (!champ || !def) return
      castCd[id] = 6
      setCasts({ ...castCd })
      const caster = fighters.find((u) => u.alive && u.side === "atk" && u.name === champ.name) ?? fighters.find((u) => u.alive && u.side === "atk")
      const foe = fighters.find((u) => u.alive && u.side === "def")
      if (!caster) return
      setPhase(def.ability)
      playSfx(def.ranged ? "arrow" : def.healMod > 0 ? "shield" : "horn")
      if (def.healMod > 0 || def.defenseMod >= 0.12) {
        for (const ally of fighters) if (ally.alive && ally.side === "atk") {
          ally.hp = Math.min(ally.maxHp, ally.hp + (def.healMod > 0 ? 10 : 4))
          ally.flash = 0.2
        }
      }
      if (foe) {
        const color = def.healMod > 0 ? "#5dff8a" : def.ranged ? "#7ad7ff" : "#ffd27a"
        const from = worldOf(caster)
        const to = worldOf(foe)
        const len = Math.hypot(to.x - from.x, to.z - from.z)
        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.05, 0.05, Math.max(0.4, len), 8),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }),
        )
        mesh.position.set((from.x + to.x) / 2, 1.3, (from.z + to.z) / 2)
        mesh.lookAt(to.x, 1.3, to.z)
        mesh.rotateX(Math.PI / 2)
        scene.add(mesh)
        beams.push({ mesh, life: 0.45 })
        hurt(foe, def.ranged || def.attackMod >= 0.12 ? 16 : 10)
        if (def.ranged) loose(caster, foe, 4)
      }
    }
    api.current = { strike, cast, retreat: finish }
    let last = performance.now()
    let hudTick = 0
    const clock = new THREE.Clock()

    const fit = () => {
      const w = Math.max(1, el.clientWidth)
      const h = Math.max(1, el.clientHeight)
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      const tall = camera.aspect < 0.85
      camera.fov = tall ? 50 : 40
      camera.position.set(tall ? 0.3 : 0.8, tall ? 6.4 : 6.0, tall ? 8.8 : 8.3)
      camera.lookAt(0, 0.55, -1.85)
      camera.updateProjectionMatrix()
    }
    fit()

    const loop = (now: number) => {
      if (!alive) return
      const dt = Math.min(0.05, (now - last) / 1000) * speedRef.current
      last = now
      age += dt
      const time = clock.getElapsedTime()
      if (formLeft > 0) formLeft -= dt
      shake = Math.max(0, shake - dt * 0.4)
      cd.charge = Math.max(0, cd.charge - dt)
      cd.volley = Math.max(0, cd.volley - dt)
      cd.wall = Math.max(0, cd.wall - dt)
      if (comboLeft > 0) {
        comboLeft -= dt
        if (comboLeft <= 0) { combo = 0; setCombo(0) }
      }
      hudTick += dt
      if (hudTick > 0.25) {
        hudTick = 0
        setCasts({ ...castCd })
      }

      for (const u of fighters) {
        u.stateT += dt
        u.flash = Math.max(0, u.flash - dt)
        u.knock *= 0.86
        if (u.state === "dead") {
          u.fall = Math.min(1, u.fall + dt * 1.6)
          continue
        }
        if (!u.alive) continue
        const foe = nearest(u)
        const dist = foe ? Math.abs(foe.x - u.x) : 99
        const ranged = u.cls === "archer"
        const reach = ranged ? 0.55 : 0.22
        if (formLeft > 0) {
          u.state = "idle"
        } else if (u.state === "hit" && u.stateT > 0.28) {
          u.state = foe && dist < reach ? (ranged ? "shoot" : "attack") : "run"
          u.stateT = 0
          u.struck = false
        } else if (u.state === "attack" || u.state === "shoot") {
          if (!u.struck && u.stateT > 0.18) {
            u.struck = true
            if (u.state === "attack" && foe) hurt(foe, u.faction === "grog" ? 11 : 7)
            if (u.state === "shoot" && foe) loose(u, foe, 3)
          }
          if (u.stateT > 0.55) {
            u.struck = false
            u.state = foe && dist < reach + 0.05 ? (ranged ? "shoot" : "attack") : "run"
            u.stateT = 0
          }
        } else if (foe && dist < reach) {
          u.state = ranged ? "shoot" : "attack"
          u.stateT = 0
        } else if (foe) {
          const step = (u.state === "run" && cd.charge > 3.6 ? 1.2 : 0.95) * dt
          const gap = Math.abs(foe.x - u.x)
          if (gap > reach) u.x += Math.sign(foe.x - u.x) * Math.min(step, gap - reach)
          u.state = "run"
        }
        if (u.side === "atk") u.x = Math.min(u.x, -0.2)
        else u.x = Math.max(u.x, 0.2)
      }

      for (let i = 0; i < arrows.length; i++) {
        const a = arrows[i]
        const shaft = shafts[i]
        if (!a.on) { shaft.visible = false; continue }
        a.t += dt * 0.42
        if (a.t >= 1) {
          a.on = false
          shaft.visible = false
          const victim = fighters[a.hit]
          if (victim?.alive) hurt(victim, 5)
          continue
        }
        if (a.t < 0) { shaft.visible = false; continue }
        const arc = Math.sin(a.t * Math.PI) * 1.6
        const x = (a.fromX + (a.toX - a.fromX) * a.t) * 5.4
        const z = (a.fromZ + (a.toZ - a.fromZ) * a.t) * 4.2
        shaft.visible = true
        shaft.position.set(x, 1.15 + arc, z)
        shaft.lookAt(x + (a.toX - a.fromX), 1.15 + arc - 0.4, z + (a.toZ - a.fromZ) * 4.2)
        shaft.rotateX(Math.PI / 2)
      }
      for (const s of sparks) {
        if (s.life <= 0) { s.mesh.visible = false; continue }
        s.life -= dt
        s.vy -= 6 * dt
        s.mesh.position.x += s.vx * dt
        s.mesh.position.y += s.vy * dt
        s.mesh.position.z += s.vz * dt
      }
      for (const e of embers) {
        e.position.y += dt * 0.55
        e.position.x += Math.sin(time * 3 + e.position.z) * dt * 0.2
        if (e.position.y > 2.4) {
          e.position.set(-5.4 + Math.random() * 0.5, 0.35, 2.5 + Math.random() * 0.5)
        }
      }
      fireLight.intensity = 2.1 + Math.sin(time * 9) * 0.45

      for (const id of Object.keys(castCd)) castCd[id] = Math.max(0, castCd[id] - dt)
      for (const beam of beams) {
        beam.life -= dt
        beam.mesh.visible = beam.life > 0
      }
      if (autoRef.current && formLeft <= 0) {
        const ready = battle.attackerChamps.find((c) => (castCd[c.id] ?? 0) <= 0)
        if (ready) cast(ready.id)
      }
      const near = fighters.some((u) => u.alive && u.side === "atk" && fighters.some((v) => v.alive && v.side === "def" && Math.abs(v.x - u.x) < 0.4))
      if (near && !stage.dataset.opened) {
        const shooter = fighters.find((u) => u.alive && u.cls === "archer") ?? fighters.find((u) => u.alive && u.side === "atk")
        const victim = fighters.find((u) => u.alive && u.side === "def" && u.cls !== "archer")
        if (shooter && victim) loose(shooter, victim, 6)
        stage.dataset.opened = "yes"
      }
      const flying = arrows.some((a) => a.on && a.t > 0.15 && a.t < 0.8)
      const falling = fighters.some((u) => u.state === "dead" && u.fall > 0.2 && u.fall < 0.9)
      if (flying && falling && stage.dataset.phase !== "clash") {
        stage.dataset.phase = "clash"
        setPhase("Clash")
      } else if (formLeft > 0) {
        stage.dataset.phase = "lines"
      } else if (stage.dataset.phase === "lines") {
        stage.dataset.phase = "close"
        setPhase("They close")
      }

      for (const u of fighters) {
        const piece = pieces.get(u.id)
        if (!piece) continue
        const wpos = worldOf(u)
        piece.position.set(wpos.x, 0, wpos.z)
        const foe = fighters.find((v) => v.alive && v.side !== u.side)
        const face = foe ? Math.atan2((foe.x - u.x) * 5.4, (foe.z - u.z) * 4.2) : (u.side === "atk" ? Math.PI / 2 : -Math.PI / 2)
        piece.rotation.set(0, face, 0)
        const tex = textures.get(u.art)
        const standee = piece.getObjectByName("standee") as THREE.Sprite | undefined
        if (tex && standee) {
          if (standee.material.map !== tex) {
            standee.material.map = tex
            standee.material.needsUpdate = true
            const img = tex.image as { width?: number; height?: number }
            const aspect = (img.width ?? 2) / Math.max(1, img.height ?? 3)
            const tall = u.hero ? 1.62 : u.cls === "monster" ? 1.78 : 1.36
            standee.scale.set(tall * aspect, tall, 1)
          }
          standee.material.color = u.flash > 0 ? new THREE.Color("#ffb0a8") : new THREE.Color("#ffffff")
          standee.material.rotation = u.state === "dead" ? u.fall * 1.25 * (u.side === "atk" ? -1 : 1) : Math.sin(time * (u.state === "run" ? 10 : 2) + u.z) * 0.04
          standee.position.y = u.state === "run" ? Math.abs(Math.sin(time * 10)) * 0.05 : 0.08
        }
        piece.rotation.set(0, 0, 0)
        const ring = piece.getObjectByName("focus")
        if (ring) ring.visible = focus.id === u.id && u.alive
      }

      const tall = camera.aspect < 0.85
      camera.position.x = (tall ? 0.3 : 0.8) + (Math.random() - 0.5) * shake
      camera.position.y = (tall ? 6.4 : 6.0) + (Math.random() - 0.5) * shake * 0.4
      camera.position.z = tall ? 8.8 : 8.3
      camera.lookAt(0, 0.55, -1.85)
      renderer.render(scene, camera)
      const hostLabels = labels.current
      if (hostLabels) {
        const w = el.clientWidth
        const h = el.clientHeight
        for (const u of fighters) {
          let tag = hostLabels.querySelector(`[data-fighter="${u.id}"]`) as HTMLElement | null
          if (!tag) {
            tag = document.createElement("div")
            tag.className = `b3-tag ${u.side}`
            tag.dataset.fighter = u.id
            tag.innerHTML = `<b></b><i><em></em></i>`
            hostLabels.appendChild(tag)
          }
          const wpos = worldOf(u)
          const projected = new THREE.Vector3(wpos.x, u.hero ? 2.05 : 1.72, wpos.z).project(camera)
          const x = (projected.x * 0.5 + 0.5) * w
          const y = (-projected.y * 0.5 + 0.5) * h
          tag.style.transform = `translate(${x}px, ${y}px) translate(-50%, -110%)`
          tag.style.opacity = u.alive ? "1" : "0.35"
          const name = tag.querySelector("b")
          if (name) name.textContent = u.name
          const fill = tag.querySelector("em") as HTMLElement | null
          if (fill) fill.style.width = `${Math.max(0, (u.hp / u.maxHp) * 100)}%`
        }
      }

      if (!ended && fighters.length && (!fighters.some((u) => u.alive && u.side === "atk") || !fighters.some((u) => u.alive && u.side === "def"))) finish()
      if (auto && !ended && formLeft <= 0 && age > 1.2 && Math.random() < dt * 0.35) strike(Math.random() < 0.5 ? "charge" : "shot")
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)

    const onPointer = (ev: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(scene.children, true)
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object
        while (obj && !obj.userData.fighterId) obj = obj.parent
        if (!obj?.userData.fighterId) continue
        const found = fighters.find((u) => u.id === obj!.userData.fighterId && u.alive)
        if (!found) continue
        focus.id = found.id
        setTarget(found.name)
        if (found.side === "def") strike("melee")
        return
      }
    }
    canvas.addEventListener("pointerdown", onPointer)
    window.addEventListener("resize", fit)
    return () => {
      alive = false
      window.removeEventListener("resize", fit)
      canvas.removeEventListener("pointerdown", onPointer)
      renderer.dispose()
      boardTex.dispose()
      for (const tex of textures.values()) tex.dispose()
      for (const mat of standeeMats.values()) mat.dispose()
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh
        if (mesh.geometry) mesh.geometry.dispose()
      })
      if (canvas.parentElement === el) el.removeChild(canvas)
      delete stage.dataset.ready
      delete stage.dataset.phase
      api.current = null
    }
  }, [battle, auto])

  return (
    <section className="battle3d" data-phase="lines">
      <header className="b3-top">
        <div className="b3-side">
          <img className="b3-face" alt="" src={asset(leadAtk?.art || "champions/ryan.jpg")} />
          <div><b>{battle.attackerFaction === "grog" ? "Grogs" : "Nash clan"}</b><span>{leadAtk?.name ?? battle.attackerName}</span></div>
        </div>
        <div className="b3-phase">
          <p className="eyebrow">{auto ? "Auto-battle" : "The field"} · {kills} fallen{combo > 1 ? ` · ${combo} combo` : ""}</p>
          <strong>{phase}</strong>
        </div>
        <div className="b3-side">
          <img className="b3-face" alt="" src={asset(leadDef?.art || (battle.defenderFaction === "grog" ? "champions/gorgrath.jpg" : "scenes/wolves.jpg"))} />
          <div><b>{battle.defenderFaction === "grog" ? "Grogs" : "Nash"}</b><span>{leadDef?.name ?? battle.defenderName}</span></div>
        </div>
      </header>
      <div className="b3-stage-wrap">
        <div ref={host} className="b3-stage" />
        <div ref={labels} className="b3-labels" />
        <div className="b3-pace">
          <button type="button" onClick={() => setRate((n) => (n === 1 ? 1.5 : n === 1.5 ? 2 : 1))}>x{rate}</button>
          <button type="button" className={autoPlay ? "on" : ""} onClick={() => setAutoPlay((v) => !v)}>{autoPlay ? "Auto on" : "Auto"}</button>
        </div>
      </div>
      <p className="b3-target">Target: {target}. Tap a champion to use their ability.</p>
      <div className="b3-cards">
        {battle.attackerChamps.slice(0, 4).map((champ) => {
          const def = championById(champ.id)
          const wait = casts[champ.id] ?? 0
          return (
            <button key={champ.id} type="button" className="b3-card" disabled={wait > 0 || done} onClick={() => api.current?.cast(champ.id)}>
              <img alt="" src={asset(champ.art || "champions/ryan.jpg")} />
              <b>{champ.name.split(" ")[0]}</b>
              <span>{def?.ability ?? "Strike"}</span>
              {wait > 0 && <em>{wait.toFixed(0)}</em>}
            </button>
          )
        })}
        <Button variant="destructive" onClick={() => api.current?.retreat()}>Retreat</Button>
      </div>
      {done && (
        <div className={`b3-end ${battle.win ? "win" : "loss"}`}>
          <h2>{battle.win ? "Victory" : "Defeat"}</h2>
          <p>{kills} fallen. {battle.summary}</p>
          <Button onClick={onClose}>{auto ? "Onward" : "Back to the road"}</Button>
        </div>
      )}
    </section>
  )
}

function makePiece(u: Fighter) {
  const group = new THREE.Group()
  group.userData.fighterId = u.id
  const body = new THREE.Group()
  body.name = "body"
  const baseR = u.hero ? 0.46 : u.cls === "monster" ? 0.5 : 0.36
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(baseR, baseR * 1.04, 0.1, 28),
    new THREE.MeshStandardMaterial({ color: "#1a1410", roughness: 0.55, metalness: 0.18 }),
  )
  base.position.y = 0.05
  base.castShadow = true
  base.receiveShadow = true
  body.add(base)
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(baseR * 0.92, 0.028, 8, 28),
    new THREE.MeshStandardMaterial({ color: u.side === "atk" ? "#c9a15a" : "#8a3a2a", roughness: 0.4, metalness: 0.35 }),
  )
  rim.rotation.x = Math.PI / 2
  rim.position.y = 0.1
  body.add(rim)
  const standee = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, alphaTest: 0.25 }))
  standee.name = "standee"
  standee.center.set(0.5, 0)
  standee.position.y = 0.08
  body.add(standee)
  group.add(body)
  const focus = new THREE.Mesh(
    new THREE.RingGeometry(baseR + 0.06, baseR + 0.14, 28),
    new THREE.MeshBasicMaterial({ color: "#e2c07a", side: THREE.DoubleSide }),
  )
  focus.name = "focus"
  focus.rotation.x = -Math.PI / 2
  focus.position.y = 0.12
  focus.visible = false
  group.add(focus)
  return group
}

function dressBoard(scene: THREE.Scene, grog: boolean) {
  const stone = new THREE.MeshStandardMaterial({ color: "#6a645c", roughness: 0.88, metalness: 0.04 })
  const wood = new THREE.MeshStandardMaterial({ color: "#5a3a22", roughness: 0.8 })
  const ruin = (x: number, z: number, w: number, h: number, d: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), stone)
    mesh.position.set(x, h / 2, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  ruin(-6.4, -3.6, 1.8, 1.1, 0.38)
  ruin(-5.2, -3.8, 0.4, 1.6, 0.4)
  ruin(6.2, 3.4, 2.1, 0.9, 0.36)
  ruin(5.4, 3.7, 0.38, 1.4, 0.38)
  ruin(0.2, -4.4, 2.4, 0.55, 0.7)
  for (const [x, z, s] of [[-3.2, 3.8, 0.42], [3.6, -3.5, 0.5], [4.8, 1.2, 0.28], [-4.4, 0.6, 0.34], [1.8, 4.1, 0.3]] as const) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), new THREE.MeshStandardMaterial({ color: "#5a564e", roughness: 0.95 }))
    rock.position.set(x, s * 0.45, z)
    rock.rotation.set(0.4, x, 0.2)
    rock.castShadow = true
    scene.add(rock)
  }
  for (const [x, z] of [[-6.8, 3.8], [6.9, -3.6], [-7.1, -1.2], [7.0, 1.6], [-5.6, 4.6], [5.8, 4.2], [-4.2, -4.6], [4.4, -4.4], [-7.4, 1.8], [7.3, -1.4]] as const) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.7, 6), wood)
    trunk.position.set(x, 0.35, z)
    trunk.castShadow = true
    scene.add(trunk)
    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(0.55, 1.3, 7),
      new THREE.MeshStandardMaterial({ color: grog ? "#2a3a24" : "#2d4a28", roughness: 0.9 }),
    )
    crown.position.set(x, 1.2, z)
    crown.castShadow = true
    scene.add(crown)
  }
  const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.28, 10), new THREE.MeshStandardMaterial({ color: "#3a2a1c", metalness: 0.4, roughness: 0.45 }))
  brazier.position.set(-5.4, 0.2, 2.6)
  scene.add(brazier)
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 8), new THREE.MeshBasicMaterial({ color: "#ff8a30" }))
  flame.position.set(-5.4, 0.55, 2.6)
  scene.add(flame)
  const hall = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, grog ? 0.9 : 1.05, 1.2),
    new THREE.MeshStandardMaterial({ color: grog ? "#3a2a22" : "#6a4a30", roughness: 0.78 }),
  )
  hall.position.set(grog ? 5.6 : 5.8, 0.5, -2.8)
  hall.castShadow = true
  scene.add(hall)
  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(1.25, 0.7, 4),
    new THREE.MeshStandardMaterial({ color: grog ? "#2a2018" : "#6a3a22", roughness: 0.7 }),
  )
  roof.position.set(hall.position.x, 1.2, hall.position.z)
  roof.rotation.y = Math.PI / 4
  scene.add(roof)
}

function paintBoard(grog: boolean) {
  const c = document.createElement("canvas")
  c.width = 1024
  c.height = 704
  const g = c.getContext("2d")!
  g.fillStyle = "#5eae40"
  g.fillRect(0, 0, 1024, 704)
  for (let i = 0; i < 4200; i++) {
    g.strokeStyle = i % 3 === 0 ? "#7dcc52" : i % 3 === 1 ? "#4e9a38" : "#6fbf4a"
    g.lineWidth = 1.2
    const x = Math.random() * 1024
    const y = Math.random() * 704
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + (Math.random() - 0.5) * 4, y - 4 - Math.random() * 6)
    g.stroke()
  }
  for (let i = 0; i < 80; i++) {
    g.fillStyle = i % 2 ? "#f2d36a" : "#f4f0e4"
    g.beginPath()
    g.arc(Math.random() * 1024, Math.random() * 704, 1.6, 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = "#3a4a30"
  for (let i = 0; i < 40; i++) {
    g.beginPath()
    g.ellipse(80 + Math.random() * 860, 60 + Math.random() * 580, 30 + Math.random() * 50, 16 + Math.random() * 24, Math.random(), 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = "#5a4a38"
  g.beginPath()
  g.moveTo(430, 0)
  g.quadraticCurveTo(500, 350, 470, 704)
  g.lineTo(590, 704)
  g.quadraticCurveTo(560, 350, 610, 0)
  g.fill()
  g.fillStyle = "#6a5a46"
  for (let y = 8; y < 704; y += 18) {
    for (let x = 448; x < 590; x += 22) {
      g.fillStyle = (x + y) % 3 === 0 ? "#746450" : "#5c4c3a"
      g.fillRect(x + ((y / 18) % 2) * 8, y, 16, 12)
    }
  }
  g.strokeStyle = "rgba(40,70,90,0.85)"
  g.lineWidth = 28
  g.beginPath()
  g.moveTo(70, 0)
  g.quadraticCurveTo(140, 340, 90, 704)
  g.stroke()
  g.strokeStyle = "rgba(170,200,210,0.25)"
  g.lineWidth = 4
  g.stroke()
  g.fillStyle = "rgba(90,30,24,0.28)"
  for (let i = 0; i < 18; i++) {
    g.beginPath()
    g.ellipse(300 + Math.random() * 420, 180 + Math.random() * 340, 8 + Math.random() * 16, 4 + Math.random() * 8, Math.random(), 0, Math.PI * 2)
    g.fill()
  }
  if (grog) {
    g.fillStyle = "#2a2018"
    g.fillRect(760, 80, 140, 70)
  }
  return c
}

function buildRoster(battle: BattleResult, cap: number): Fighter[] {
  return [
    ...expand(battle, "atk", battle.attackerFaction, cap),
    ...expand(battle, "def", battle.defenderFaction === "grog" ? "grog" : "viking", cap),
  ]
}

function expand(battle: BattleResult, side: "atk" | "def", faction: Faction, cap: number): Fighter[] {
  const units = side === "atk" ? battle.attackerUnits : battle.defenderUnits
  const champs = side === "atk" ? battle.attackerChamps : battle.defenderChamps
  const pool = faction === "grog" ? GROGS : VIKINGS
  const out: Fighter[] = []
  const seen = new Map<string, number>()
  const push = (raw: string, cls: UnitClass, art: string, hero: boolean, slot: number) => {
    const n = (seen.get(raw) ?? 0) + 1
    seen.set(raw, n)
    const name = n === 1 ? raw : `${raw} ${n}`
    out.push({
      id: `${side}-${slot}-${name}`,
      name,
      side,
      cls,
      faction,
      hero,
      art,
      hp: hero ? 42 : 22,
      maxHp: hero ? 42 : 22,
      alive: true,
      x: (side === "atk" ? -0.54 : 0.54) + (slot % 2 === 0 ? (slot < 4 ? -0.14 : -0.06) : (slot < 4 ? 0.14 : 0.06)),
      z: [-2.62, -1.92, -1.28, -0.7, -0.18, 0.28, 0.7, 1.08][slot] ?? (slot - 3.5) * 0.42,
      state: "idle",
      stateT: Math.random(),
      flash: 0,
      knock: 0,
      fall: 0,
      struck: false,
    })
  }
  champs.slice(0, 2).forEach((c, i) => {
    const def = championById(c.id)
    push(c.name, def ? championClass(def) : "infantry", standeeOf(c.art, c.id, faction), true, i)
  })
  const srcs = units.length ? units : [{ name: "Huscarl", cls: "infantry" }]
  let n = 0
  while (out.length < cap) {
    const src = srcs[n % srcs.length]
    const cls = (["infantry", "archer", "cavalry", "monster"] as string[]).includes(src.cls) ? src.cls as UnitClass : "infantry"
    const use = cls === "archer" ? (faction === "grog" ? "sharga" : "lana") : cls === "monster" ? (faction === "grog" ? "urzog" : "ralph") : pool[(out.length + n) % pool.length]
    const role = cls === "archer" ? (faction === "grog" ? "Arrer boyz" : "Archers") : cls === "monster" ? (faction === "grog" ? "Troll" : "Huscarls") : cls === "cavalry" ? (faction === "grog" ? "Boar riders" : "Riders") : (faction === "grog" ? "Boyz" : "Huscarls")
    push(role, cls, use, false, out.length)
    n++
  }
  return out
}

function standeeOf(art: string | null | undefined, id: string, faction: Faction) {
  const fromArt = art?.match(/champions\/([a-z0-9]+)/)?.[1]
  if (fromArt && (VIKINGS.includes(fromArt) || GROGS.includes(fromArt))) return fromArt
  if (VIKINGS.includes(id) || GROGS.includes(id)) return id
  return faction === "grog" ? "gorgrath" : "ryan"
}
