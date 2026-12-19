import * as THREE from "three"
import type { Faction } from "@/shared/types.ts"

export type FigurePose = "idle" | "walk" | "attack" | "shoot" | "hit" | "dead"

const VIKING_CLOTH = ["#6a3a28", "#3d4f6a", "#5a4630", "#7a2e2e", "#3f5a3a"]
export function makeFigure(opts: {
  faction: Faction
  hero?: boolean
  ranged?: boolean
  monster?: boolean
  seed?: number
}) {
  const grog = opts.faction === "grog"
  const seed = opts.seed ?? 0
  const scale = opts.monster ? 1.35 : opts.hero ? 1.12 : 1
  const group = new THREE.Group()
  group.userData.figure = true

  const skin = new THREE.MeshStandardMaterial({ color: grog ? "#4fbf32" : "#e0b089", roughness: 0.72 })
  const cloth = new THREE.MeshStandardMaterial({
    color: grog ? "#3f8f28" : VIKING_CLOTH[seed % VIKING_CLOTH.length],
    roughness: 0.78,
  })
  const leather = new THREE.MeshStandardMaterial({ color: grog ? "#3a2818" : "#5a3a22", roughness: 0.7 })
  const metal = new THREE.MeshStandardMaterial({ color: "#b7b1a4", roughness: 0.35, metalness: 0.55 })
  const hair = new THREE.MeshStandardMaterial({ color: grog ? "#1c1814" : seed % 2 ? "#6a4420" : "#d8c48a", roughness: 0.8 })

  const hips = new THREE.Group()
  hips.name = "hips"
  hips.position.y = 0.42
  group.add(hips)

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.28, 4, 8), cloth)
  torso.position.y = 0.28
  torso.castShadow = true
  hips.add(torso)

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 10), leather)
  belt.position.y = 0.12
  hips.add(belt)

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), skin)
  head.position.y = 0.6
  head.castShadow = true
  hips.add(head)

  if (grog) {
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 6), skin)
    earL.position.set(-0.13, 0.62, 0)
    earL.rotation.z = 0.9
    hips.add(earL)
    const earR = earL.clone()
    earR.position.x = 0.13
    earR.rotation.z = -0.9
    hips.add(earR)
    const tuskL = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.08, 5), new THREE.MeshStandardMaterial({ color: "#efe6c8" }))
    tuskL.position.set(-0.04, 0.52, 0.11)
    tuskL.rotation.x = 0.4
    hips.add(tuskL)
    const tuskR = tuskL.clone()
    tuskR.position.x = 0.04
    hips.add(tuskR)
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), hair)
    hairCap.position.set(0, 0.66, -0.02)
    hairCap.scale.set(1, 0.55, 1)
    hips.add(hairCap)
  } else {
    const beard = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), hair)
    beard.position.set(0, 0.5, 0.08)
    beard.scale.set(1, 0.8, 0.7)
    hips.add(beard)
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), metal)
    helm.position.y = 0.62
    hips.add(helm)
    if (opts.hero) {
      const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.12, 6), new THREE.MeshStandardMaterial({ color: "#efe6c8" }))
      hornL.position.set(-0.1, 0.7, 0)
      hornL.rotation.z = 0.7
      hips.add(hornL)
      const hornR = hornL.clone()
      hornR.position.x = 0.1
      hornR.rotation.z = -0.7
      hips.add(hornR)
    }
  }

  const legL = limb(leather, -0.07)
  const legR = limb(leather, 0.07)
  legL.name = "legL"
  legR.name = "legR"
  group.add(legL, legR)

  const armL = new THREE.Group()
  armL.name = "armL"
  armL.position.set(-0.2, 0.78, 0)
  const armLMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.22, 3, 6), cloth)
  armLMesh.position.y = -0.14
  armLMesh.castShadow = true
  armL.add(armLMesh)
  hips.add(armL)

  const armR = new THREE.Group()
  armR.name = "armR"
  armR.position.set(0.2, 0.78, 0)
  const armRMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.22, 3, 6), cloth)
  armRMesh.position.y = -0.14
  armRMesh.castShadow = true
  armR.add(armRMesh)
  hips.add(armR)

  if (opts.ranged) {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.015, 6, 12, Math.PI), leather)
    bow.position.set(0, -0.28, 0.04)
    bow.rotation.y = Math.PI / 2
    armL.add(bow)
  } else {
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 14), new THREE.MeshStandardMaterial({ color: grog ? "#6a3030" : "#c4a15a", roughness: 0.55 }))
    shield.rotation.z = Math.PI / 2
    shield.position.set(-0.04, -0.22, 0.08)
    shield.castShadow = true
    armL.add(shield)
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.42, 6), leather)
    haft.position.set(0, -0.28, 0.02)
    armR.add(haft)
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.03), metal)
    blade.position.set(0.04, -0.48, 0.02)
    armR.add(blade)
  }

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.28, 16),
    new THREE.MeshBasicMaterial({ color: "#1a2410", transparent: true, opacity: 0.28 }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.02
  group.add(shadow)

  group.scale.setScalar(scale)
  return group
}

function limb(mat: THREE.Material, x: number) {
  const g = new THREE.Group()
  g.position.set(x, 0.42, 0)
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.28, 3, 6), mat)
  mesh.position.y = -0.2
  mesh.castShadow = true
  g.add(mesh)
  return g
}

export function poseFigure(group: THREE.Object3D, t: number, pose: FigurePose, fall = 0) {
  const legL = group.getObjectByName("legL")
  const legR = group.getObjectByName("legR")
  const armR = group.getObjectByName("armR")
  const armL = group.getObjectByName("armL")
  const hips = group.getObjectByName("hips")
  const swing = pose === "walk" ? Math.sin(t * 10) * 0.55 : Math.sin(t * 2) * 0.06
  if (legL) legL.rotation.x = swing
  if (legR) legR.rotation.x = -swing
  if (armR) armR.rotation.x = pose === "attack" ? -1.1 + Math.sin(t * 14) * 0.4 : pose === "shoot" ? -0.8 : -swing * 0.6
  if (armL) armL.rotation.x = pose === "shoot" ? -0.4 : swing * 0.4
  if (hips) hips.position.y = 0.42 + (pose === "walk" ? Math.abs(Math.sin(t * 10)) * 0.03 : 0)
  if (pose === "dead") {
    group.rotation.z = fall * 1.35
    group.position.y = 0.02
  } else if (pose === "hit") {
    group.rotation.z = 0.12
  } else {
    group.rotation.z = 0
  }
}
