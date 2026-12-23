// The page: plays a match in a worker of its own (play.ts), or opens a log, and shows it on a canvas as its arena's view paints it.

import type { View } from "../arena.ts";
import { ARENAS } from "../arenas.ts";
import { view as battle } from "../arenas/battle/view.ts";
import { view as dummy } from "../arenas/dummy/view.ts";
import { ANSWER_MS, type Entry } from "../load.ts";
import type { Event, MatchLog } from "../match.ts";
import type { Answer, Ask } from "./play.ts";

const VIEWS: Record<string, View> = { battle, dummy };

const $ = <T extends HTMLElement = HTMLInputElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("view");
const ctx = canvas.getContext("2d")!;
const COLORS = ["#ff5d8f", "#4fa3ff", "#ffb347", "#7bd88f", "#c792ea", "#5ad4e6"]; // per battler; an author's own comes first

for (const name of Object.keys(ARENAS)) $<HTMLSelectElement>("arena").add(new Option(name, name));
$("source").value = localStorage.getItem("abarena.source") ?? "";

/** The chosen arena's maps and a count per bot of its: together they fill the arena. */
function choose() {
  const { maps, bots, fighters } = ARENAS[$("arena").value]!;
  $("map").replaceChildren(...maps.map((m) => new Option(m, m)));
  $<HTMLElement>("maps").hidden = maps.length === 0;
  const names = Object.keys(bots);
  $<HTMLElement>("bots").innerHTML = names.map((bot) => `<label>bot/${bot} <input data-bot="${bot}" type="number" min="0" max="${fighters[1]}" value="${Math.floor(fighters[1] / names.length)}" /></label>`).join("");
}

let log: MatchLog | null = null;
let ticks: unknown[] = [];
let steps: number[] = []; // the ticks with a decision
let decisions: Extract<Event, { kind: "Decision" }>[] = [];
let tick = 0;
let playing = true;
let selected: string | null = null;
let colors: Record<string, string> = {};
let worker: Worker | undefined;

function run() {
  const seedText = $("seed").value;
  const arena = $("arena").value;
  const [min, max] = ARENAS[arena]!.fighters;
  const config = { seed: seedText === "" ? Math.floor(Math.random() * 1e6) : Number(seedText), ...($("map").value !== "" && { map: $("map").value }) };
  const source = $("source").value;
  localStorage.setItem("abarena.source", source);
  const field = (name: string, count: number, text?: string) => Array.from({ length: count }, () => ({ name, ...(text !== undefined && { source: text }) }));
  const battlers: Entry[] = [
    ...field("mine.ts", Number($("mine").value), source),
    ...[...document.querySelectorAll<HTMLInputElement>("[data-bot]")].flatMap((input) => field(`bot/${input.dataset.bot}`, Number(input.value))),
  ];
  if (battlers.length < min || battlers.length > max) return say(`${min} to ${max} fighters in all`, true);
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
  playing.postMessage({ arena, config, battlers } satisfies Ask);
}

function say(text: string, bad = false) {
  $("result").className = bad ? "bad" : "";
  $("result").textContent = text;
}

/** Takes a log, from a match or from a file, and plays it from the start. */
function show(opened: MatchLog) {
  const end = opened.events?.at(-1);
  if (end?.kind !== "End" || !Object.hasOwn(VIEWS, opened.arena)) return say("not a match log", true);
  log = opened;
  ticks = log.events.flatMap((e) => (e.kind === "Tick" ? [e.snapshot] : []));
  decisions = log.events.filter((e) => e.kind === "Decision");
  steps = [...new Set(decisions.map((d) => d.tick))];
  const names = [...new Set(log.battlers)].sort((a, b) => Number(a.startsWith("bot/")) - Number(b.startsWith("bot/")));
  colors = Object.fromEntries(log.battlers.map((name, i) => [`a${i}`, COLORS[names.indexOf(name) % COLORS.length]!]));
  const failed = decisions.filter((d) => d.error !== undefined).length;
  $("result").className = "";
  $("result").innerHTML =
    `${[log.arena, log.config.map, `seed ${log.config.seed}`].filter(Boolean).join(", ")}, ${ticks.length - 1} ticks` +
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
  ctx.fillStyle = "#1b1d1f";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  VIEWS[log.arena]!.draw(ctx, log.config, ticks[tick], colors, selected);

  $("scrub").value = String(tick);
  $("clock").textContent = `tick ${tick} / ${ticks.length - 1}`;
  const panel = $("panel");
  const last = selected ? decisions.findLast((d) => d.agent === selected && d.tick <= tick) : undefined;
  panel.className = last?.error !== undefined ? "bad" : "";
  if (!selected) panel.textContent = "—";
  else if (!last) panel.textContent = selected;
  else {
    const did = last.action ? JSON.stringify(last.action) : `FAILED: ${last.error}`;
    panel.textContent = `${selected} (${log.battlers[Number(selected.slice(1))]}) at tick ${last.tick}\n${did}\n\nsaw:\n${JSON.stringify(last.observation, null, 1)}`;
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
  const tickMs = log ? ARENAS[log.arena]!.tickMs : 50;
  if (playing && log) {
    const n = Math.floor(acc / tickMs);
    if (n > 0) {
      seek(tick + n);
      if (tick === ticks.length - 1) setPlaying(false);
    }
  }
  acc %= tickMs;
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
  if (log) selected = VIEWS[log.arena]!.pick(ticks[tick], e.clientX - r.left, e.clientY - r.top);
  draw();
};
addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLInputElement && e.target.type !== "range")) return;
  if (e.key === " ") (e.preventDefault(), $("play").click());
  if (e.key === "ArrowLeft") (e.preventDefault(), setPlaying(false), seek(steps.findLast((t) => t < tick) ?? 0));
  if (e.key === "ArrowRight") (e.preventDefault(), setPlaying(false), seek(steps.find((t) => t > tick) ?? ticks.length - 1));
});

$("arena").onchange = choose;
choose();
requestAnimationFrame(frame);
run();
