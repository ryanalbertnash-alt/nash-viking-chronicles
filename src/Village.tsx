import { useEffect, useRef } from "react"
import { asset } from "@/art"
import { Button } from "@/components/ui/button"
import type { PrivateYou } from "@/shared/types.ts"

type Levels = { hall: number; forge: number; walls: number; dock: number; yard: number; shrine: number }

const VIKING_WALK = ["ryan", "lana", "kali", "billy", "emma", "ralph", "james", "anna"]
const GROG_WALK = ["gorgrath", "mogdura", "brakka", "zug", "sharga", "krull", "grimtusk", "urzog"]

export function VillageView({
  you, onClose, onBuild, pulse,
}: {
  you: PrivateYou
  onClose: () => void
  onBuild: (part: keyof Levels) => void
  pulse: keyof Levels | null
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const youRef = useRef(you)
  youRef.current = you
  const pulseRef = useRef(pulse)
  pulseRef.current = pulse

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    let frame = 0
    let alive = true
    const ids = you.faction === "grog" ? GROG_WALK : VIKING_WALK
    const faces = ids.map((id) => {
      const img = new Image()
      img.src = asset(`standees/${id}.png`)
      return img
    })
    const draw = () => {
      if (!alive) return
      frame += 1
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const w = Math.max(320, rect.width)
      const h = Math.max(420, rect.height)
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr)
        canvas.height = Math.floor(h * dpr)
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      paint(ctx, w, h, frame, youRef.current, pulseRef.current, faces)
      requestAnimationFrame(draw)
    }
    const id = requestAnimationFrame(draw)
    return () => { alive = false; cancelAnimationFrame(id) }
  }, [you.champions, you.faction])

  const grog = you.faction === "grog"
  return (
    <section className="village" aria-label={grog ? "Grog camp" : "Norse village"}>
      <header>
        <div>
          <p className="eyebrow">{grog ? "The camp" : "The longhouse"}</p>
          <h2>{you.villageName}</h2>
          <p className="fine">{you.homePlaceName ?? "Your town"} · hearth gold {you.idleGold}</p>
        </div>
        <Button variant="outline" size="sm" onClick={onClose}>Back to the map</Button>
      </header>
      <canvas ref={ref} />
      <div className="village-actions">
        <Button size="sm" onClick={() => onBuild("hall")}>Hall</Button>
        <Button size="sm" variant="outline" onClick={() => onBuild("walls")}>Walls</Button>
        <Button size="sm" variant="outline" onClick={() => onBuild("forge")}>Forge</Button>
        <Button size="sm" variant="outline" onClick={() => onBuild("yard")}>Yard</Button>
        <Button size="sm" variant="outline" onClick={() => onBuild("shrine")}>Shrine</Button>
        <Button size="sm" variant="outline" onClick={() => onBuild("dock")}>Dock</Button>
      </div>
    </section>
  )
}

