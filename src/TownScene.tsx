import { useEffect, useRef } from "react"
import * as THREE from "three"
import { asset } from "@/art"
import type { Faction } from "@/shared/types.ts"

export type TownLevels = {
  hall: number
  forge: number
  walls: number
  dock: number
  yard: number
  shrine: number
}

export type TownLook = {
  name: string
  faction: Faction
  shore: boolean
  levels: TownLevels
  walkers: string[]
  pulse: keyof TownLevels | null
  gold?: number
  level?: number
  quest?: string
}

const VIKING_WALK = ["ryan", "lana", "kali", "billy", "emma", "ralph", "james", "anna"]
const GROG_WALK = ["gorgrath", "mogdura", "brakka", "zug", "sharga", "krull", "grimtusk", "urzog"]

export function walkersFor(faction: Faction) {
  return faction === "grog" ? GROG_WALK : VIKING_WALK
}

export function TownScene({ look }: { look: TownLook }) {
  const host = useRef<HTMLDivElement>(null)
  const lookRef = useRef(look)
  lookRef.current = look

  useEffect(() => {
    const el = host.current
    if (!el) return
    const canvas = document.createElement("canvas")
    canvas.style.width = "100%"
    canvas.style.height = "100%"
    el.appendChild(canvas)
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
    } catch {
      return
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.28

    const scene = new THREE.Scene()
    scene.background = new THREE.Color("#8ec8ef")
    scene.fog = new THREE.Fog("#b7dcf2", 26, 52)
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80)
    camera.position.set(8.4, 8.6, 11.4)
    camera.lookAt(0, 0.85, 0.1)

    scene.add(new THREE.HemisphereLight("#fff4d8", "#4d7a38", 1.15))
    const sun = new THREE.DirectionalLight("#fff1cc", 2.15)
    sun.position.set(-8, 16, 7)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.camera.near = 1
    sun.shadow.camera.far = 40
    sun.shadow.camera.left = -16
    sun.shadow.camera.right = 16
    sun.shadow.camera.top = 16
    sun.shadow.camera.bottom = -16
    scene.add(sun)
    const fill = new THREE.DirectionalLight("#cfe6ff", 0.45)
    fill.position.set(8, 6, -4)
    scene.add(fill)

    const root = new THREE.Group()
    scene.add(root)
    const people = new THREE.Group()
    scene.add(people)

    let builtKey = ""
    let walkerKey = ""
    const textures = new Map<string, THREE.Texture>()
    const loader = new THREE.TextureLoader()
    let alive = true
    const clock = new THREE.Clock()

    const fit = () => {
      const w = Math.max(1, el.clientWidth)
      const h = Math.max(1, el.clientHeight)
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.fov = camera.aspect < 0.8 ? 46 : 36
      camera.updateProjectionMatrix()
    }
    fit()

    const rebuild = (lookNow: TownLook) => {
      const key = `${lookNow.faction}:${lookNow.shore}:${JSON.stringify(lookNow.levels)}:${lookNow.pulse ?? ""}`
      if (key === builtKey) return
      builtKey = key
      disposeGroup(root)
      root.clear()
      buildTown(root, lookNow)
    }

    const loop = () => {
      if (!alive) return
      const lookNow = lookRef.current
      rebuild(lookNow)
      const t = clock.getElapsedTime()
      const sway = Math.sin(t * 0.1) * 0.22
      camera.position.set(8.4 + sway, 8.6, 11.4 - sway * 0.25)
      camera.lookAt(0, 0.85, 0.1)

      const count = Math.min(8, lookNow.walkers.length)
      const nextWalkers = `${lookNow.faction}:${count}`
      if (walkerKey !== nextWalkers) {
        walkerKey = nextWalkers
        while (people.children.length) people.remove(people.children[0])
        for (let i = 0; i < count; i++) {
          const id = lookNow.walkers[i]
          if (!textures.has(id)) {
            loader.load(asset(`standees/${id}.png`), (tex) => {
              tex.colorSpace = THREE.SRGBColorSpace
              textures.set(id, tex)
            })
          }
          const group = new THREE.Group()
          const shadow = new THREE.Mesh(
            new THREE.CircleGeometry(0.28, 16),
            new THREE.MeshBasicMaterial({ color: "#1a2410", transparent: true, opacity: 0.32 }),
          )
          shadow.rotation.x = -Math.PI / 2
          shadow.position.y = 0.02
          group.add(shadow)
          const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, alphaTest: 0.2 }))
          sprite.name = "standee"
          sprite.center.set(0.5, 0)
          group.add(sprite)
          people.add(group)
        }
      }
      for (let i = 0; i < people.children.length; i++) {
        const group = people.children[i]
        const id = lookNow.walkers[i]
        const tex = textures.get(id)
        const sprite = group.getObjectByName("standee") as THREE.Sprite
        if (tex && sprite.material.map !== tex) {
          sprite.material.map = tex
          sprite.material.needsUpdate = true
        }
        const img = tex?.image as { width?: number; height?: number } | undefined
        const aspect = (img?.width ?? 2) / Math.max(1, img?.height ?? 3)
        const tall = 0.92
        sprite.scale.set(tall * aspect, tall, 1)
        const spots: [number, number][] = [[-1.7, 0.55], [1.9, 0.45], [-0.4, 2.55], [2.2, 2.15], [-2.4, -0.15], [0.7, -2.55], [-3.6, 0.55], [3.5, 0.35]]
        const spot = spots[i % spots.length]
        const bob = Math.abs(Math.sin(t * 5 + i)) * 0.03
        group.position.set(spot[0] + Math.sin(t * 0.35 + i) * 0.06, bob, spot[1] + Math.cos(t * 0.3 + i) * 0.05)
      }

      root.traverse((obj) => {
        if (obj.userData.pulse) {
          const grow = 0.86 + Math.sin(t * 6) * 0.06
          obj.scale.setScalar(grow)
        }
        if (obj.userData.flame) {
          obj.scale.y = 0.85 + Math.sin(t * 10) * 0.18
        }
        if (obj.userData.smoke) {
          const rise = ((t * 0.22 + obj.userData.smoke) % 1)
          obj.position.y = obj.userData.baseY + rise * 0.7
          obj.position.x = obj.userData.baseX + Math.sin(t * 0.8 + obj.userData.smoke * 6) * 0.08
          const mat = (obj as THREE.Sprite).material as THREE.SpriteMaterial
          mat.opacity = 0.28 * (1 - rise)
          obj.scale.setScalar(0.28 + rise * 0.42)
        }
      })
      renderer.render(scene, camera)
      requestAnimationFrame(loop)
    }
    requestAnimationFrame(loop)
    window.addEventListener("resize", fit)
    return () => {
      alive = false
      window.removeEventListener("resize", fit)
      disposeGroup(root)
      disposeGroup(people)
      for (const tex of textures.values()) tex.dispose()
      renderer.dispose()
      if (canvas.parentElement === el) el.removeChild(canvas)
    }
  }, [])

  return (
    <div className="town-scene" aria-label={`${look.name} town`}>
      <div ref={host} className="town-canvas" />
      <div className="town-hud">
        {look.quest && <div className="quest-card">{look.quest}</div>}
        <div className="town-res">
          <span>Gold {look.gold ?? 0}</span>
          <b>{look.level ?? 1}</b>
          <span>Hall {look.levels.hall}</span>
        </div>
      </div>
    </div>
  )
}

