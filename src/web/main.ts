// A first page: runs a match of bots in the browser, then plays its log on a canvas.

import { battleRoyale, type Snapshot } from "../arenas/battle-royale/arena.ts";
import { VISION_CONE_DEG, VISION_RANGE_M } from "../arenas/battle-royale/constants.ts";
import { getMap } from "../arenas/battle-royale/maps.ts";
import { runMatch } from "../core/run.ts";
import type { Event, MatchLog } from "../core/types.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("view");
const ctx = canvas.getContext("2d")!;
const scrub = $<HTMLInputElement>("scrub");
const playButton = $<HTMLButtonElement>("play");
const S = canvas.width / 100; // px per m

for (const m of battleRoyale.maps) $<HTMLSelectElement>("map").add(new Option(m, m));

let log: MatchLog | null = null;
let ticks: Snapshot[] = [];
let calls: Extract<Event, { kind: "Call" }>[] = [];
let tick = 0;
let playing = true;
let selected: string | null = null;
let colors: Record<string, string> = {};

async function run() {
  const map = $<HTMLSelectElement>("map").value;
  const seedText = $<HTMLInputElement>("seed").value;
  const seed = seedText === "" ? Math.floor(Math.random() * 1e6) : Number(seedText);
  const w = Number($<HTMLInputElement>("wanderers").value);
  const c = Number($<HTMLInputElement>("campers").value);
  if (w + c < 2 || w + c > 16) return void ($("result").textContent = "2 to 16 fighters in all");
  const agents = [...Array(w).fill({ actor: "bot/wanderer" }), ...Array(c).fill({ actor: "bot/camper" })];
  log = await runMatch(battleRoyale, { seed, map }, agents);
  ticks = log.events.filter((e) => e.kind === "Tick").map((e) => e.snapshot as Snapshot);
  calls = log.events.filter((e) => e.kind === "Call");
  colors = Object.fromEntries(agents.map((a, i) => [`a${i}`, a.actor === "bot/wanderer" ? "#4fa3ff" : "#ffb347"]));
  const end = log.events.at(-1);
  $("result").innerHTML =
    `seed ${seed}, ${ticks.length} ticks<br>ranking: ` +
    (end?.kind === "End" ? end.ranking.map((id) => `<span style="color:${colors[id]}">${id}</span>`).join(" ") : "?");
  scrub.max = String(ticks.length - 1);
  tick = 0;
  selected = null;
  setPlaying(true);
  draw();
}

function draw() {
  if (!log) return;
  const snap = ticks[tick]!;
  ctx.fillStyle = "#1b1d1f";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#444b52";
  for (const o of getMap(log.config.map).obstacles) {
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

  scrub.value = String(tick);
  $("clock").textContent = `tick ${tick} / ${ticks.length - 1} · ${((tick * battleRoyale.tickMs) / 1000).toFixed(1)} s · ${snap.agents.length} alive`;
  const last = selected ? calls.findLast((c) => c.agent === selected && c.tick <= tick) : undefined;
  $("panel").textContent = !selected
    ? "—"
    : !snap.agents.some((a) => a[0] === selected)
      ? `${selected} is dead`
      : last
        ? `${selected} (${log.agents[Number(selected.slice(1))]!.actor}) at tick ${last.tick}\n\npicked: ${JSON.stringify(last.answers)}\n\nsaw:\n${JSON.stringify(last.observation, null, 1)}`
        : selected;
}

function setPlaying(p: boolean) {
  playing = p;
  playButton.textContent = p ? "Pause" : "Play";
}

function seek(t: number) {
  tick = Math.max(0, Math.min(ticks.length - 1, t));
  draw();
}

let acc = 0;
let prev = performance.now();
function frame(now: number) {
  acc += (now - prev) * Number($<HTMLSelectElement>("speed").value);
  prev = now;
  if (playing && log) {
    const n = Math.floor(acc / battleRoyale.tickMs);
    if (n > 0) {
      seek(tick + n);
      if (tick === ticks.length - 1) setPlaying(false);
    }
  }
  acc %= battleRoyale.tickMs;
  requestAnimationFrame(frame);
}

$("run").onclick = run;
playButton.onclick = () => {
  if (!playing && tick === ticks.length - 1) tick = 0;
  setPlaying(!playing);
};
scrub.oninput = () => seek(Number(scrub.value));
canvas.onclick = (e) => {
  const r = canvas.getBoundingClientRect();
  const [mx, my] = [(e.clientX - r.left) / S, (e.clientY - r.top) / S];
  const near = ticks[tick]?.agents.find(([, x, y]) => Math.hypot(x - mx, y - my) < 2.5);
  selected = near ? near[0] : null;
  draw();
};
addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement && e.target.type !== "range") return;
  if (e.key === " ") (e.preventDefault(), playButton.click());
  if (e.key === "ArrowLeft") (e.preventDefault(), setPlaying(false), seek(tick - battleRoyale.actEvery));
  if (e.key === "ArrowRight") (e.preventDefault(), setPlaying(false), seek(tick + battleRoyale.actEvery));
});

requestAnimationFrame(frame);
run();