function paint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  frame: number,
  you: PrivateYou,
  pulse: keyof Levels | null,
  faces: HTMLImageElement[],
) {
  const grog = you.faction === "grog"
  const t = frame / 60
  ctx.clearRect(0, 0, w, h)
  const sky = ctx.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, grog ? "#3a3428" : "#7eaa62")
  sky.addColorStop(1, grog ? "#2a261c" : "#5d8f42")
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)

  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = grog ? (i % 2 ? "#3e4630" : "#4a4030") : (i % 3 ? "#679a48" : "#78ad52")
    ctx.fillRect((i * 73) % w, (i * 41) % h, 3, 2)
  }
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = grog ? (i % 2 ? "#465038" : "#3a3428") : (i % 2 ? "#6aa34c" : "#5b9340")
    ctx.beginPath()
    ctx.ellipse((i * 97) % w, (i * 53) % h, 22, 12, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  field(ctx, w * 0.78, h * 0.12, w * 0.2, h * 0.22, grog)
  field(ctx, w * 0.8, h * 0.38, w * 0.18, h * 0.2, grog)
  rock(ctx, w * 0.08, h * 0.18, 28)
  rock(ctx, w * 0.12, h * 0.28, 18)
  cave(ctx, w * 0.06, h * 0.12)

  const cx = w * 0.46
  const cy = h * 0.52
  const rx = Math.min(w, h) * 0.36
  const ry = Math.min(w, h) * 0.3

  ctx.fillStyle = grog ? "#4a4030" : "#c4a06a"
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx * 0.92, ry * 0.92, 0, 0, Math.PI * 2)
  ctx.fill()

  path(ctx, cx, cy + ry * 0.7, cx, cy - ry * 0.15, 18)
  path(ctx, cx - rx * 0.7, cy + 8, cx + rx * 0.55, cy - 10, 14)
  path(ctx, cx, cy, cx + rx * 0.15, cy + ry * 0.55, 12)

  const wallLevel = Math.max(1, you.walls)
  wallRing(ctx, cx, cy, rx, ry, wallLevel, grog, pulse === "walls", t)

  house(ctx, cx - 18, cy - 28, 78 + you.hall * 8, 52 + you.hall * 4, grog ? "#5a4030" : "#d8c4a0", grog ? "#3a2a18" : "#b44532", true, pulse === "hall", t)
  house(ctx, cx - rx * 0.48, cy - 8, 52, 38, grog ? "#4a3828" : "#cfc0a4", grog ? "#2a2018" : "#8a4030", false, false, t)
  house(ctx, cx + rx * 0.22, cy - ry * 0.28, 58, 40, grog ? "#4a3828" : "#e0d0b4", grog ? "#2a2018" : "#a04834", false, false, t)
  house(ctx, cx - rx * 0.22, cy + ry * 0.22, 50, 36, grog ? "#3a2c20" : "#d2c2a6", grog ? "#241810" : "#7a3828", false, false, t)
  house(ctx, cx + rx * 0.28, cy + ry * 0.18, 46, 34, grog ? "#3a2c20" : "#c8b898", grog ? "#241810" : "#934030", false, false, t)
  house(ctx, cx - rx * 0.08, cy - ry * 0.42, 44, 32, grog ? "#4a3828" : "#e6d4b6", grog ? "#2a2018" : "#9a4030", false, false, t)
  house(ctx, cx + rx * 0.02, cy + ry * 0.38, 42, 30, grog ? "#3a2c20" : "#d8c8aa", grog ? "#241810" : "#8a3828", false, false, t)
  stall(ctx, cx - 36, cy + 28, grog)
  stall(ctx, cx + 28, cy + 34, grog)

  church(ctx, cx + rx * 0.38, cy - ry * 0.42, grog, true, t)
  if (you.forge > 0) forge(ctx, cx - rx * 0.42, cy + ry * 0.08, pulse === "forge", t)
  if (you.yard > 0) yard(ctx, cx + 8, cy + 18, you.yard, grog, pulse === "yard", t)
  plaza(ctx, cx, cy + 6, grog)
  if (you.dock > 0) dock(ctx, cx - rx * 0.15, cy + ry * 0.78, you.dock, grog, pulse === "dock", t)

  pine(ctx, cx - rx * 0.7, cy - ry * 0.55, t)
  pine(ctx, cx + rx * 0.62, cy + ry * 0.42, t + 1)
  pine(ctx, cx - rx * 0.15, cy - ry * 0.72, t + 2)
  oak(ctx, w * 0.18, h * 0.72, t)
  oak(ctx, w * 0.7, h * 0.78, t + 1)
  oak(ctx, w * 0.86, h * 0.68, t + 2)

  const walkers = Math.min(10, 4 + Math.floor(you.companies.reduce((s, c) => s + c.strength, 0) / 24))
  for (let i = 0; i < walkers; i++) {
    const ang = t * 0.45 + i * 0.7
    const radx = rx * (0.18 + (i % 4) * 0.12)
    const rady = ry * (0.16 + (i % 3) * 0.1)
    villager(ctx, cx + Math.cos(ang) * radx, cy + Math.sin(ang) * rady * 0.85, faces[i % faces.length], i)
  }

  ctx.fillStyle = "rgba(20,16,12,0.18)"
  ctx.fillRect(0, h * 0.92, w, h * 0.08)
}