function buildTown(root: THREE.Group, look: TownLook) {
  const grog = look.faction === "grog"
  const grassMap = grassTexture(grog)
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(48, 48, 1, 1),
    new THREE.MeshStandardMaterial({ map: grassMap, color: grog ? "#d5e2b0" : "#ffffff", roughness: 0.96 }),
  )
  grass.rotation.x = -Math.PI / 2
  grass.receiveShadow = true
  root.add(grass)

  const dirt = new THREE.Mesh(
    new THREE.CircleGeometry(5.6, 36),
    new THREE.MeshStandardMaterial({ map: dirtTexture(grog), color: "#ffffff", roughness: 0.92 }),
  )
  dirt.rotation.x = -Math.PI / 2
  dirt.position.y = 0.03
  dirt.receiveShadow = true
  root.add(dirt)

  path(root, 0, 0.2, 0.3, 7.4, 0.62)
  path(root, -5.4, 0.6, 5.6, -0.4, 0.5)
  path(root, 0.2, 0.1, 2.4, -4.6, 0.42)
  path(root, -1.2, 1.4, -4.8, 3.6, 0.38)
  path(root, -2.4, -0.2, -0.2, 0.1, 0.28)
  path(root, 0.2, 0.1, 2.6, 1.5, 0.28)
  for (let i = 0; i < 14; i++) {
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.04, 7), new THREE.MeshStandardMaterial({ color: "#c4b49a", roughness: 0.9 }))
    stone.position.set(-0.4 + (i % 7) * 0.28, 0.05, 0.4 + Math.floor(i / 7) * 0.32)
    root.add(stone)
  }

  if (look.shore || look.levels.dock > 0) {
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(5.2, 28),
      new THREE.MeshStandardMaterial({ color: "#3d8fbe", roughness: 0.25, metalness: 0.15 }),
    )
    water.rotation.x = -Math.PI / 2
    water.position.set(-9.2, 0.03, 6.4)
    root.add(water)
  }

  field(root, 8.4, -7.2, grog)
  field(root, 10.2, -4.4, grog)
  quarry(root, -8.6, -6.4)

  const treeSpots: [number, number, number][] = []
  for (let i = 0; i < 72; i++) {
    const a = i * 1.37
    const ring = 7.2 + (i % 7) * 0.72
    const x = Math.cos(a) * ring + ((i * 3) % 5) * 0.16
    const z = Math.sin(a) * ring * 0.9
    if (z > 5.2) continue
    if (z > 4.4 && Math.abs(x) < 4.2) continue
    treeSpots.push([x, z, 0.9 + (i % 5) * 0.12])
  }
  treeSpots.push([-4.2, -6.8, 1.35], [-7.0, 4.2, 1.15], [7.2, -5.6, 1.3], [-5.4, 3.2, 1.0], [5.6, 2.8, 0.95], [-8.4, -2.2, 1.4], [8.6, 1.4, 1.35])
  for (const [x, z, s] of treeSpots) tree(root, x, z, s, grog)
  for (const [x, z] of [[-4.6, 2.2], [4.8, 1.4], [-2.2, 4.6], [3.4, -4.8], [5.6, -2.2], [-5.4, -1.6], [-6.2, 2.8], [6.4, 0.4], [-1.6, 5.4], [2.8, 5.2]] as const) bush(root, x, z, grog)
  for (const [x, z, s] of [[-5.8, -4.2, 0.45], [6.2, 3.6, 0.38], [-7.4, 1.2, 0.5], [2.2, 6.6, 0.32], [-9.2, 3.4, 0.7], [8.8, -2.8, 0.62], [-3.4, -7.6, 0.55]] as const) rock(root, x, z, s)
  cliffRidge(root, -9.2, -12.4, 8.4, 4.8)
  cliffRidge(root, -0.6, -13.4, 8.8, 5.4)
  cliffRidge(root, 7.6, -12.2, 7.6, 4.6)
  cliffRidge(root, 12.6, -6.8, 5.2, 3.8)
  cliffRidge(root, -12.8, -6.2, 5.0, 4.0)
  for (let i = 0; i < 70; i++) {
    const a = i * 1.9
    const r = 3.6 + (i % 8) * 0.62
    tuft(root, Math.cos(a) * r, Math.sin(a) * r * 0.85, grog, i)
  }
  for (let i = 0; i < 54; i++) flower(root, Math.cos(i * 2.3) * (4.4 + (i % 5) * 0.7), Math.sin(i * 1.7) * (4.0 + (i % 4) * 0.65), i)
  place(root, tent(grog ? "#8a4030" : "#c9843a"), -1.6, 3.4, false)
  place(root, tent("#d8c48a"), 1.5, 3.5, false)
  place(root, hut(grog), -4.6, -0.6, false)
  place(root, hut(grog), 4.5, 2.2, false)
  place(root, hut(grog), -4.8, 3.4, false)
  place(root, tent("#e0c36a"), -3.4, 3.6, false)
  place(root, tent(grog ? "#6a3020" : "#3d6ea8"), 3.6, 3.4, false)
  fence(root, -4.6, 2.2, 1.6, 0.2)
  fence(root, 4.4, -1.4, 1.5, -0.3)
  for (const [x, z, s] of [[-2.6, 4.4, 0.22], [2.8, 4.2, 0.18], [-5.2, 1.2, 0.26], [5.0, 0.2, 0.2], [-1.2, 4.8, 0.16]] as const) rock(root, x, z, s)
  barrel(root, -1.2, 2.8)
  barrel(root, 2.0, 2.9)
  crate(root, 0.6, 3.2)
  hayBale(root, -3.6, -3.2)
  woodpile(root, 3.4, 2.8)
  firePit(root, 0.4, 3.6)
  for (let i = 0; i < 8; i++) animal(root, -4.8 + (i % 4) * 0.28, -3.6 + Math.floor(i / 4) * 0.3, i)

  const wallR = 5.3 + Math.min(3, look.levels.walls) * 0.25
  if (look.levels.walls > 0) palisade(root, wallR, look.levels.walls, grog, look.pulse === "walls", look.levels.walls >= 2)
  firePit(root, -2.2, 0.4)
  firePit(root, 1.8, -0.2)

  const hallScale = 1 + look.levels.hall * 0.12
  place(root, longhouse(2.6 * hallScale, 1.7 * hallScale, 1.35 + look.levels.hall * 0.12, grog, true), -0.4, -1.3, look.pulse === "hall")
  if (look.levels.hall < 2) {
    place(root, tent(grog ? "#8a4030" : "#d4783a"), -1.8, 0.6, false)
    place(root, tent("#c4a15a"), 1.6, -0.4, false)
  }
  place(root, longhouse(1.7, 1.2, 1.05, grog, false), -3.1, -2.2, false)
  place(root, longhouse(1.8, 1.25, 1.1, grog, false), 2.6, -2.5, false)
  place(root, longhouse(1.55, 1.15, 1.0, grog, false), -3.0, 1.8, false)
  place(root, longhouse(1.6, 1.15, 1.02, grog, false), 2.8, 1.6, false)
  if (look.levels.hall >= 2) place(root, longhouse(1.45, 1.05, 0.95, grog, false), -0.2, 3.1, false)
  if (look.levels.hall >= 3) place(root, longhouse(1.4, 1.0, 0.95, grog, false), 3.6, -0.2, false)
  if (look.levels.hall >= 4) place(root, longhouse(1.35, 1.0, 0.92, grog, false), -4.2, 0.2, false)

  place(root, shrine(grog, Math.max(1, look.levels.shrine)), 3.4, -3.6, look.pulse === "shrine")
  if (look.levels.forge > 0) place(root, forge(look.levels.forge, grog), -3.8, 0.3, look.pulse === "forge")
  if (look.levels.yard > 0) place(root, yard(look.levels.yard), 0.3, 1.5, look.pulse === "yard")
  place(root, well(grog), 0.2, 0.1, false)
  place(root, stall("#c45032"), -1.5, 0.8, false)
  place(root, stall("#3d6ea8"), 1.3, 0.9, false)
  if (look.levels.hall >= 1) place(root, stall("#e0c36a"), -0.3, 2.0, false)
  if (look.levels.dock > 0) place(root, dock(look.levels.dock), -6.6, 5.4, look.pulse === "dock")

  for (const [x, z] of [[-1.9, -0.4], [1.8, -0.8], [-2.6, 2.4], [2.4, 2.3], [-0.8, 1.5], [0.9, -1.8], [3.2, 0.4], [-3.4, 0.8]] as const) barrel(root, x, z)
  woodpile(root, -2.2, -1.6)
  woodpile(root, 2.1, -1.9)
  place(root, cart(), -1.1, -2.4, false)
  place(root, cart(), 1.4, 2.6, false)
  rack(root, -3.6, -0.8)
  rack(root, 3.5, 0.6)
  pen(root, -4.0, 2.6, grog)
  pen(root, 4.1, -2.2, grog)
  banner(root, -0.9, 0.2, grog ? "#6a3020" : "#2f5f8a")
  banner(root, 0.8, -0.6, grog ? "#8a4030" : "#c45032")
  banner(root, 2.2, 0.3, "#e0c36a")
  hayBale(root, -2.8, 1.2)
  hayBale(root, 3.0, -1.4)
  crate(root, -0.6, 1.6)
  crate(root, 1.6, -1.5)
  crate(root, -3.2, 0.4)
  crate(root, 2.6, 1.1)
  barrel(root, -2.4, -2.8)
  barrel(root, 1.1, -2.6)
  woodpile(root, -0.8, -3.2)
  hayBale(root, 2.2, -3.1)
  fence(root, -1.8, 4.2, 1.8, 0.1)
  fence(root, 2.4, 4.3, 1.6, -0.15)
  rack(root, 0.2, 4.0)
  for (let i = 0; i < 10; i++) animal(root, 4.6 + (i % 5) * 0.22, 3.6 + Math.floor(i / 5) * 0.24, i + 3)
  for (let i = 0; i < 16; i++) flower(root, -2.2 + (i % 8) * 0.55, 1.1 + Math.floor(i / 8) * 0.4, i + 4)
}

