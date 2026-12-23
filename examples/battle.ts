// A first battler: walk, turn toward trouble, shoot what is straight ahead. See BATTLER.md.

export default function create(init: { id: string; random(): number }) {
  let wander: "left" | "right" | "none" = "none";
  return (see: {
    self: { hp: number };
    visible: { id: string; bearing: number; dist: number }[];
    incoming: { bearing: number }[];
  }) => {
    const enemy = see.visible[0]; // the nearest
    if (enemy) {
      const aimed = Math.abs(enemy.bearing) <= 8;
      return { move: enemy.dist > 25 ? "forward" : "stop", turn: "face_target", fire: aimed, note: `${enemy.id} at ${enemy.bearing}°, ${enemy.dist} m` };
    }
    const shooter = see.incoming[0];
    if (shooter) return { move: "left", turn: shooter.bearing > 0 ? "right" : "left", fire: false, note: `shot at from ${shooter.bearing}°` };
    if (init.random() < 0.2) wander = (["left", "right", "none"] as const)[Math.floor(init.random() * 3)]!;
    return { move: "forward", turn: wander, fire: false };
  };
}
