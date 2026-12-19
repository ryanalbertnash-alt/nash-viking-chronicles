import { Button } from "@/components/ui/button"
import { TownScene, walkersFor, type TownLevels } from "@/TownScene"
import type { PrivateYou } from "@/shared/types.ts"

export function VillageView({
  you, onClose, onBuild, pulse,
}: {
  you: PrivateYou
  onClose: () => void
  onBuild: (part: keyof TownLevels) => void
  pulse: keyof TownLevels | null
}) {
  const grog = you.faction === "grog"
  const faction = you.faction === "grog" ? "grog" : "viking"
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
      <TownScene look={{
        name: you.villageName,
        faction,
        shore: false,
        levels: { hall: you.hall, forge: you.forge, walls: you.walls, dock: you.dock, yard: you.yard, shrine: you.shrine },
        walkers: walkersFor(faction),
        pulse,
        gold: you.gold,
        level: Math.max(1, you.hall + you.wins),
        quest: you.hall < 2 ? "Raise the Great Hall" : you.forge < 1 ? "Build the forge" : you.walls < 1 ? "Raise the walls" : "Hold the town",
      }} />
      <div className="village-actions">
        <Button size="sm" onClick={() => onBuild("hall")}>Hall {you.hall}</Button>
        <Button size="sm" variant="outline" onClick={() => onBuild("walls")}>Walls {you.walls}</Button>
        <Button size="sm" variant="outline" onClick={() => onBuild("forge")}>Forge {you.forge}</Button>
        <Button size="sm" variant="outline" onClick={() => onBuild("yard")}>Yard {you.yard}</Button>
        <Button size="sm" variant="outline" onClick={() => onBuild("shrine")}>Shrine {you.shrine}</Button>
        <Button size="sm" variant="outline" onClick={() => onBuild("dock")}>Dock {you.dock}</Button>
      </div>
    </section>
  )
}