function place(root: THREE.Group, obj: THREE.Object3D, x: number, z: number, pulse: boolean) {
  obj.position.set(x, 0, z)
  if (pulse) obj.userData.pulse = true
  root.add(obj)
}

function roundedBody(w: number, d: number, h: number) {
  const shape = new THREE.Shape()
  const r = Math.min(w, d) * 0.32
  const hw = w / 2
  const hd = d / 2
  shape.moveTo(-hw + r, -hd)
  shape.lineTo(hw - r, -hd)
  shape.quadraticCurveTo(hw + 0.04, -hd, hw, -hd + r)
  shape.lineTo(hw, hd - r)
  shape.quadraticCurveTo(hw + 0.04, hd, hw - r, hd)
  shape.lineTo(-hw + r, hd)
  shape.quadraticCurveTo(-hw - 0.04, hd, -hw, hd - r)
  shape.lineTo(-hw, -hd + r)
  shape.quadraticCurveTo(-hw - 0.04, -hd, -hw + r, -hd)
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.06, bevelSegments: 3, curveSegments: 8 })
  geo.rotateX(-Math.PI / 2)
  geo.translate(0, 0, 0)
  return geo
}

function longhouse(w: number, d: number, h: number, grog: boolean, hall: boolean) {
  const g = new THREE.Group()
  const wall = new THREE.MeshStandardMaterial({ color: grog ? "#6a4a32" : hall ? "#efe2c4" : "#e7d3ae", roughness: 0.78 })
  const timber = new THREE.MeshStandardMaterial({ color: grog ? "#3a2818" : "#5a381c", roughness: 0.68 })
  const foundation = new THREE.Mesh(roundedBody(w + 0.16, d + 0.16, 0.16), new THREE.MeshStandardMaterial({ color: "#8d877c", roughness: 0.9 }))
  foundation.position.y = 0.02
  foundation.receiveShadow = true
  g.add(foundation)
  const body = new THREE.Mesh(roundedBody(w, d, h), wall)
  body.position.y = 0.12
  body.castShadow = true
  body.receiveShadow = true
  g.add(body)
  const postAt = (x: number, z: number) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, h + 0.12, 0.09), timber)
    post.position.set(x, h / 2 + 0.1, z)
    post.castShadow = true
    g.add(post)
  }
  for (const x of [-w / 2 + 0.05, 0, w / 2 - 0.05]) {
    postAt(x, d / 2 + 0.02)
    postAt(x, -d / 2 - 0.02)
  }
  for (const z of [-d / 2 + 0.05, d / 2 - 0.05]) {
    postAt(-w / 2 - 0.02, z)
    postAt(w / 2 + 0.02, z)
  }
  for (const z of [d / 2 + 0.03, -d / 2 - 0.03]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.07, 0.07), timber)
    rail.position.set(0, h * 0.78, z)
    g.add(rail)
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.08, 0.08), timber)
    beam.position.set(0, h * 0.42, z)
    g.add(beam)
  }
  for (const x of [-w / 2 - 0.03, w / 2 + 0.03]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, d + 0.04), timber)
    side.position.set(x, h * 0.62, 0)
    g.add(side)
  }
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.06, h * 0.55, 0.06), timber)
  brace.position.set(-w * 0.28, h * 0.48, d / 2 + 0.04)
  brace.rotation.z = 0.55
  g.add(brace)
  const braceR = brace.clone()
  braceR.position.x = w * 0.28
  braceR.rotation.z = -0.55
  g.add(braceR)
  const roofMat = new THREE.MeshStandardMaterial({ map: thatchTexture(grog, hall), roughness: 0.94, side: THREE.DoubleSide })
  const rise = hall ? 1.72 : 1.46
  const roof = new THREE.Mesh(gableRoof(w + 0.78, d + 0.7, rise), roofMat)
  roof.position.y = h + 0.16
  roof.castShadow = true
  g.add(roof)
  const mid = new THREE.Mesh(gableRoof(w + 0.9, d + 0.82, rise * 0.9), new THREE.MeshStandardMaterial({ map: thatchTexture(grog, hall), color: "#e2c27a", roughness: 0.96, side: THREE.DoubleSide }))
  mid.position.y = h + 0.06
  mid.castShadow = true
  g.add(mid)
  const under = new THREE.Mesh(gableRoof(w + 1.02, d + 0.94, rise * 0.78), new THREE.MeshStandardMaterial({ color: grog ? "#5a3a22" : "#8a5a28", roughness: 0.98, side: THREE.DoubleSide }))
  under.position.y = h - 0.02
  under.castShadow = true
  g.add(under)
  const eaveMat = new THREE.MeshStandardMaterial({ color: grog ? "#6a4630" : "#d2a24a", roughness: 0.96 })
  for (const zSide of [-1, 1]) {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.9, 0.16, 0.18), eaveMat)
    lip.position.set(0, h + 0.08, zSide * (d / 2 + 0.42))
    g.add(lip)
    for (let i = 0; i < 14; i++) {
      const straw = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.38, 4), eaveMat)
      straw.position.set(-w / 2 + 0.08 + i * (w / 13), h - 0.02, zSide * (d / 2 + 0.5))
      straw.rotation.x = zSide * 1.05
      g.add(straw)
    }
  }
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, w + 0.28, 8), timber)
  ridge.rotation.z = Math.PI / 2
  ridge.position.set(0, h + rise + 0.08, 0)
  g.add(ridge)
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.7, 0.07), new THREE.MeshStandardMaterial({ color: "#3a2416" }))
  door.position.set(0, 0.38, d / 2 + 0.03)
  g.add(door)
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.78, 0.05), timber)
  doorFrame.position.set(0, 0.42, d / 2 + 0.01)
  g.add(doorFrame)
  const glow = new THREE.MeshStandardMaterial({ color: "#ffe2a0", emissive: "#ffb24a", emissiveIntensity: 0.85 })
  for (const x of [-w * 0.3, w * 0.3]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.05), glow)
    win.position.set(x, h * 0.62, d / 2 + 0.04)
    g.add(win)
    for (const side of [-1, 1]) {
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.04), timber)
      shutter.position.set(x + side * 0.2, h * 0.62, d / 2 + 0.06)
      shutter.rotation.y = side * 0.45
      g.add(shutter)
    }
  }
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.86, 0.28), new THREE.MeshStandardMaterial({ color: "#8a8478" }))
  chimney.position.set(-w * 0.28, h + 0.7, -d * 0.12)
  chimney.castShadow = true
  g.add(chimney)
  const smokeMap = smokeTexture()
  for (let i = 0; i < 5; i++) {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeMap, transparent: true, opacity: 0.22, depthWrite: false }))
    puff.position.set(-w * 0.28, h + 1.2, -d * 0.12)
    puff.scale.setScalar(0.32)
    puff.userData.smoke = i / 5
    puff.userData.baseX = -w * 0.28
    puff.userData.baseY = h + 1.18
    g.add(puff)
  }
  for (const side of [-1, 1]) dragonHead(g, side * (w / 2 - 0.02), h + rise + 0.02, side, timber)
  return g
}

