// battle on the page's canvas: the map, the living with their facing and HP, bullets, the selected fighter's sight.

import type { View } from "../../arena.ts";
import { VISION_CONE_DEG, VISION_RANGE_M } from "./constants.ts";
import { getMap } from "./maps.ts";
import type { Snapshot } from "./sim.ts";

const S = 6.4; // px per m, on the page's canvas of 640 px

export const view: View<Snapshot> = {
  draw(ctx, config, snap, colors, selected) {
    ctx.fillStyle = "#444b52";
    for (const o of getMap(config.map ?? "").obstacles) {
      ctx.beginPath();
      o.vertices.forEach((v, i) => (i ? ctx.lineTo(v.x * S, v.y * S) : ctx.moveTo(v.x * S, v.y * S)));
      ctx.fill();
    }
    for (const [id, x, y, facing, hp] of snap.agents) {
      const rad = (facing * Math.PI) / 180;
      if (id === selected) {
        const half = ((VISION_CONE_DEG / 2) * Math.PI) / 180;
        ctx.fillStyle = "rgba(255,255,255,0.06)";
        ctx.beginPath();
        ctx.moveTo(x * S, y * S);
        ctx.arc(x * S, y * S, VISION_RANGE_M * S, rad - half, rad + half);
        ctx.fill();
      }
      ctx.fillStyle = colors[id]!;
      ctx.beginPath();
      ctx.arc(x * S, y * S, id === selected ? 7 : 5, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = colors[id]!;
      ctx.beginPath();
      ctx.moveTo(x * S, y * S);
      ctx.lineTo(x * S + Math.cos(rad) * 12, y * S + Math.sin(rad) * 12);
      ctx.stroke();
      ctx.fillStyle = "#3c3";
      ctx.fillRect(x * S - 8, y * S - 13, (16 * hp) / 100, 2);
      ctx.fillStyle = "#999";
      ctx.fillText(id, x * S + 8, y * S + 4);
    }
    ctx.fillStyle = "#fff";
    for (const [, x, y] of snap.bullets) ctx.fillRect(x * S - 1, y * S - 1, 2, 2);
  },
  pick(snap, x, y) {
    return snap.agents.find(([, ax, ay]) => Math.hypot(ax * S - x, ay * S - y) < 16)?.[0] ?? null;
  },
};
