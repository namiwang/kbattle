// The page: plays a match in a worker of its own (play.ts), or opens a log, and shows it on a canvas.

import { ANSWER_MS, type Entry } from "../load.ts";
import type { Event, MatchLog } from "../match.ts";
import { DECISION_TICKS, TICK_MS, VISION_CONE_DEG, VISION_RANGE_M } from "../sim/constants.ts";
import { getMap, MAPS } from "../sim/maps.ts";
import type { Snapshot } from "../sim/sim.ts";
import type { Answer, Ask } from "./play.ts";

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("view");
const ctx = canvas.getContext("2d")!;
const S = canvas.width / 100; // px per m
const COLORS = ["#ff5d8f", "#4fa3ff", "#ffb347", "#7bd88f", "#c792ea", "#5ad4e6"]; // per battler; an author's own comes first

for (const m of Object.keys(MAPS)) $<HTMLSelectElement>("map").add(new Option(m, m));
$("source").value = localStorage.getItem("abarena.source") ?? "";

let log: MatchLog | null = null;
let ticks: Snapshot[] = [];
let decisions: Extract<Event, { kind: "Decision" }>[] = [];
let tick = 0;
let playing = true;
let selected: string | null = null;
let colors: Record<string, string> = {};
let worker: Worker | undefined;

function run() {
  const seedText = $("seed").value;
  const config = { seed: seedText === "" ? Math.floor(Math.random() * 1e6) : Number(seedText), map: $("map").value };
  const source = $("source").value;
  localStorage.setItem("abarena.source", source);
  const field = (name: string, count: number, text?: string) => Array.from({ length: count }, () => ({ name, ...(text !== undefined && { source: text }) }));
  const battlers: Entry[] = [
    ...field("mine.ts", Number($("mine").value), source),
    ...field("bot/wanderer", Number($("wanderers").value)),
    ...field("bot/camper", Number($("campers").value)),
  ];
  if (battlers.length < 2 || battlers.length > 16) return say("2 to 16 fighters in all", true);
  say("playing…");
  // The match runs off this thread, so a battler that loops can be stopped: no word for too long ends it.
  worker?.terminate();
  const playing = (worker = new Worker(new URL("./play.ts", import.meta.url), { type: "module" }));
  const giveUp = (ms: number, what: string) => setTimeout(() => (playing.terminate(), say(what, true)), ms);
  let timer = giveUp(10_000, "the match did not start");
  playing.onerror = (e) => (clearTimeout(timer), say(`the match did not start: ${e.message}`, true));
  playing.onmessage = ({ data }: MessageEvent<Answer>) => {
    clearTimeout(timer);
    if ("asking" in data) {
      timer = giveUp(ANSWER_MS, `${data.asking} (${battlers[Number(data.asking.slice(1))]!.name}) has not answered in ${ANSWER_MS / 1000} s: does it loop forever?`);
      return;
    }
    playing.terminate();
    if ("log" in data) show(data.log);
    else say(data.error, true);
  };
  playing.postMessage({ config, battlers } satisfies Ask);
}

function say(text: string, bad = false) {
  $("result").className = bad ? "bad" : "";
  $("result").textContent = text;
}

/** Takes a log, from a match or from a file, and plays it from the start. */
function show(opened: MatchLog) {
  const end = opened.events?.at(-1);
  if (end?.kind !== "End") return say("not a match log", true);
  log = opened;
  ticks = log.events.flatMap((e) => (e.kind === "Tick" ? [e.snapshot] : []));
  decisions = log.events.filter((e) => e.kind === "Decision");
  const names = [...new Set(log.battlers)].sort((a, b) => Number(a.startsWith("bot/")) - Number(b.startsWith("bot/")));
  colors = Object.fromEntries(log.battlers.map((name, i) => [`a${i}`, COLORS[names.indexOf(name) % COLORS.length]!]));
  const failed = decisions.filter((d) => d.error !== undefined).length;
  $("result").className = "";
  $("result").innerHTML =
    `${log.config.map}, seed ${log.config.seed}, ${((ticks.length - 1) * TICK_MS / 1000).toFixed(1)} s` +
    (failed ? `, <span class="bad">${failed} failed decisions</span>` : "") +
    `<br>` + names.map((name) => `<span style="color:${COLORS[names.indexOf(name) % COLORS.length]}">■ ${escape(name)}</span>`).join(" ") +
    `<br>ranking: ` + end.ranking.map((id) => `<span style="color:${colors[id]}">${id}</span>`).join(" "); // prettier-ignore
  $("scrub").max = String(ticks.length - 1);
  tick = 0;
  selected = null;
  setPlaying(true);
  draw();
}