function dragonHead(g: THREE.Group, x: number, y: number, side: number, timber: THREE.MeshStandardMaterial) {
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.62, 7), timber)
  neck.position.set(x, y + 0.2, 0)
  neck.rotation.z = side * -0.55
  g.add(neck)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), timber)
  head.position.set(x + side * 0.28, y + 0.48, 0)
  head.scale.set(1.35, 0.9, 0.85)
  g.add(head)
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.32, 6), timber)
  snout.position.set(x + side * 0.5, y + 0.42, 0)
  snout.rotation.z = side * -Math.PI / 2
  g.add(snout)
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.1), timber)
  jaw.position.set(x + side * 0.44, y + 0.32, 0)
  g.add(jaw)
  for (const hornSide of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.32, 5), timber)
    horn.position.set(x + side * 0.22, y + 0.66, hornSide * 0.07)
    horn.rotation.z = side * 0.35
    horn.rotation.x = hornSide * 0.45
    g.add(horn)
  }
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), new THREE.MeshStandardMaterial({ color: "#ffe2a0", emissive: "#ffb24a", emissiveIntensity: 0.8 }))
  eye.position.set(x + side * 0.3, y + 0.52, 0.08)
  g.add(eye)
}

function hut(grog: boolean) {
  const g = new THREE.Group()
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.7, 10), new THREE.MeshStandardMaterial({ color: grog ? "#6a4a32" : "#c4a06a", roughness: 0.88 }))
  wall.position.y = 0.35
  wall.castShadow = true
  g.add(wall)
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.86, 0.7, 10), new THREE.MeshStandardMaterial({ map: thatchTexture(grog, false), roughness: 0.94 }))
  roof.position.y = 1.02
  roof.castShadow = true
  g.add(roof)
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.38, 0.06), new THREE.MeshStandardMaterial({ color: "#3a2416" }))
  door.position.set(0, 0.22, 0.68)
  g.add(door)
  return g
}

function shrine(grog: boolean, level: number) {
  const g = new THREE.Group()
  const stone = new THREE.MeshStandardMaterial({ color: grog ? "#6a6458" : "#d5cfc2", roughness: 0.8 })
  const nave = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.3 + level * 0.08, 2.2), stone)
  nave.position.y = 0.7
  nave.castShadow = true
  g.add(nave)
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.9, 4), new THREE.MeshStandardMaterial({ color: grog ? "#4a3020" : "#8a4030", roughness: 0.7 }))
  roof.position.y = 1.85
  roof.rotation.y = Math.PI / 4
  roof.castShadow = true
  g.add(roof)
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.1 + level * 0.15, 0.7), stone)
  tower.position.set(0, 1.15, 0.85)
  tower.castShadow = true
  g.add(tower)
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.1, 4), new THREE.MeshStandardMaterial({ color: grog ? "#5a3030" : "#7a3428" }))
  spire.position.set(0, 2.7 + level * 0.1, 0.85)
  spire.rotation.y = Math.PI / 4
  g.add(spire)
  return g
}

function forge(level: number, grog: boolean) {
  const g = longhouse(1.5, 1.15, 1.0 + level * 0.05, true, false)
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.9, 0.32), new THREE.MeshStandardMaterial({ color: "#5a564c" }))
  chimney.position.set(0.4, 1.5, -0.2)
  g.add(chimney)
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.4, 6), new THREE.MeshBasicMaterial({ color: grog ? "#ff6a28" : "#ff8a32" }))
  flame.position.set(0.55, 0.45, 0.7)
  flame.userData.flame = true
  g.add(flame)
  return g
}

function yard(level: number) {
  const g = new THREE.Group()
  for (let i = 0; i < 2 + level; i++) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.1, 6), new THREE.MeshStandardMaterial({ color: "#6a4424" }))
    post.position.set(i * 0.55 - 0.4, 0.55, 0)
    g.add(post)
    const target = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), new THREE.MeshStandardMaterial({ color: "#f2efe6", side: THREE.DoubleSide }))
    target.position.set(i * 0.55 - 0.4, 0.85, 0.06)
    g.add(target)
    const bull = new THREE.Mesh(new THREE.CircleGeometry(0.08, 12), new THREE.MeshStandardMaterial({ color: "#c44532", side: THREE.DoubleSide }))
    bull.position.set(i * 0.55 - 0.4, 0.85, 0.07)
    g.add(bull)
  }
  return g
}

