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
    renderer.toneMappingExposure = 1.18

    const scene = new THREE.Scene()
    scene.background = new THREE.Color("#9fd0f2")
    scene.fog = new THREE.Fog("#c5e4f6", 22, 42)
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80)
    camera.position.set(7.4, 8.6, 9.2)
    camera.lookAt(0, 0.4, 0.2)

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
      camera.position.set(7.4 + sway, 8.6, 9.2 - sway * 0.3)
      camera.lookAt(0, 0.45, 0.15)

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
        const tall = 1.15
        sprite.scale.set(tall * aspect, tall, 1)
        const ang = t * 0.28 + i * 0.85
        const rad = 1.35 + (i % 4) * 0.32
        const bob = Math.abs(Math.sin(t * 6 + i)) * 0.04
        group.position.set(Math.cos(ang) * rad, bob, 0.55 + Math.sin(ang) * rad * 0.5)
      }

      root.traverse((obj) => {
        if (obj.userData.pulse) {
          const grow = 0.86 + Math.sin(t * 6) * 0.06
          obj.scale.setScalar(grow)
        }
        if (obj.userData.flame) {
          obj.scale.y = 0.85 + Math.sin(t * 10) * 0.18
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
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(48, 48, 1, 1),
    new THREE.MeshStandardMaterial({ color: grog ? "#6a8a3e" : "#6fbf4a", roughness: 0.96 }),
  )
  grass.rotation.x = -Math.PI / 2
  grass.receiveShadow = true
  root.add(grass)

  for (const [x, z, r, c] of [[-4, 3, 3.2, "#7dcc52"], [5, -2, 2.6, "#63b244"], [-2, -5, 2.2, "#86d45a"], [3, 5, 2.4, "#5eae40"]] as const) {
    const patch = new THREE.Mesh(new THREE.CircleGeometry(r, 18), new THREE.MeshStandardMaterial({ color: grog ? "#5d7a38" : c, roughness: 0.95 }))
    patch.rotation.x = -Math.PI / 2
    patch.position.set(x, 0.015, z)
    root.add(patch)
  }

  const dirt = new THREE.Mesh(
    new THREE.CircleGeometry(5.6, 36),
    new THREE.MeshStandardMaterial({ color: grog ? "#9a7a4c" : "#d2b072", roughness: 0.92 }),
  )
  dirt.rotation.x = -Math.PI / 2
  dirt.position.y = 0.03
  dirt.receiveShadow = true
  root.add(dirt)

  path(root, 0, 0.2, 0.3, 7.4, 0.62)
  path(root, -5.4, 0.6, 5.6, -0.4, 0.5)
  path(root, 0.2, 0.1, 2.4, -4.6, 0.42)
  path(root, -1.2, 1.4, -4.8, 3.6, 0.38)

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
  for (let i = 0; i < 46; i++) {
    const a = i * 2.15
    const ring = 6.4 + (i % 5) * 0.85
    treeSpots.push([Math.cos(a) * ring + ((i * 3) % 5) * 0.15, Math.sin(a) * ring * 0.92, 0.75 + (i % 4) * 0.16])
  }
  treeSpots.push([-3.2, -6.8, 1.2], [4.6, 6.4, 1.05], [-6.8, 5.2, 0.9], [7.2, -5.6, 1.15])
  for (const [x, z, s] of treeSpots) tree(root, x, z, s, grog)
  for (const [x, z] of [[-4.6, 2.2], [4.8, 1.4], [-2.2, 4.6], [3.4, -4.8], [5.6, -2.2], [-5.4, -1.6]] as const) bush(root, x, z, grog)
  for (const [x, z, s] of [[-5.8, -4.2, 0.45], [6.2, 3.6, 0.38], [-7.4, 1.2, 0.5], [2.2, 6.6, 0.32]] as const) rock(root, x, z, s)

  const wallR = 5.3 + Math.min(3, look.levels.walls) * 0.25
  if (look.levels.walls > 0) wallRing(root, wallR, look.levels.walls, grog, look.pulse === "walls")
  else timberWall(root, grog, look.pulse === "walls")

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

  for (const [x, z] of [[-1.8, -0.2], [1.9, -0.6], [-2.4, 2.6], [4.4, 2.2]] as const) barrel(root, x, z)
}

function place(root: THREE.Group, obj: THREE.Object3D, x: number, z: number, pulse: boolean) {
  obj.position.set(x, 0, z)
  if (pulse) obj.userData.pulse = true
  root.add(obj)
}

function longhouse(w: number, d: number, h: number, grog: boolean, hall: boolean) {
  const g = new THREE.Group()
  const wall = new THREE.MeshStandardMaterial({ color: grog ? "#6a4a32" : hall ? "#efe2c4" : "#e7d3ae", roughness: 0.78 })
  const timber = new THREE.MeshStandardMaterial({ color: grog ? "#3a2818" : "#6a4424", roughness: 0.7 })
  const foundation = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.16, d + 0.08), new THREE.MeshStandardMaterial({ color: "#8d877c", roughness: 0.9 }))
  foundation.position.y = 0.08
  foundation.receiveShadow = true
  g.add(foundation)
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wall)
  body.position.y = h / 2 + 0.08
  body.castShadow = true
  body.receiveShadow = true
  g.add(body)
  for (const x of [-w / 2 + 0.06, 0, w / 2 - 0.06]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, h + 0.08, 0.08), timber)
    post.position.set(x, h / 2 + 0.08, d / 2 + 0.01)
    g.add(post)
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.06), timber)
  rail.position.set(0, h * 0.72, d / 2 + 0.02)
  g.add(rail)
  const beam = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.08), timber)
  beam.position.set(0, h * 0.55, d / 2 + 0.02)
  g.add(beam)
  const roofMat = new THREE.MeshStandardMaterial({ color: grog ? "#6a4630" : hall ? "#c9843a" : "#d49245", roughness: 0.82, side: THREE.DoubleSide })
  const roof = new THREE.Mesh(gableRoof(w + 0.35, d + 0.28, 0.72), roofMat)
  roof.position.y = h + 0.08
  roof.castShadow = true
  g.add(roof)
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.62, 0.06), new THREE.MeshStandardMaterial({ color: "#3a2416" }))
  door.position.set(0, 0.32, d / 2 + 0.02)
  g.add(door)
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.05), new THREE.MeshStandardMaterial({ color: "#f0d48a", emissive: "#c9a24a", emissiveIntensity: 0.25 }))
  win.position.set(w * 0.28, h * 0.62, d / 2 + 0.02)
  g.add(win)
  if (hall) {
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.7, 0.28), new THREE.MeshStandardMaterial({ color: "#8a8478" }))
    chimney.position.set(-w * 0.28, h + 0.55, -d * 0.15)
    chimney.castShadow = true
    g.add(chimney)
  }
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
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.38, 16), new THREE.MeshStandardMaterial({ color: grog ? "#6a6458" : "#cfc6b4" }))
  ring.position.y = 0.19
  ring.castShadow = true
  g.add(ring)
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.28, 16), new THREE.MeshStandardMaterial({ color: "#3d7ea0" }))
  water.rotation.x = -Math.PI / 2
  water.position.y = 0.36
  g.add(water)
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

