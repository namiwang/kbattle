# dummy

A second arena, as small as one gets; it keeps the rest of the code
honest about knowing no game. The contract every battler keeps is in
[BATTLER.md](../../../BATTLER.md).

Twenty rounds, 2 to 8 fighters, no maps. Each round everyone picks a
whole number from 1 to 5. The highest pick that nobody else made scores
its value; the others score nothing. The ranking is by score.

```ts
type Init = { id: string; random(): number; fighters: string[]; rounds: number };
type Observation = {
  round: number;                    // 1 to 20
  scores: Record<string, number>;   // per fighter id
  last: Record<string, number>;     // the last round's picks; a fighter that failed has none
};
type Action = { pick: number; note?: string };
```

If a decision fails, your fighter sits the round out. The bots: `dice`
picks at random, `stubborn` picks 4. `examples/dummy.ts` is a battler
to start from.