function well(grog: boolean) {
  const g = new THREE.Group()
  const stone = new THREE.MeshStandardMaterial({ color: grog ? "#6a6458" : "#cfc6b4", roughness: 0.86 })
  const timber = new THREE.MeshStandardMaterial({ color: "#5a381c", roughness: 0.7 })
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.42, 16), stone)
  ring.position.y = 0.21
  ring.castShadow = true
  g.add(ring)
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16), new THREE.MeshStandardMaterial({ color: "#3d7ea0" }))
  water.rotation.x = -Math.PI / 2
  water.position.y = 0.4
  g.add(water)
  for (const x of [-0.38, 0.38]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.05, 6), timber)
    post.position.set(x, 0.72, 0)
    g.add(post)
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.07), timber)
  beam.position.y = 1.22
  g.add(beam)
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.38, 4), new THREE.MeshStandardMaterial({ color: grog ? "#4a3020" : "#8a4030" }))
  roof.position.y = 1.48
  roof.rotation.y = Math.PI / 4
  g.add(roof)
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.12, 8), timber)
  bucket.position.set(0, 0.78, 0)
  g.add(bucket)
  return g
}

function stall(cloth: string) {
  const g = new THREE.Group()
  const table = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.55), new THREE.MeshStandardMaterial({ color: "#6a4424" }))
  table.position.y = 0.42
  table.castShadow = true
  g.add(table)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.06, 0.7), new THREE.MeshStandardMaterial({ color: cloth }))
  canopy.position.y = 0.95
  canopy.rotation.z = 0.08
  g.add(canopy)
  for (const x of [-0.4, 0.4]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.95, 6), new THREE.MeshStandardMaterial({ color: "#5a3a22" }))
    post.position.set(x, 0.48, 0.22)
    g.add(post)
  }
  return g
}

function dock(level: number) {
  const g = new THREE.Group()
  const pier = new THREE.Mesh(new THREE.BoxGeometry(2.4 + level * 0.3, 0.12, 0.7), new THREE.MeshStandardMaterial({ color: "#8b6240" }))
  pier.position.y = 0.16
  pier.castShadow = true
  g.add(pier)
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.28, 0.42), new THREE.MeshStandardMaterial({ color: "#5a3a22" }))
  hull.position.set(0.2, 0.2, 0.7)
  g.add(hull)
  return g
}

function palisade(root: THREE.Group, radius: number, level: number, grog: boolean, pulse: boolean, stone: boolean) {
  const timber = new THREE.MeshStandardMaterial({ color: grog ? "#4a3420" : "#6a4428", roughness: 0.82 })
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTexture(grog), color: grog ? "#8a8478" : "#d2cdc2", roughness: 0.88 })
  const mat = stone ? stoneMat : timber
  const h = stone ? 1.15 + level * 0.12 : 1.35
  const gateGap = 0.3
  if (stone) {
    const n = 36
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < gateGap) continue
      const seg = new THREE.Mesh(new THREE.BoxGeometry(1.05, h, 0.38), mat)
      seg.position.set(Math.cos(a) * radius, h / 2, Math.sin(a) * radius)
      seg.rotation.y = -a
      seg.castShadow = true
      seg.receiveShadow = true
      if (pulse) seg.userData.pulse = true
      root.add(seg)
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.4), mat)
      merlon.position.set(Math.cos(a) * radius, h + 0.12, Math.sin(a) * radius)
      merlon.rotation.y = -a
      root.add(merlon)
    }
  } else {
    const stakes = 120
    for (let i = 0; i < stakes; i++) {
      const a = (i / stakes) * Math.PI * 2
      if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < gateGap) continue
      const stoneSection = i % 20 < 6
      if (stoneSection) {
        if (i % 3 !== 0) continue
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.34), stoneMat)
        seg.position.set(Math.cos(a) * radius, 0.52, Math.sin(a) * radius)
        seg.rotation.y = -a
        seg.castShadow = true
        if (pulse) seg.userData.pulse = true
        root.add(seg)
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.36), stoneMat)
        merlon.position.set(Math.cos(a) * radius, 1.16, Math.sin(a) * radius)
        merlon.rotation.y = -a
        root.add(merlon)
        continue
      }
      const stakeH = h + ((i * 7) % 5) * 0.04
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, stakeH, 5), timber)
      stake.position.set(Math.cos(a) * radius, stakeH / 2, Math.sin(a) * radius)
      stake.castShadow = true
      if (pulse) stake.userData.pulse = true
      root.add(stake)
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 5), timber)
      tip.position.set(Math.cos(a) * radius, stakeH + 0.1, Math.sin(a) * radius)
      root.add(tip)
    }
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    if (i === 0) continue
    watchtower(root, Math.cos(a) * radius, Math.sin(a) * radius, h, stone ? stoneMat : stoneMat, grog, true)
  }
  gatehouse(root, radius, h, stoneMat, grog, true)
}

function watchtower(root: THREE.Group, x: number, z: number, h: number, mat: THREE.Material, grog: boolean, stone: boolean) {
  const tower = new THREE.Group()
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, h + 1.05, 12), mat)
  shaft.position.y = (h + 1.05) / 2
  shaft.castShadow = true
  tower.add(shaft)
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 12), mat)
  deck.position.y = h + 1.08
  tower.add(deck)
  if (stone) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2
      const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), mat)
      merlon.position.set(Math.cos(a) * 0.5, h + 1.24, Math.sin(a) * 0.5)
      tower.add(merlon)
    }
  }
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.7, 8), new THREE.MeshStandardMaterial({ color: grog ? "#4a3020" : "#8a4030" }))
  cap.position.y = h + 1.52
  tower.add(cap)
  tower.position.set(x, 0, z)
  root.add(tower)
}

function gatehouse(root: THREE.Group, radius: number, h: number, mat: THREE.Material, grog: boolean, stone: boolean) {
  const gate = new THREE.Group()
  for (const z of [-0.72, 0.72]) {
    const post = new THREE.Mesh(stone ? new THREE.BoxGeometry(0.42, h + 0.7, 0.42) : new THREE.CylinderGeometry(0.16, 0.18, h + 0.7, 8), mat)
    post.position.set(0, (h + 0.7) / 2, z)
    post.castShadow = true
    gate.add(post)
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.42, 6), new THREE.MeshStandardMaterial({ color: grog ? "#4a3020" : "#8a4030" }))
    cap.position.set(0, h + 0.92, z)
    gate.add(cap)
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 1.7), mat)
  lintel.position.y = h + 0.42
  gate.add(lintel)
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.1, h * 0.78, 1.05), new THREE.MeshStandardMaterial({ color: "#4a301c" }))
  door.position.set(0.04, h * 0.4, 0)
  gate.add(door)
  gate.position.set(radius, 0, 0)
  root.add(gate)
}

function firePit(root: THREE.Group, x: number, z: number) {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), new THREE.MeshStandardMaterial({ color: "#8a8478" }))
    stone.position.set(x + Math.cos(a) * 0.28, 0.08, z + Math.sin(a) * 0.28)
    root.add(stone)
  }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 6), new THREE.MeshBasicMaterial({ color: "#ff8a32" }))
  flame.position.set(x, 0.28, z)
  flame.userData.flame = true
  root.add(flame)
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), new THREE.MeshBasicMaterial({ color: "#ffd27a" }))
  glow.position.set(x, 0.16, z)
  root.add(glow)
}

