import { useEffect, useRef, useState } from "react"
import * as maplibregl from "maplibre-gl"
import "maplibre-gl/dist/maplibre-gl.css"
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url"

const gl = maplibregl as unknown as { setWorkerUrl?: (url: string) => void; workerUrl?: string }
if (typeof gl.setWorkerUrl === "function") gl.setWorkerUrl(workerUrl)
else gl.workerUrl = workerUrl
import { asset } from "@/art"
import { apiUrl } from "@/native.ts"
import { TRADING_POSTS } from "@/shared/posts.ts"
import { REPORT_INFO } from "@/shared/reports.ts"
import type { PrivateYou, PublicTown, PublicWorld } from "@/shared/types.ts"

const STYLE = "https://tiles.openfreemap.org/styles/liberty"

export function WarMap({
  you,
  world,
  places = [],
  pos,
  follow,
  moving,
  speed = 0,
  route,
  river,
  locked,
  onTown,
  onHall,
  onReport,
  onPost,
  onFree,
  onPlaces,
}: {
  you: PrivateYou
  world: PublicWorld
  places?: PublicTown[]
  pos: { lat: number; lng: number; heading: number }
  follow: boolean
  moving: boolean
  speed?: number
  route: [number, number][]
  river: [number, number][]
  locked: boolean
  onTown: (id: string) => void
  onHall: (id: string) => void
  onReport: (id: string) => void
  onPost: (id: string) => void
  onFree: () => void
  onPlaces?: (towns: PublicTown[]) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const marks = useRef(new Map<string, maplibregl.Marker>())
  const [booted, setBooted] = useState(false)
  const cb = useRef({ onTown, onHall, onReport, onPost, onFree, onPlaces, locked })
  cb.current = { onTown, onHall, onReport, onPost, onFree, onPlaces, locked }
  const posRef = useRef(pos)
  posRef.current = pos

  useEffect(() => {
    if (!host.current) return
    const loadPlaces = (m: maplibregl.Map) => {
      if (!m.getBounds()) return
      const b = m.getBounds()
      const q = `south=${b.getSouth()}&west=${b.getWest()}&north=${b.getNorth()}&east=${b.getEast()}`
      void fetch(apiUrl(`/api/places?${q}`)).then((r) => (r.ok ? r.json() : [])).then((rows: PublicTown[]) => {
        cb.current.onPlaces?.(Array.isArray(rows) ? rows : [])
      }).catch(() => {})
    }
    const map = new maplibregl.Map({
      container: host.current,
      style: STYLE,
      center: [posRef.current.lng, posRef.current.lat],
      zoom: 13.2,
      pitch: 0,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: { compact: true },
    })
    map.touchZoomRotate.disableRotation()
    map.on("load", () => {
      map.addSource("river", { type: "geojson", data: line(river) })
      map.addSource("route", { type: "geojson", data: line(route) })
      map.addSource("marches", { type: "geojson", data: { type: "FeatureCollection", features: [] } })
      map.addLayer({ id: "river", type: "line", source: "river", paint: { "line-color": "#7fa8b8", "line-width": 3, "line-opacity": 0.55, "line-dasharray": [1.2, 1.2] } })
      map.addLayer({ id: "marches", type: "line", source: "marches", paint: { "line-color": "#c45a32", "line-width": 3, "line-opacity": 0.8, "line-dasharray": [0.6, 1.2] } })
      map.addLayer({ id: "route", type: "line", source: "route", paint: { "line-color": "#3d8bfd", "line-width": 6, "line-opacity": 0.9 } })
      setBooted(true)
      loadPlaces(map)
    })
    map.on("zoom", () => {
      host.current?.classList.toggle("map-far", map.getZoom() < 11)
      host.current?.classList.toggle("map-close", map.getZoom() > 16)
    })
    map.on("moveend", () => loadPlaces(map))
    map.on("dragstart", () => { if (!cb.current.locked) cb.current.onFree() })
    map.on("move", () => spin(map))
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
      marks.current.clear()
      setBooted(false)
    }
    // The map is created once. Route and river updates go through setData.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !booted) return
    const src = map.getSource("route") as maplibregl.GeoJSONSource | undefined
    src?.setData(line(route))
  }, [route, booted])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !booted) return
    if (locked) map.dragPan.disable()
    else map.dragPan.enable()
  }, [locked, booted])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !booted || !follow) return
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    map.easeTo({
      center: [pos.lng, pos.lat],
      bearing: pos.heading,
      zoom: moving ? 15.5 : 13.4,
      pitch: moving ? 50 : 0,
      duration: reduce ? 0 : 700,
      padding: { top: 72, bottom: moving || locked ? 150 : 280, left: 16, right: 16 },
    })
  }, [pos, follow, moving, locked, booted])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !booted) return
    const seen = new Set<string>()
    const put = (id: string, lng: number, lat: number, node: HTMLElement, anchor: maplibregl.PositionAnchor = "center") => {
      seen.add(id)
      const existing = marks.current.get(id)
      if (existing) {
        existing.setLngLat([lng, lat])
        const root = existing.getElement()
        if (root.dataset.sig !== node.dataset.sig) {
          root.replaceWith(node)
          existing.remove()
          const marker = new maplibregl.Marker({ element: node, anchor }).setLngLat([lng, lat]).addTo(map)
          if (id === "me" || id.startsWith("ride:") || id.startsWith("march:")) node.style.zIndex = "1"
          if (id.startsWith("town:") || id.startsWith("towns:")) node.style.zIndex = "3"
          marks.current.set(id, marker)
        }
        return
      }
      if (id === "me" || id.startsWith("ride:") || id.startsWith("march:")) node.style.zIndex = "1"
      if (id.startsWith("town:") || id.startsWith("towns:")) node.style.zIndex = "3"
      marks.current.set(id, new maplibregl.Marker({ element: node, anchor }).setLngLat([lng, lat]).addTo(map))
    }

    const zoom = map.getZoom()
    const glance = moving || locked
    const cell = glance ? 0.0045 : zoom > 16 ? 0.0018 : zoom > 14 ? 0.0032 : 0.006
    const shown = new Set(world.towns.map((t) => t.id))
    const towns = [...world.towns, ...places.filter((t) => !shown.has(t.id))]
    for (const [key, list] of groupBy(towns, (t) => bucket(t.lng, t.lat, cell))) {
      const town = list[0]
      if (list.length === 1) {
        const faction = town.ownerFaction ?? "neutral"
        const mine = town.ownerId === you.id
        const label = glance ? "" : `<div class="label">${escapeHtml(town.name)}</div>`
        const node = nodeOf(`<div class="pin ${faction} ${mine ? "mine" : ""}" data-sig="${faction}:${mine}:${glance ? "g" : town.name}"><div class="dot"></div>${label}</div>`)
        node.addEventListener("click", () => { if (!cb.current.locked) cb.current.onTown(town.id) })
        put(`town:${town.id}`, town.lng, town.lat, node, "bottom")
      } else {
        const node = nodeOf(`<div class="pin cluster" data-sig="towns:${list.length}:${key}:${glance ? "g" : ""}"><div class="dot"></div>${glance ? "" : `<div class="label">${list.length}</div>`}</div>`)
        node.addEventListener("click", () => { if (!cb.current.locked) cb.current.onTown(town.id) })
        put(`towns:${key}`, town.lng, town.lat, node, "bottom")
      }
    }
    for (const [key, list] of groupBy(world.reports, (r) => bucket(r.lng, r.lat, cell))) {
      const report = list[0]
      const info = REPORT_INFO[report.type]
      const count = !glance && list.length > 1 ? `<b class="count">${list.length}</b>` : ""
      const node = nodeOf(`<div class="pin report ${report.type}" title="${escapeHtml(info.label)}" data-sig="${report.type}:${list.length}:${glance ? "g" : ""}"><img class="mark" alt="${escapeHtml(info.label)}" src="${asset(info.icon)}" />${count}</div>`)
      node.addEventListener("click", () => { if (!cb.current.locked) cb.current.onReport(report.id) })
      put(`report:${key}`, report.lng, report.lat, node, "bottom")
    }
    const posts = glance ? [...groupBy(TRADING_POSTS, (post) => bucket(post.lng, post.lat, cell))].map(([, list]) => list[0]) : TRADING_POSTS
    for (const post of posts) {
      const label = glance ? "" : `<div class="label"><b>Gas</b><small>${escapeHtml(post.place)}</small></div>`
      const node = nodeOf(`<div class="pin post-mark" data-sig="${post.id}:${glance ? "g" : ""}">${label}<img class="mark" alt="Gas station" src="${asset("marks/tavern.svg")}" /></div>`)
      node.addEventListener("click", () => { if (!cb.current.locked) cb.current.onPost(post.id) })
      put(`post:${post.id}`, post.lng, post.lat, node, "bottom")
    }
    const others = world.players.filter((p) => p.faction)
    for (const [key, list] of groupBy(others, (p) => bucket(p.homeLng, p.homeLat, cell))) {
      const p = list[0]
      const friend = you.friendIds.includes(p.id)
      if (list.length === 1) {
        const sig = `${p.faction}:${p.villageName}:${p.hall}:${friend ? "f" : ""}`
        const face = glance ? `<div class="dot"></div>` : `<img alt="" src="${asset(p.leaderArt || (p.faction === "grog" ? "scenes/orc-brute.webp" : "scenes/wolves.jpg"))}" /><div class="label">${escapeHtml(p.villageName)}</div>`
        const node = nodeOf(`<div class="hall-mark ${friend ? "friend" : ""} ${p.faction}" data-sig="${sig}:${glance ? "g" : ""}">${face}</div>`)
        node.addEventListener("click", () => { if (!cb.current.locked) cb.current.onHall(p.id) })
        put(`hall:${p.id}`, p.homeLng, p.homeLat, node, "bottom")
      } else {
        const node = nodeOf(`<div class="hall-mark cluster" data-sig="halls:${list.length}:${key}:${glance ? "g" : ""}"><div class="dot"></div>${glance ? "" : `<div class="label">${list.length}</div>`}</div>`)
        node.addEventListener("click", () => { if (!cb.current.locked) cb.current.onHall(p.id) })
        put(`halls:${key}`, p.homeLng, p.homeLat, node, "bottom")
      }
    }
    let rideN = 0
    for (const p of others) {
      if (p.id === you.id) continue
      const friend = you.friendIds.includes(p.id)
      const ride = riderHtml(p.faction ?? "viking", p.leaderArt, p.name, p.heading, p.speed, friend, `ride-${p.id}`, glance)
      const spread = glance ? 0.0009 : 0.0054
      const ring = 1 + Math.floor(rideN / 6)
      const angle = rideN * 2.4 + 0.6
      const spot = clearOfTowns(p.lng + Math.cos(angle) * spread * ring, p.lat + Math.sin(angle) * spread * ring * 0.78, towns, glance)
      put(`ride:${p.id}`, spot.lng, spot.lat, ride, "center")
      rideN += 1
    }
    const face = you.champions[0]?.art ?? null
    const meSpot = clearOfTowns(pos.lng, pos.lat, towns, glance)
    put("me", meSpot.lng, meSpot.lat, riderHtml(you.faction ?? "viking", face, you.name, pos.heading, speed, false, "me", glance), "center")
    for (const march of world.marches ?? []) {
      const t = Math.min(1, Math.max(0, (Date.now() - march.startedAt) / Math.max(1000, march.arriveAt - march.startedAt)))
      const lat = march.fromLat + (march.toLat - march.fromLat) * t
      const lng = march.fromLng + (march.toLng - march.fromLng) * t
      const token = riderHtml(march.faction, null, march.label, 0, 12, march.ownerId !== you.id && you.friendIds.includes(march.ownerId), `march-${march.id}`, glance)
      const spot = clearOfTowns(lng, lat, towns, glance)
      put(`march:${march.id}`, spot.lng, spot.lat, token, "center")
    }
    const marchSrc = map.getSource("marches") as maplibregl.GeoJSONSource | undefined
    marchSrc?.setData({
      type: "FeatureCollection",
      features: (world.marches ?? []).map((m) => ({
        type: "Feature" as const,
        properties: {},
        geometry: { type: "LineString" as const, coordinates: [[m.fromLng, m.fromLat], [m.toLng, m.toLat]] },
      })),
    })
    for (const ship of world.ships) {
      const node = nodeOf(`<div class="ship-mark" data-sig="${ship.art}:${ship.raiding}:${glance ? "g" : ""}"><img data-heading="${ship.heading}" alt="" src="${asset(ship.art)}" />${glance ? "" : `<div class="label">${escapeHtml(ship.name)}</div>`}</div>`)
      put(`ship:${ship.id}`, ship.lng, ship.lat, node, "center")
    }
    for (const [id, marker] of marks.current) {
      if (!seen.has(id)) {
        marker.remove()
        marks.current.delete(id)
      }
    }
    marks.current.get("me")?.getElement().setAttribute("data-heading", String(pos.heading))
    for (const p of world.players) {
      marks.current.get(`ride:${p.id}`)?.getElement().setAttribute("data-heading", String(p.heading))
    }
    for (const ship of world.ships) {
      marks.current.get(`ship:${ship.id}`)?.getElement().querySelector("img")?.setAttribute("data-heading", String(ship.heading))
    }
    spin(map)
  }, [world, places, you.id, you.friendIds, you.faction, booted, pos.lat, pos.lng, pos.heading, speed, moving, locked])

  return <div className={`map-wrap ${moving ? "map-drive" : ""} ${moving || locked ? "map-glance" : ""}`}><div ref={host} className="map" /></div>
}