const escape = (text: string) => text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);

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

  $("scrub").value = String(tick);
  $("clock").textContent = `tick ${tick} / ${ticks.length - 1} · ${((tick * TICK_MS) / 1000).toFixed(1)} s · ${snap.agents.length} alive`;
  const panel = $("panel");
  const last = selected ? decisions.findLast((d) => d.agent === selected && d.tick <= tick) : undefined;
  panel.className = last?.error !== undefined ? "bad" : "";
  if (!selected) panel.textContent = "—";
  else if (!snap.agents.some((a) => a[0] === selected)) panel.textContent = `${selected} is dead`;
  else if (!last) panel.textContent = selected;
  else {
    const did = last.action ? `${last.action.move}, turn ${last.action.turn}, ${last.action.fire ? "fire" : "hold fire"}` : `FAILED: ${last.error}`;
    const note = last.action?.note === undefined ? "" : `\nnote: ${last.action.note}`;
    panel.textContent = `${selected} (${log.battlers[Number(selected.slice(1))]}) at tick ${last.tick}\n${did}${note}\n\nsaw:\n${JSON.stringify(last.observation, null, 1)}`;
  }
}

function setPlaying(p: boolean) {
  playing = p;
  $("play").textContent = p ? "Pause" : "Play";
}

function seek(t: number) {
  tick = Math.max(0, Math.min(ticks.length - 1, t));
  draw();
}

let acc = 0;
let prev = performance.now();
function frame(now: number) {
  acc += (now - prev) * Number($("speed").value);
  prev = now;
  if (playing && log) {
    const n = Math.floor(acc / TICK_MS);
    if (n > 0) {
      seek(tick + n);
      if (tick === ticks.length - 1) setPlaying(false);
    }
  }
  acc %= TICK_MS;
  requestAnimationFrame(frame);
}

/** A dropped or chosen file: a .json is a log to play, anything else a battler's text. */
async function take(file: File) {
  const text = await file.text();
  if (!file.name.endsWith(".json")) {
    $("source").value = text;
    if ($("mine").value === "0") $("mine").value = "1";
    return say(`${file.name} is your battler: Run`);
  }
  try {
    show(JSON.parse(text));
  } catch {
    say("not a match log", true);
  }
}

$("run").onclick = run;
$("open").onclick = () => {
  const input = Object.assign(document.createElement("input"), { type: "file", accept: ".json" });
  input.onchange = () => input.files?.[0] && take(input.files[0]);
  input.click();
};
$("save").onclick = () => {
  if (!log) return;
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([JSON.stringify(log)])), download: `abarena-${log.config.map}-${log.config.seed}.json` });
  link.click();
  URL.revokeObjectURL(link.href);
};
addEventListener("dragover", (e) => e.preventDefault());
addEventListener("drop", (e) => {
  e.preventDefault();
  const file = e.dataTransfer?.files[0];
  if (file) take(file);
});
$("play").onclick = () => {
  if (!playing && tick === ticks.length - 1) tick = 0;
  setPlaying(!playing);
};
$("scrub").oninput = () => seek(Number($("scrub").value));
canvas.onclick = (e) => {
  const r = canvas.getBoundingClientRect();
  const [mx, my] = [(e.clientX - r.left) / S, (e.clientY - r.top) / S];
  const near = ticks[tick]?.agents.find(([, x, y]) => Math.hypot(x - mx, y - my) < 2.5);
  selected = near ? near[0] : null;
  draw();
};
addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLInputElement && e.target.type !== "range")) return;
  if (e.key === " ") (e.preventDefault(), $("play").click());
  if (e.key === "ArrowLeft") (e.preventDefault(), setPlaying(false), seek(tick - DECISION_TICKS));
  if (e.key === "ArrowRight") (e.preventDefault(), setPlaying(false), seek(tick + DECISION_TICKS));
});

requestAnimationFrame(frame);
run();