function smokeTexture() {
  const c = document.createElement("canvas")
  c.width = 64
  c.height = 64
  const g = c.getContext("2d")!
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30)
  grad.addColorStop(0, "rgba(230,226,218,0.55)")
  grad.addColorStop(0.45, "rgba(210,206,198,0.22)")
  grad.addColorStop(1, "rgba(200,196,188,0)")
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function grassTexture(grog: boolean) {
  const c = document.createElement("canvas")
  c.width = 512
  c.height = 512
  const g = c.getContext("2d")!
  g.fillStyle = grog ? "#5d7a38" : "#62b044"
  g.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 180; i++) {
    g.fillStyle = i % 3 === 0 ? "rgba(120,196,70,0.35)" : i % 3 === 1 ? "rgba(70,140,48,0.28)" : "rgba(150,210,80,0.22)"
    g.beginPath()
    g.ellipse((i * 97) % 512, (i * 53) % 512, 18 + (i % 16), 10 + (i % 9), i, 0, Math.PI * 2)
    g.fill()
  }
  for (let i = 0; i < 7000; i++) {
    const x = (i * 73 + (i % 11) * 17) % 512
    const y = (i * 41 + (i % 7) * 13) % 512
    g.strokeStyle = i % 4 === 0 ? "#7dcc52" : i % 4 === 1 ? "#4e9a38" : i % 4 === 2 ? "#6fbf4a" : "#8ad45c"
    g.lineWidth = 1
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + ((i % 5) - 2) * 0.6, y - 4 - (i % 5))
    g.stroke()
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = i % 3 === 0 ? "#f2d36a" : i % 3 === 1 ? "#f7f3ea" : "#e28ab0"
    g.beginPath()
    g.arc((i * 67 + 11) % 512, (i * 97 + 19) % 512, 2.4, 0, Math.PI * 2)
    g.fill()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(10, 10)
  return tex
}

function dirtTexture(grog: boolean) {
  const c = document.createElement("canvas")
  c.width = 256
  c.height = 256
  const g = c.getContext("2d")!
  g.fillStyle = grog ? "#9a7a4c" : "#c9a56a"
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 700; i++) {
    g.fillStyle = i % 2 ? "rgba(120,86,42,0.28)" : "rgba(232,206,150,0.28)"
    g.fillRect((i * 37) % 256, (i * 19) % 256, 3 + (i % 4), 2 + (i % 3))
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(3, 3)
  return tex
}

function thatchTexture(grog: boolean, hall: boolean) {
  const c = document.createElement("canvas")
  c.width = 256
  c.height = 256
  const g = c.getContext("2d")!
  g.fillStyle = grog ? "#6a4524" : hall ? "#b8883e" : "#c49648"
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 1400; i++) {
    const x = (i * 47 + (i % 9) * 13) % 256
    const y = (i * 29 + (i % 5) * 7) % 256
    const len = 10 + (i % 11)
    g.strokeStyle = i % 4 === 0 ? "rgba(92,58,22,0.55)" : i % 3 === 0 ? "rgba(232,196,110,0.55)" : "rgba(168,112,42,0.45)"
    g.lineWidth = 1 + (i % 3) * 0.4
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + 2, y + len * 0.5, x + ((i % 5) - 2), y + len)
    g.stroke()
  }
  for (let y = 18; y < 256; y += 28 + (y % 7)) {
    g.strokeStyle = "rgba(110,68,24,0.28)"
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(0, y)
    for (let x = 0; x <= 256; x += 18) g.lineTo(x, y + ((x + y) % 5) - 2)
    g.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1.4, 1.6)
  return tex
}

function stoneTexture(grog: boolean) {
  const c = document.createElement("canvas")
  c.width = 128
  c.height = 128
  const g = c.getContext("2d")!
  g.fillStyle = grog ? "#6a6458" : "#b7b1a6"
  g.fillRect(0, 0, 128, 128)
  for (let y = 0; y < 128; y += 16) {
    for (let x = 0; x < 128; x += 22) {
      const ox = (y / 16) % 2 === 0 ? 0 : 11
      g.fillStyle = (x + y) % 3 === 0 ? "#9a9488" : "#c4beb2"
      g.fillRect(x + ox + 1, y + 1, 20, 14)
      g.strokeStyle = "rgba(70,64,56,0.45)"
      g.strokeRect(x + ox + 1, y + 1, 20, 14)
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

function path(root: THREE.Group, x1: number, z1: number, x2: number, z2: number, width: number) {
  const dx = x2 - x1
  const dz = z2 - z1
  const len = Math.hypot(dx, dz)
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(len, 0.04, width),
    new THREE.MeshStandardMaterial({ map: dirtTexture(false), color: "#f0d7a8", roughness: 0.92 }),
  )
  mesh.position.set((x1 + x2) / 2, 0.04, (z1 + z2) / 2)
  mesh.rotation.y = -Math.atan2(dz, dx)
  mesh.receiveShadow = true
  root.add(mesh)
}

function field(root: THREE.Group, x: number, z: number, grog: boolean) {
  const plot = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.06, 1.8),
    new THREE.MeshStandardMaterial({ color: grog ? "#b7a24a" : "#e0c24e", roughness: 0.85 }),
  )
  plot.position.set(x, 0.04, z)
  plot.receiveShadow = true
  root.add(plot)
  for (let i = 0; i < 5; i++) {
    const row = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 0.08), new THREE.MeshStandardMaterial({ color: "#c9a63a" }))
    row.position.set(x, 0.1, z - 0.6 + i * 0.28)
    root.add(row)
  }
}

function quarry(root: THREE.Group, x: number, z: number) {
  const pit = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.2, 12), new THREE.MeshStandardMaterial({ color: "#8d877c" }))
  pit.position.set(x, 0.05, z)
  root.add(pit)
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35, 0), new THREE.MeshStandardMaterial({ color: "#9a9488" }))
  rock.position.set(x + 0.4, 0.28, z - 0.2)
  rock.castShadow = true
  root.add(rock)
}

function gableRoof(w: number, d: number, rise: number) {
  const hw = w / 2
  const hd = d / 2
  const geo = new THREE.BufferGeometry()
  const verts = new Float32Array([
    -hw, 0, -hd, hw, 0, -hd, hw, rise, 0,
    -hw, 0, -hd, hw, rise, 0, -hw, rise, 0,
    -hw, 0, hd, -hw, rise, 0, hw, rise, 0,
    -hw, 0, hd, hw, rise, 0, hw, 0, hd,
    -hw, 0, -hd, -hw, rise, 0, -hw, 0, hd,
    hw, 0, -hd, hw, 0, hd, hw, rise, 0,
  ])
  geo.setAttribute("position", new THREE.BufferAttribute(verts, 3))
  const uvs = new Float32Array([
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 1, 0, 1,
    0, 0, 0, 1, 1, 1,
    0, 0, 1, 1, 1, 0,
    0, 0, 0, 1, 1, 0,
    0, 0, 1, 0, 0.5, 1,
  ])
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2))
  geo.computeVertexNormals()
  return geo
}