function clearOfTowns(lng: number, lat: number, towns: { lng: number; lat: number }[], glance: boolean) {
  const gap = glance ? 0.0022 : 0.0094
  let nextLng = lng
  let nextLat = lat
  for (const town of towns) {
    const dx = nextLng - town.lng
    const dy = nextLat - town.lat
    const dist = Math.hypot(dx, dy)
    if (dist >= gap) continue
    const angle = dist < 0.00001 ? 0.9 : Math.atan2(dy, dx)
    nextLng = town.lng + Math.cos(angle) * gap
    nextLat = town.lat + Math.sin(angle) * gap * 0.82
  }
  return { lng: nextLng, lat: nextLat }
}

function bucket(lng: number, lat: number, cell: number) {
  return `${Math.floor(lng / cell)}:${Math.floor(lat / cell)}`
}

function groupBy<T>(items: T[], key: (item: T) => string) {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const id = key(item)
    const list = groups.get(id) ?? []
    list.push(item)
    groups.set(id, list)
  }
  return groups
}

function spin(map: maplibregl.Map) {
  const bearing = map.getBearing()
  map.getContainer().querySelectorAll("[data-heading]").forEach((node) => {
    const el = node as HTMLElement
    const heading = Number(el.dataset.heading ?? 0)
    el.style.transform = `rotate(${heading - bearing}deg)`
  })
}

function line(coordinates: [number, number][]) {
  return { type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates } }
}

function nodeOf(html: string) {
  const wrap = document.createElement("div")
  wrap.innerHTML = html
  return wrap.firstElementChild as HTMLElement
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c)
}

function standeeFromArt(art: string | null, faction: string) {
  const id = art?.match(/champions\/([a-z0-9]+)/)?.[1]
  if (id) return `standees/${id}.png`
  return faction === "grog" ? "standees/gorgrath.png" : "standees/ryan.png"
}

function riderHtml(faction: string, art: string | null, name: string, heading: number, speed: number, friend: boolean, sig: string, glance = false) {
  const gait = speed > 40 ? "gallop" : speed > 4 ? "trot" : "still"
  const fig = `<img class="standee" alt="" src="${asset(standeeFromArt(art, faction))}" />`
  return nodeOf(`<div class="mount-token painted ${glance ? "glance" : ""} ${faction} ${gait} ${friend ? "friend" : ""}" data-sig="${sig}:${gait}:${faction}:${glance ? "g" : "p"}" data-heading="${heading}"><div class="bob">${fig}<i class="base"></i></div>${glance ? "" : `<div class="label">${escapeHtml(name)}</div>`}</div>`)
}