function wallRing(root: THREE.Group, radius: number, level: number, grog: boolean, pulse: boolean) {
  const stone = new THREE.MeshStandardMaterial({ color: grog ? "#6a6458" : "#c2bbb0", roughness: 0.86 })
  const h = 0.85 + level * 0.18
  const n = 22
  for (let i = 0; i < n; i++) {
    if (i === 0) continue
    const a = (i / n) * Math.PI * 2
    const seg = new THREE.Mesh(new THREE.BoxGeometry(1.55, h, 0.32), stone)
    seg.position.set(Math.cos(a) * radius, h / 2, Math.sin(a) * radius)
    seg.rotation.y = -a
    seg.castShadow = true
    seg.receiveShadow = true
    if (pulse) seg.userData.pulse = true
    root.add(seg)
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.34), stone)
    merlon.position.set(Math.cos(a) * radius, h + 0.1, Math.sin(a) * radius)
    root.add(merlon)
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const tower = new THREE.Group()
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.55, h + 0.7, 12), stone)
    shaft.position.y = (h + 0.7) / 2
    shaft.castShadow = true
    tower.add(shaft)
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.7, 8), new THREE.MeshStandardMaterial({ color: grog ? "#4a3020" : "#8a4030" }))
    roof.position.y = h + 1.05
    tower.add(roof)
    tower.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius)
    root.add(tower)
  }
  const gate = new THREE.Mesh(new THREE.BoxGeometry(1.3, h + 0.3, 0.4), new THREE.MeshStandardMaterial({ color: "#5a3a22" }))
  gate.position.set(radius, (h + 0.3) / 2, 0)
  root.add(gate)
}

function timberWall(root: THREE.Group, grog: boolean, pulse: boolean) {
  const wood = new THREE.MeshStandardMaterial({ color: grog ? "#4a3420" : "#7a5430", roughness: 0.8 })
  const n = 36
  for (let i = 0; i < n; i++) {
    if (i === 0 || i === 1) continue
    const a = (i / n) * Math.PI * 2
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.15, 6), wood)
    stake.position.set(Math.cos(a) * 5.15, 0.58, Math.sin(a) * 5.15)
    stake.castShadow = true
    if (pulse) stake.userData.pulse = true
    root.add(stake)
  }
  const rail = new THREE.Mesh(new THREE.TorusGeometry(5.15, 0.05, 6, 36), wood)
  rail.rotation.x = Math.PI / 2
  rail.position.y = 0.85
  root.add(rail)
}

function path(root: THREE.Group, x1: number, z1: number, x2: number, z2: number, width: number) {
  const dx = x2 - x1
  const dz = z2 - z1
  const len = Math.hypot(dx, dz)
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(len, 0.04, width),
    new THREE.MeshStandardMaterial({ color: "#d2b07a", roughness: 0.9 }),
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
  const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), new THREE.MeshStandardMaterial({ color: "#9a9488", roughness: 0.92 }))
  mesh.position.set(x, s * 0.4, z)
  mesh.rotation.set(0.3, x, 0.2)
  mesh.castShadow = true
  root.add(mesh)
}

function tree(root: THREE.Group, x: number, z: number, scale: number, grog: boolean) {
  const g = new THREE.Group()
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 1.05, 7), new THREE.MeshStandardMaterial({ color: "#6a4424" }))
  trunk.position.y = 0.52
  trunk.castShadow = true
  g.add(trunk)
  const greens = grog ? ["#3d5a32", "#4a6840", "#34502c"] : ["#3f9a38", "#57b344", "#2f7d32", "#6cbc4a"]
  const foliage = greens[Math.abs(Math.round(x * 3 + z)) % greens.length]
  for (const [cx, cy, cz, r] of [[0, 1.05, 0, 0.55], [-0.32, 1.22, 0.12, 0.38], [0.3, 1.18, -0.1, 0.36], [0.05, 1.48, 0.05, 0.32], [-0.12, 0.92, -0.22, 0.3]] as const) {
    const crown = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r, 1),
      new THREE.MeshStandardMaterial({ color: foliage, roughness: 0.88 }),
    )
    crown.position.set(cx, cy, cz)
    crown.castShadow = true
    g.add(crown)
  }
  g.position.set(x, 0, z)
  g.scale.setScalar(scale)
  root.add(g)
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
