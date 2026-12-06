// THE WORLD — Saturday 5 December 2026.
// A deterministic newspaper front page drawn from scratch with the
// Node standard library only: a small bitmap font, a pixel buffer,
// and a hand-built PNG encoder. No network, no clock, no randomness.
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;

// 5x7 bitmap font. Each glyph is 7 rows of 5 cells; '#' is ink.
const FONT: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".####", "#....", "#....", "#....", "#....", "#....", ".####"],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".####", "#....", "#....", "#.###", "#...#", "#...#", ".###."],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "##.##", "#...#"],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "...#.", "..#..", "..#..", "..#.."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
  ".": [".....", ".....", ".....", ".....", ".....", "..#..", "..#.."],
  ",": [".....", ".....", ".....", ".....", ".....", "..#..", ".#..."],
  ":": [".....", "..#..", ".....", ".....", ".....", "..#..", "....."],
  ";": [".....", "..#..", ".....", ".....", "..#..", "..#..", ".#..."],
  "'": ["..#..", "..#..", ".#...", ".....", ".....", ".....", "....."],
  "-": [".....", ".....", ".....", "#####", ".....", ".....", "....."],
  "(": ["...#.", "..#..", ".#...", ".#...", ".#...", "..#..", "...#."],
  ")": [".#...", "..#..", "...#.", "...#.", "...#.", "..#..", ".#..."],
  "/": ["....#", "....#", "...#.", "...#.", "..#..", ".#...", "#...."],
  "%": ["#...#", "#..#.", "...#.", "..#..", ".#...", "#..#.", "#...#"],
  "&": [".###.", "#...#", "#...#", ".#...", "#.#.#", "#..#.", ".##.#"],
  "+": [".....", "..#..", "..#..", "#####", "..#..", "..#..", "....."],
  "=": [".....", ".....", ".....", "#####", ".....", "#####", "....."],
  "?": [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."],
  "!": ["..#..", "..#..", "..#..", "..#..", "..#..", ".....", "..#.."],
  $: ["..#..", ".####", "#.#..", ".###.", "..#.#", "####.", "..#.."],
};

const BLACK: [number, number, number] = [20, 20, 20];
const RED: [number, number, number] = [150, 20, 20];
const GREY: [number, number, number] = [120, 120, 120];
const LIGHT: [number, number, number] = [235, 235, 235];

const buf = new Uint8Array(W * H * 3);
for (let i = 0; i < buf.length; i += 3) {
  buf[i] = 252; buf[i + 1] = 250; buf[i + 2] = 244;
}

function px(x: number, y: number, c: [number, number, number]): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 3;
  buf[o] = c[0]; buf[o + 1] = c[1]; buf[o + 2] = c[2];
}

function rect(x: number, y: number, w: number, h: number, c: [number, number, number]): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) px(xx, yy, c);
  }
}

function hline(x: number, y: number, w: number, t: number, c: [number, number, number]): void {
  rect(x, y, w, t, c);
}

function textWidth(s: string, scale: number): number {
  return s.length * 6 * scale - scale;
}

function drawText(s: string, x: number, y: number, scale: number, c: [number, number, number]): void {
  const up = s.toUpperCase();
  for (let i = 0; i < up.length; i++) {
    const g = FONT[up[i]] || FONT["?"];
    const ox = x + i * 6 * scale;
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (g[r][col] === "#") rect(ox + col * scale, y + r * scale, scale, scale, c);
      }
    }
  }
}

function centered(s: string, y: number, scale: number, c: [number, number, number]): void {
  drawText(s, Math.floor((W - textWidth(s, scale)) / 2), y, scale, c);
}

// Wrap text to lines that fit maxW pixels at the given scale.
function wrap(s: string, maxW: number, scale: number): string[] {
  const words = s.toUpperCase().split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur ? cur + " " + w : w;
    if (textWidth(trial, scale) <= maxW || !cur) cur = trial;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
}

// Draw wrapped text inside a box; returns the y just below the last line.
function block(s: string, x: number, y: number, maxW: number, scale: number, c: [number, number, number], gap: number): number {
  const lines = wrap(s, maxW, scale);
  for (const ln of lines) {
    drawText(ln, x, y, scale, c);
    y += 7 * scale + gap;
  }
  return y;
}

function kicker(s: string, x: number, y: number): number {
  drawText(s, x, y, 2, RED);
  return y + 7 * 2 + 6;
}

function sourceLine(s: string, x: number, y: number): number {
  drawText("SOURCE: " + s, x, y, 1, GREY);
  return y + 7 + 4;
}

function storyBox(x: number, y: number, w: number, h: number): void {
  rect(x, y, w, 1, BLACK);
  rect(x, y + h - 1, w, 1, BLACK);
}