function tent(cloth: string) {
  const g = new THREE.Group()
  const canvas = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.15, 4), new THREE.MeshStandardMaterial({ color: cloth, roughness: 0.8 }))
  canvas.position.y = 0.58
  canvas.rotation.y = Math.PI / 4
  canvas.castShadow = true
  g.add(canvas)
  return g
}

function cliffRidge(root: THREE.Group, x: number, z: number, w: number, h: number) {
  const rockMap = rockTexture()
  const count = 7
  for (let i = 0; i < count; i++) {
    const geo = new THREE.SphereGeometry(1, 12, 9)
    const pos = geo.attributes.position
    for (let v = 0; v < pos.count; v++) {
      const px = pos.getX(v)
      const py = pos.getY(v)
      const pz = pos.getZ(v)
      const n = 1 + Math.sin(px * 3.4 + i) * 0.16 + Math.cos(py * 4.1 + z) * 0.12 + Math.sin(pz * 5.2 + x) * 0.1
      pos.setXYZ(v, px * n, py * n, pz * n * 0.72)
    }
    geo.computeVertexNormals()
    const shade = i % 2 ? "#b7b1a6" : "#8e887c"
    const rock = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: rockMap, color: shade, roughness: 0.94 }))
    const t = (i / (count - 1) - 0.5) * w
    const tall = h * (0.55 + ((i * 3) % 4) * 0.12)
    rock.position.set(x + t, tall * 0.42, z + Math.sin(i * 1.7) * 0.45)
    rock.scale.set(w / count * 0.95, tall * 0.55, 1.15 + (i % 3) * 0.2)
    rock.rotation.set(0.15, i * 0.4, 0.08)
    rock.castShadow = true
    rock.receiveShadow = true
    root.add(rock)
    if (i % 2 === 0) {
      const moss = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), new THREE.MeshStandardMaterial({ color: "#5f8a3e", roughness: 0.95 }))
      moss.position.set(x + t, tall * 0.78, z + 0.1)
      moss.scale.set(1.3, 0.35, 0.8)
      root.add(moss)
    }
  }
}

function rockTexture() {
  const c = document.createElement("canvas")
  c.width = 256
  c.height = 256
  const g = c.getContext("2d")!
  g.fillStyle = "#8f8a80"
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 80; i++) {
    g.fillStyle = i % 2 ? "rgba(70,66,60,0.28)" : "rgba(190,184,172,0.3)"
    g.beginPath()
    g.ellipse((i * 47) % 256, (i * 29) % 256, 16 + (i % 12), 8 + (i % 7), i, 0, Math.PI * 2)
    g.fill()
  }
  for (let i = 0; i < 40; i++) {
    g.strokeStyle = "rgba(50,46,40,0.35)"
    g.beginPath()
    g.moveTo((i * 31) % 256, (i * 17) % 256)
    g.lineTo((i * 31 + 40) % 256, (i * 17 + 28) % 256)
    g.stroke()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(2, 2)
  return tex
}

function fence(root: THREE.Group, x: number, z: number, len: number, yaw: number) {
  const rail = new THREE.MeshStandardMaterial({ color: "#6a4424", roughness: 0.84 })
  for (let i = 0; i < 5; i++) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.55, 6), rail)
    const t = (i / 4 - 0.5) * len
    post.position.set(x + Math.cos(yaw) * t, 0.28, z + Math.sin(yaw) * t)
    root.add(post)
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.05), rail)
  bar.position.set(x, 0.4, z)
  bar.rotation.y = -yaw
  root.add(bar)
}

function animal(root: THREE.Group, x: number, z: number, i: number) {
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 8, 6),
    new THREE.MeshStandardMaterial({ color: i % 2 ? "#d8d0c4" : "#8a6a48", roughness: 0.9 }),
  )
  body.position.set(x, 0.14, z)
  body.scale.set(1.4, 0.85, 0.9)
  body.castShadow = true
  root.add(body)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 5), new THREE.MeshStandardMaterial({ color: i % 2 ? "#efe8dc" : "#6a4a30" }))
  head.position.set(x + 0.14, 0.18, z)
  root.add(head)
}

function tuft(root: THREE.Group, x: number, z: number, grog: boolean, i: number) {
  for (let k = 0; k < 3; k++) {
    const mesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.07, 0.28 + ((i + k) % 3) * 0.05, 5),
      new THREE.MeshStandardMaterial({ color: grog ? "#4e6a32" : k === 1 ? "#7dcc52" : "#4e9a38", roughness: 0.9 }),
    )
    mesh.position.set(x + (k - 1) * 0.06, 0.14, z + (k % 2) * 0.04)
    mesh.rotation.z = (k - 1) * 0.25
    root.add(mesh)
  }
}

function flower(root: THREE.Group, x: number, z: number, i: number) {
  const color = i % 3 === 0 ? "#f2d36a" : i % 3 === 1 ? "#f7f3ea" : "#e28ab0"
  for (let k = 0; k < 3; k++) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 4), new THREE.MeshStandardMaterial({ color: "#3d7a32" }))
    stem.position.set(x + (k - 1) * 0.08, 0.1, z + (k % 2) * 0.05)
    root.add(stem)
    const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshStandardMaterial({ color }))
    bloom.position.set(x + (k - 1) * 0.08, 0.22, z + (k % 2) * 0.05)
    root.add(bloom)
  }
}

function bush(root: THREE.Group, x: number, z: number, grog: boolean) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 8, 6),
    new THREE.MeshStandardMaterial({ color: grog ? "#3f5c30" : "#4ea03c", roughness: 0.9 }),
  )
  mesh.position.set(x, 0.28, z)
  mesh.scale.y = 0.7
  mesh.castShadow = true
  root.add(mesh)
}

function rock(root: THREE.Group, x: number, z: number, s: number) {
  const geo = new THREE.SphereGeometry(s, 8, 6)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const n = 1 + Math.sin(pos.getX(i) * 9 + x) * 0.12 + Math.cos(pos.getZ(i) * 8 + z) * 0.1
    pos.setXYZ(i, pos.getX(i) * n, pos.getY(i) * (0.7 + (i % 3) * 0.04), pos.getZ(i) * n)
  }
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: "#9a9488", roughness: 0.92 }))
  mesh.position.set(x, s * 0.38, z)
  mesh.rotation.y = x
  mesh.castShadow = true
  root.add(mesh)
}

const leafMaps = new Map<string, THREE.CanvasTexture>()

function leafTexture(colors: string[]) {
  const key = colors.join("|")
  const hit = leafMaps.get(key)
  if (hit) return hit
  const c = document.createElement("canvas")
  c.width = 128
  c.height = 128
  const g = c.getContext("2d")!
  g.fillStyle = colors[0]
  g.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 90; i++) {
    const px = 16 + ((i * 37) % 96)
    const py = 14 + ((i * 23) % 100)
    g.fillStyle = colors[(i + 1) % colors.length]
    g.beginPath()
    g.ellipse(px, py, 7 + (i % 5), 4 + (i % 3), i * 0.5, 0, Math.PI * 2)
    g.fill()
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  leafMaps.set(key, tex)
  return tex
}

