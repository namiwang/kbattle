// dummy on the page's canvas: a bar per fighter as long as its score, and what it picked this round.

import type { View } from "../../arena.ts";
import type { Snapshot } from "./index.ts";

const ROW = 40;

export const view: View<Snapshot> = {
  draw(ctx, _, { picks, scores }, colors, selected) {
    ctx.font = "14px system-ui";
    Object.entries(scores).forEach(([id, score], i) => {
      ctx.fillStyle = colors[id]!;
      ctx.fillRect(90, 20 + i * ROW, score * 8, ROW - 12);
      ctx.fillStyle = id === selected ? "#fff" : "#999";
      ctx.fillText(`${id}  ${picks[id] ?? "–"}`, 20, 40 + i * ROW);
      ctx.fillText(String(score), 96 + score * 8, 40 + i * ROW);
    });
  },
  pick: ({ scores }, _, y) => Object.keys(scores)[Math.floor((y - 20) / ROW)] ?? null,
};