// --- PNG encoding (hand-built, deterministic) ---
const CRC_TABLE: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}
function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
function encodePNG(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    Buffer.from(buf.buffer, y * W * 3, W * 3).copy(raw, y * (1 + W * 3) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function main(): void {
  // Frame.
  rect(10, 10, W - 20, 3, BLACK);
  rect(10, H - 13, W - 20, 3, BLACK);
  rect(10, 10, 3, H - 20, BLACK);
  rect(W - 13, 10, 3, H - 20, BLACK);

  // Masthead.
  centered("THE WORLD", 34, 9, BLACK);
  hline(48, 118, W - 96, 3, BLACK);
  centered("SATURDAY 5 DECEMBER 2026", 134, 4, RED);
  hline(48, 176, W - 96, 2, BLACK);
  centered("SIX STORIES FROM AROUND THE WORLD - ONE DAY IN FULL", 190, 2, GREY);

  // Lead story: Sarov blast (full width).
  let y = kicker("RUSSIA  -  LEAD STORY", 48, 222);
  y = block("BLAST AT NUCLEAR CENTRE IN SAROV KILLS FIVE", 48, y, W - 96, 4, BLACK, 6);
  y = block(
    "AN EXPLOSION IN A CONVENTIONAL MUNITIONS AREA AT THE RFNC-VNIIEF NUCLEAR CENTRE IN SAROV, RUSSIA, HAS KILLED FIVE PEOPLE. OFFICIALS SAY THERE IS NO THREAT TO THE ENVIRONMENT.",
    48, y + 4, W - 96, 2, BLACK, 4);
  y = sourceLine("BBC - 76 OUTLETS REPORTING", 48, y + 2);

  // Second row: two stories side by side.
  const row2 = 470;
  hline(48, row2 - 14, W - 96, 2, BLACK);
  // Bitcoin, left column.
  let ly = kicker("MARKETS", 48, row2);
  ly = block("BITCOIN FALLS BELOW $50,000, LOWEST IN TWO YEARS", 48, ly, 440, 3, BLACK, 5);
  ly = block(
    "THE CRYPTOCURRENCY SLID BELOW $50,000 FOR THE FIRST TIME IN TWO YEARS AS WORRIES ABOUT ENCRYPTION SECURITY SPREAD. THE CRYPTO FEAR GAUGE HIT A RECORD LOW.",
    48, ly + 4, 440, 2, BLACK, 4);
  ly = sourceLine("WSJ - BBC", 48, ly + 2);
  // Mauritania, right column.
  let ry = kicker("MIGRATION", 536, row2);
  ry = block("MIGRANT BOAT SINKS OFF MAURITANIA; UP TO 224 FEARED DEAD", 536, ry, 440, 3, BLACK, 5);
  ry = block(
    "A BOAT CARRYING BETWEEN 314 AND 395 PEOPLE FROM BARGNY, SENEGAL, SANK NEAR NOUADHIBOU. RESCUE TEAMS ARE SEARCHING FOR SURVIVORS.",
    536, ry + 4, 440, 2, BLACK, 4);
  ry = sourceLine("36 OUTLETS REPORTING", 536, ry + 2);

  // Third row: three stories side by side.
  const row3 = 700;
  hline(48, row3 - 14, W - 96, 2, BLACK);
  // Haiti, left column.
  let hy = kicker("HAITI", 48, row3);
  hy = block("HAITIAN FORCES RETAKE GROUND FROM GANGS", 48, hy, 288, 3, BLACK, 5);
  hy = block(
    "TROOPS RETOOK A POWER PLANT AND THE COAST GUARD HEADQUARTERS ON THE EDGE OF PORT-AU-PRINCE FROM ARMED GANGS.",
    48, hy + 4, 288, 2, BLACK, 4);
  hy = sourceLine("AP", 48, hy + 2);
  // India, middle column.
  let iy = kicker("INDIA", 368, row3);
  iy = block("INDIA PASSES 33% WOMEN'S RESERVATION BILL", 368, iy, 288, 3, BLACK, 5);
  iy = block(
    "PARLIAMENT APPROVED THE BILL RESERVING A THIRD OF SEATS FOR WOMEN, ALONGSIDE DELIMITATION MEASURES.",
    368, iy + 4, 288, 2, BLACK, 4);
  iy = sourceLine("RAJYA SABHA", 368, iy + 2);
  // Lagarde, right column.
  let gy = kicker("ECONOMY", 688, row3);
  gy = block("LAGARDE CHOSEN TO LEAD WORLD ECONOMIC FORUM", 688, gy, 288, 3, BLACK, 5);
  gy = block(
    "ECB PRESIDENT CHRISTINE LAGARDE WAS CHOSEN UNANIMOUSLY BY THE WORLD ECONOMIC FORUM BOARD OF TRUSTEES.",
    688, gy + 4, 288, 2, BLACK, 4);
  gy = sourceLine("31 OUTLETS REPORTING", 688, gy + 2);

  // Footer: the day, named again, and the sources.
  hline(48, 968, W - 96, 2, BLACK);
  centered("THE WORLD  -  SATURDAY 5 DECEMBER 2026", 982, 1, GREY);

  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "entry.png"), encodePNG());
}

main();
