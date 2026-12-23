// A first battler for dummy: pick what the others left alone last round. See src/arenas/dummy/README.md.

export default function create(init: { id: string; random(): number }) {
  return (see: { last: Record<string, number> }) => {
    const taken = Object.entries(see.last).flatMap(([id, pick]) => (id === init.id ? [] : [pick]));
    const free = [5, 4, 3, 2, 1].filter((pick) => !taken.includes(pick));
    return { pick: free[0] ?? 1 + Math.floor(init.random() * 5), note: `taken: ${taken.join(" ")}` };
  };
}