function field(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, grog: boolean) {
  ctx.fillStyle = grog ? "#6a6230" : "#d2b24a"
  ctx.fillRect(x, y, w, h)
  ctx.strokeStyle = grog ? "#8a7a38" : "#e6cc6a"
  ctx.lineWidth = 1
  for (let i = 0; i < 8; i++) {
    ctx.beginPath()
    ctx.moveTo(x, y + (h / 8) * i)
    ctx.lineTo(x + w, y + (h / 8) * i + 4)
    ctx.stroke()
  }
}

function rock(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.fillStyle = "#8a8478"
  ctx.beginPath()
  ctx.ellipse(x, y, r, r * 0.7, 0.3, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = "#b0aaa0"
  ctx.beginPath()
  ctx.ellipse(x - r * 0.2, y - r * 0.15, r * 0.4, r * 0.25, 0, 0, Math.PI * 2)
  ctx.fill()
}

function cave(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = "#6a6458"
  ctx.beginPath()
  ctx.ellipse(x + 30, y + 24, 46, 32, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = "#1a1410"
  ctx.beginPath()
  ctx.ellipse(x + 30, y + 28, 18, 16, 0, 0, Math.PI * 2)
  ctx.fill()
}

function path(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, width: number) {
  ctx.strokeStyle = "#b08958"
  ctx.lineWidth = width
  ctx.lineCap = "round"
  ctx.beginPath()
  ctx.moveTo(x1, y1)
  ctx.lineTo(x2, y2)
  ctx.stroke()
}

function wallRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  level: number,
  grog: boolean,
  build: boolean,
  t: number,
) {
  ctx.strokeStyle = grog ? "#6a6458" : "#cfc6b6"
  ctx.lineWidth = 16 + level * 2
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = grog ? "#4e493f" : "#efe6d6"
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
  ctx.stroke()
  const towers = 8
  for (let i = 0; i < towers; i++) {
    const a = (i / towers) * Math.PI * 2 - Math.PI / 2
    tower(ctx, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, grog, level)
  }
  ctx.fillStyle = "#3a2a1c"
  ctx.fillRect(cx - 16, cy + ry - 10, 32, 22)
  ctx.fillStyle = "#6a4a28"
  ctx.fillRect(cx - 12, cy + ry - 6, 24, 18)
  if (build) scaffold(ctx, cx, cy + ry - 24, t)
}

function tower(ctx: CanvasRenderingContext2D, x: number, y: number, grog: boolean, level: number) {
  ctx.fillStyle = grog ? "#4e493f" : "#ddd4c4"
  ctx.beginPath()
  ctx.ellipse(x, y, 14, 10, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = grog ? "#3a342c" : "#c4b8a4"
  ctx.fillRect(x - 12, y - 18 - level * 2, 24, 22 + level * 2)
  ctx.fillStyle = grog ? "#2a241c" : "#8a4030"
  ctx.beginPath()
  ctx.moveTo(x - 14, y - 18 - level * 2)
  ctx.lineTo(x, y - 30 - level * 2)
  ctx.lineTo(x + 14, y - 18 - level * 2)
  ctx.fill()
}

function house(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bw: number,
  bd: number,
  wall: string,
  roof: string,
  hall: boolean,
  build: boolean,
  t: number,
) {
  ctx.fillStyle = "rgba(0,0,0,0.22)"
  ctx.fillRect(x + 4, y + 6, bw, bd)
  ctx.fillStyle = wall
  ctx.fillRect(x, y, bw, bd)
  ctx.strokeStyle = "#5a4030"
  ctx.lineWidth = 2
  ctx.strokeRect(x, y, bw, bd)
  ctx.beginPath()
  ctx.moveTo(x + bw * 0.5, y)
  ctx.lineTo(x + bw * 0.5, y + bd)
  ctx.moveTo(x, y + bd * 0.5)
  ctx.lineTo(x + bw, y + bd * 0.5)
  ctx.stroke()
  ctx.fillStyle = roof
  ctx.beginPath()
  ctx.moveTo(x - 4, y + 4)
  ctx.lineTo(x + bw * 0.5, y - (hall ? 22 : 16))
  ctx.lineTo(x + bw + 4, y + 4)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = "#1c140e"
  ctx.fillRect(x + bw * 0.42, y + bd - 16, 12, 16)
  ctx.fillStyle = "#d8c48a"
  ctx.fillRect(x + 8, y + 10, 8, 8)
  ctx.fillRect(x + bw - 16, y + 10, 8, 8)
  if (build) scaffold(ctx, x + bw * 0.5, y - 8, t)
}

function church(ctx: CanvasRenderingContext2D, x: number, y: number, grog: boolean, show: boolean, t: number) {
  if (!show) return
  ctx.fillStyle = grog ? "#5a564c" : "#e8e0d0"
  ctx.fillRect(x, y, 36, 48)
  ctx.fillStyle = grog ? "#3a342c" : "#8a4030"
  ctx.beginPath()
  ctx.moveTo(x - 4, y + 4)
  ctx.lineTo(x + 18, y - 16)
  ctx.lineTo(x + 40, y + 4)
  ctx.fill()
  ctx.fillStyle = grog ? "#4a443c" : "#d8d0c0"
  ctx.fillRect(x + 12, y - 36, 12, 28)
  ctx.fillStyle = grog ? "#8a3030" : "#6a3a22"
  ctx.beginPath()
  ctx.moveTo(x + 10, y - 36)
  ctx.lineTo(x + 18, y - 50)
  ctx.lineTo(x + 26, y - 36)
  ctx.fill()
  ctx.fillStyle = grog ? "#e2c07a" : "#c9a15a"
  ctx.font = "12px Palatino, serif"
  ctx.fillText(grog ? "x" : "✝", x + 14, y + 28 + Math.sin(t * 2))
}

function forge(ctx: CanvasRenderingContext2D, x: number, y: number, build: boolean, t: number) {
  ctx.fillStyle = "#4a4038"
  ctx.fillRect(x, y, 44, 32)
  ctx.fillStyle = "#2a2a2a"
  ctx.fillRect(x + 6, y - 14, 10, 16)
  ctx.fillStyle = `rgba(255,120,40,${0.55 + Math.sin(t * 8) * 0.25})`
  ctx.beginPath()
  ctx.arc(x + 28, y + 16, 7, 0, Math.PI * 2)
  ctx.fill()
  if (build) scaffold(ctx, x + 22, y - 8, t)
}

function yard(ctx: CanvasRenderingContext2D, x: number, y: number, level: number, grog: boolean, build: boolean, t: number) {
  for (let i = 0; i < 2 + level; i++) {
    ctx.strokeStyle = grog ? "#c4a06a" : "#f2efe6"
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(x + i * 16, y + Math.sin(t * 3 + i) * 2, 8, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = "#c4553a"
    ctx.beginPath()
    ctx.arc(x + i * 16, y, 4, 0, Math.PI * 2)
    ctx.fill()
  }
  if (build) scaffold(ctx, x, y, t)
}

function stall(ctx: CanvasRenderingContext2D, x: number, y: number, grog: boolean) {
  ctx.fillStyle = grog ? "#3a2a1c" : "#6a4428"
  ctx.fillRect(x, y, 22, 12)
  ctx.fillStyle = grog ? "#6a3030" : "#c45a32"
  ctx.beginPath()
  ctx.moveTo(x - 2, y)
  ctx.lineTo(x + 11, y - 10)
  ctx.lineTo(x + 24, y)
  ctx.fill()
  ctx.fillStyle = grog ? "#c4a06a" : "#e2c07a"
  ctx.fillRect(x + 4, y + 4, 6, 5)
}

function plaza(ctx: CanvasRenderingContext2D, x: number, y: number, grog: boolean) {
  ctx.fillStyle = grog ? "#3a342c" : "#c8b49a"
  ctx.beginPath()
  ctx.ellipse(x, y, 28, 16, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = grog ? "#6a6860" : "#d8d0c4"
  ctx.beginPath()
  ctx.arc(x, y - 2, 8, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = grog ? "#6a3030" : "#4a88a8"
  ctx.beginPath()
  ctx.arc(x, y - 2, 5, 0, Math.PI * 2)
  ctx.fill()
}

function dock(ctx: CanvasRenderingContext2D, x: number, y: number, level: number, grog: boolean, build: boolean, t: number) {
  ctx.fillStyle = grog ? "#24343c" : "#3d7ea6"
  ctx.beginPath()
  ctx.ellipse(x, y + 10, 40 + level * 4, 14, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = grog ? "#5a4632" : "#8b6240"
  ctx.fillRect(x - 18, y, 44 + level * 6, 8)
  ctx.fillStyle = grog ? "#3a2a22" : "#6d4c32"
  ctx.beginPath()
  ctx.moveTo(x + 8, y - 10 + Math.sin(t) * 2)
  ctx.lineTo(x + 36, y)
  ctx.lineTo(x + 8, y + 6)
  ctx.fill()
  if (build) scaffold(ctx, x, y - 16, t)
}

function pine(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  ctx.fillStyle = "#5a3a22"
  ctx.fillRect(x - 3, y, 6, 14)
  ctx.fillStyle = "#2a4a28"
  ctx.beginPath()
  ctx.moveTo(x, y - 28 + Math.sin(t) * 1.2)
  ctx.lineTo(x + 14, y + 4)
  ctx.lineTo(x - 14, y + 4)
  ctx.fill()
}

function oak(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  ctx.fillStyle = "#6a4428"
  ctx.fillRect(x - 3, y, 6, 16)
  ctx.fillStyle = "#2f6a38"
  ctx.beginPath()
  ctx.arc(x, y - 8 + Math.sin(t) * 1.2, 16, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = "#3e8a48"
  ctx.beginPath()
  ctx.arc(x - 6, y - 14, 10, 0, Math.PI * 2)
  ctx.fill()
}

function villager(ctx: CanvasRenderingContext2D, x: number, y: number, face: HTMLImageElement | undefined, n: number) {
  ctx.fillStyle = "rgba(0,0,0,0.35)"
  ctx.beginPath()
  ctx.ellipse(x, y + 16, 10, 4, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = n % 2 ? "#3a2a1c" : "#2a241c"
  ctx.beginPath()
  ctx.ellipse(x, y + 14, 9, 3.5, 0, 0, Math.PI * 2)
  ctx.fill()
  if (face && face.complete && face.naturalWidth) {
    const h = 52
    const w = h * (face.naturalWidth / face.naturalHeight)
    ctx.drawImage(face, x - w / 2, y - h + 16, w, h)
  }
}

function scaffold(ctx: CanvasRenderingContext2D, x: number, y: number, t: number) {
  ctx.strokeStyle = "#e2c07a"
  ctx.lineWidth = 2
  ctx.strokeRect(x - 24, y, 48, 28)
  ctx.beginPath()
  ctx.moveTo(x - 24, y)
  ctx.lineTo(x + 24, y + 28)
  ctx.moveTo(x + 24, y)
  ctx.lineTo(x - 24, y + 28)
  ctx.stroke()
  ctx.fillStyle = `rgba(226,192,122,${0.3 + Math.sin(t * 8) * 0.2})`
  ctx.fillRect(x - 30, y + 30, 60, 4)
}