function leafyClump(radius: number, map: THREE.Texture, shade: string) {
  const geo = new THREE.SphereGeometry(radius, 8, 6)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const n = 1 + Math.sin(pos.getX(i) * 8 + radius) * 0.14 + Math.cos(pos.getY(i) * 7) * 0.1
    pos.setXYZ(i, pos.getX(i) * n, pos.getY(i) * n * 0.82, pos.getZ(i) * n)
  }
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, color: "#ffffff", roughness: 0.82 }))
  mesh.castShadow = true
  const under = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.62, 7, 5),
    new THREE.MeshStandardMaterial({ color: shade, roughness: 0.9 }),
  )
  under.position.y = -radius * 0.18
  under.scale.set(1, 0.45, 1)
  mesh.add(under)
  return mesh
}

function tree(root: THREE.Group, x: number, z: number, scale: number, grog: boolean) {
  const g = new THREE.Group()
  const bark = new THREE.MeshStandardMaterial({ color: "#5a3a20", roughness: 0.86 })
  const pine = Math.abs(Math.round(x * 2 + z)) % 3 === 0
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.15, pine ? 1.7 : 1.35, 8), bark)
  trunk.position.y = pine ? 0.85 : 0.68
  trunk.rotation.z = ((Math.round(x) % 3) - 1) * 0.05
  trunk.castShadow = true
  g.add(trunk)
  const autumn = !grog && Math.abs(Math.round(x * 3 + z * 2)) % 4 === 0
  const colors = grog
    ? ["#3d6a32", "#4e7a38", "#5a8640", "#345828"]
    : autumn
      ? ["#d4782a", "#e09832", "#c45a22", "#f0b040", "#b86a28"]
      : ["#3d9a3c", "#4eae40", "#63b848", "#78c454", "#2f7a34", "#8ad45c"]
  const shade = grog ? "#2a4a24" : autumn ? "#a85a22" : "#2d6a30"
  const map = leafTexture(colors)
  if (pine) {
    for (let i = 0; i < 11; i++) {
      const a = i * 1.7 + x
      const reach = 0.18 + (i % 4) * 0.08
      const clump = leafyClump(0.28 + (i % 3) * 0.05, map, shade)
      clump.position.set(Math.cos(a) * reach, 0.95 + i * 0.12, Math.sin(a) * reach)
      clump.scale.set(1.15, 0.7, 1.05)
      g.add(clump)
    }
  } else {
    for (const [bx, by, bz, rz] of [[-0.28, 1.05, 0.06, 0.8], [0.3, 1.15, -0.1, -0.75], [0.04, 1.32, 0.22, 0.2]] as const) {
      const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.62, 5), bark)
      branch.position.set(bx, by, bz)
      branch.rotation.z = rz
      g.add(branch)
    }
    for (let i = 0; i < 16; i++) {
      const a = i * 2.2 + x
      const reach = 0.12 + (i % 5) * 0.09
      const clump = leafyClump(0.22 + (i % 4) * 0.04, map, shade)
      clump.position.set(Math.cos(a) * reach, 1.22 + (i % 6) * 0.1, Math.sin(a) * reach * 0.9)
      g.add(clump)
    }
  }
  g.position.set(x, 0, z)
  g.rotation.y = x * 0.7 + z
  g.scale.setScalar(scale)
  root.add(g)
}

function cart() {
  const g = new THREE.Group()
  const bed = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.5), new THREE.MeshStandardMaterial({ color: "#7a5230" }))
  bed.position.y = 0.32
  bed.castShadow = true
  g.add(bed)
  for (const z of [-0.28, 0.28]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 10), new THREE.MeshStandardMaterial({ color: "#3a2818" }))
    wheel.rotation.x = Math.PI / 2
    wheel.position.set(0.1, 0.16, z)
    g.add(wheel)
  }
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.05), new THREE.MeshStandardMaterial({ color: "#6a4424" }))
  shaft.position.set(0.7, 0.28, 0)
  g.add(shaft)
  return g
}

function rack(root: THREE.Group, x: number, z: number) {
  for (const dx of [-0.35, 0.35]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.9, 6), new THREE.MeshStandardMaterial({ color: "#5a3a22" }))
    post.position.set(x + dx, 0.45, z)
    root.add(post)
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.04), new THREE.MeshStandardMaterial({ color: "#6a4424" }))
  bar.position.set(x, 0.82, z)
  root.add(bar)
  for (let i = 0; i < 3; i++) {
    const hide = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.04), new THREE.MeshStandardMaterial({ color: i % 2 ? "#8a5a32" : "#c4a06a" }))
    hide.position.set(x - 0.22 + i * 0.22, 0.62, z)
    root.add(hide)
  }
}

function pen(root: THREE.Group, x: number, z: number, grog: boolean) {
  const rail = new THREE.MeshStandardMaterial({ color: "#6a4424" })
  for (const [dx, dz, w, d] of [[0, -0.45, 1.1, 0.05], [0, 0.45, 1.1, 0.05], [-0.55, 0, 0.05, 0.9], [0.55, 0, 0.05, 0.9]] as const) {
    const fence = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), rail)
    fence.position.set(x + dx, 0.28, z + dz)
    root.add(fence)
  }
  for (let i = 0; i < 3; i++) {
    const beast = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 7, 6),
      new THREE.MeshStandardMaterial({ color: grog ? "#6a5a40" : i === 1 ? "#d8d0c4" : "#8a6a48", roughness: 0.9 }),
    )
    beast.position.set(x - 0.22 + i * 0.22, 0.18, z + (i % 2) * 0.1)
    beast.scale.set(1.3, 0.8, 0.9)
    beast.castShadow = true
    root.add(beast)
  }
}

function hayBale(root: THREE.Group, x: number, z: number) {
  const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.42, 10), new THREE.MeshStandardMaterial({ color: "#d2b24a", roughness: 0.92 }))
  bale.rotation.z = Math.PI / 2
  bale.position.set(x, 0.22, z)
  bale.castShadow = true
  root.add(bale)
}

function crate(root: THREE.Group, x: number, z: number) {
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.32), new THREE.MeshStandardMaterial({ color: "#8a6238", roughness: 0.84 }))
  box.position.set(x, 0.14, z)
  box.castShadow = true
  root.add(box)
}

function banner(root: THREE.Group, x: number, z: number, cloth: string) {
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1.5, 6), new THREE.MeshStandardMaterial({ color: "#5a3a22" }))
  pole.position.set(x, 0.75, z)
  root.add(pole)
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.03), new THREE.MeshStandardMaterial({ color: cloth, side: THREE.DoubleSide }))
  flag.position.set(x + 0.22, 1.28, z)
  root.add(flag)
}

function woodpile(root: THREE.Group, x: number, z: number) {
  for (let i = 0; i < 5; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 6), new THREE.MeshStandardMaterial({ color: "#6a4424" }))
    log.rotation.z = Math.PI / 2
    log.position.set(x, 0.08 + (i % 3) * 0.12, z + Math.floor(i / 3) * 0.16)
    log.castShadow = true
    root.add(log)
  }
}

function barrel(root: THREE.Group, x: number, z: number) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.32, 8), new THREE.MeshStandardMaterial({ color: "#7a5230" }))
  mesh.position.set(x, 0.16, z)
  mesh.castShadow = true
  root.add(mesh)
}

function disposeGroup(group: THREE.Object3D) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (mesh.geometry) mesh.geometry.dispose()
    const mat = mesh.material
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose())
    else if (mat) mat.dispose()
  })
}
