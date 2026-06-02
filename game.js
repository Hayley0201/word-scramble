#!/usr/bin/env node
"use strict";

const readline = require("readline");
const fs = require("fs");
const path = require("path");

// ── Colour helpers ────────────────────────────────────────────────────────────
const C = {
  reset:  "\x1b[0m",
  bold:   "\x1b[1m",
  dim:    "\x1b[2m",
  red:    "\x1b[31m",
  green:  "\x1b[32m",
  yellow: "\x1b[33m",
  cyan:   "\x1b[36m",
  magenta:"\x1b[35m",
  white:  "\x1b[97m",
};
const paint = (color, str) => `${color}${str}${C.reset}`;

// ── Word list (categorised, with hints) ──────────────────────────────────────
const WORDS = [
  // animals
  { word: "elephant",  hint: "largest land animal" },
  { word: "dolphin",   hint: "smart ocean mammal" },
  { word: "penguin",   hint: "flightless bird from Antarctica" },
  { word: "giraffe",   hint: "tallest animal on land" },
  { word: "crocodile", hint: "ancient reptile with powerful jaws" },
  { word: "cheetah",   hint: "fastest land animal" },
  { word: "octopus",   hint: "eight-armed sea creature" },
  { word: "kangaroo",  hint: "Australian marsupial with a pouch" },
  // food
  { word: "avocado",   hint: "green fruit used in guacamole" },
  { word: "broccoli",  hint: "green tree-shaped vegetable" },
  { word: "spaghetti", hint: "long thin Italian pasta" },
  { word: "chocolate", hint: "sweet treat made from cacao" },
  { word: "pineapple", hint: "tropical fruit on controversial pizzas" },
  { word: "blueberry", hint: "small round antioxidant-rich berry" },
  // places / things
  { word: "volcano",   hint: "mountain that can erupt" },
  { word: "pyramid",   hint: "ancient Egyptian monument" },
  { word: "library",   hint: "where books live" },
  { word: "rainbow",   hint: "colourful arc after rain" },
  { word: "compass",   hint: "navigation tool pointing north" },
  { word: "lantern",   hint: "portable light source" },
  { word: "blanket",   hint: "keeps you warm in bed" },
  { word: "balloon",   hint: "filled with air or helium" },
  // science / tech
  { word: "gravity",   hint: "force pulling things downward" },
  { word: "electron",  hint: "tiny negative-charge particle" },
  { word: "molecule",  hint: "two or more atoms bonded together" },
  { word: "galaxy",    hint: "billions of stars in space" },
  { word: "keyboard",  hint: "you type on this" },
  { word: "monitor",   hint: "screen you look at while computing" },
];

// ── Leaderboard ───────────────────────────────────────────────────────────────
const LB_FILE = path.join(__dirname, "leaderboard.json");

function loadLeaderboard() {
  try { return JSON.parse(fs.readFileSync(LB_FILE, "utf8")); } catch { return []; }
}

function saveLeaderboard(lb) {
  fs.writeFileSync(LB_FILE, JSON.stringify(lb, null, 2));
}

function addScore(name, score, streak) {
  const lb = loadLeaderboard();
  lb.push({ name, score, streak, date: new Date().toLocaleDateString() });
  lb.sort((a, b) => b.score - a.score);
  saveLeaderboard(lb.slice(0, 10));
}

function showLeaderboard() {
  const lb = loadLeaderboard();
  console.log("\n" + paint(C.cyan + C.bold, "═══════════ 🏆  LEADERBOARD  🏆 ═══════════"));
  if (!lb.length) { console.log(paint(C.dim, "  No scores yet — be the first!\n")); return; }
  lb.forEach((e, i) => {
    const medal = ["🥇","🥈","🥉"][i] ?? `${i+1}.`;
    const streak = e.streak > 1 ? paint(C.yellow, ` 🔥×${e.streak}`) : "";
    console.log(`  ${medal} ${paint(C.white + C.bold, e.name.padEnd(12))} ${paint(C.green, String(e.score).padStart(4)+" pts")}${streak}  ${paint(C.dim, e.date)}`);
  });
  console.log();
}

// ── Scramble ──────────────────────────────────────────────────────────────────
function scramble(word) {
  const arr = word.split("");
  // keep shuffling until it's different from the original
  let out;
  let attempts = 0;
  do {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    out = arr.join("");
    attempts++;
  } while (out === word && attempts < 50);
  return out;
}

// ── Game state ────────────────────────────────────────────────────────────────
const ROUND_COUNT   = 7;
const BASE_POINTS   = 100;
const TIME_BONUS    = 3;   // points per second remaining
const HINT_PENALTY  = 30;
const SKIP_PENALTY  = 20;
const TIME_LIMIT    = 20;  // seconds per round

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q) => new Promise(resolve => rl.question(q, resolve));

  console.clear();
  console.log(paint(C.cyan + C.bold, `
  ╔══════════════════════════════════════╗
  ║     W O R D   S C R A M B L E       ║
  ║        unscramble to win!            ║
  ╚══════════════════════════════════════╝`));
  console.log(paint(C.dim, `  Commands while playing: [hint] [skip] [quit]\n`));

  showLeaderboard();

  const name = (await ask(paint(C.yellow, "  Enter your name: "))).trim() || "Anonymous";
  const difficulty = (await ask(paint(C.yellow, "  Difficulty? [1] Easy  [2] Medium  [3] Hard (default 2): "))).trim();
  const diff = difficulty === "1" ? 1 : difficulty === "3" ? 3 : 2;

  // filter by word length based on difficulty
  const minLen = [0, 4, 6, 8][diff];
  const maxLen = [0, 6, 8, 99][diff];
  const pool = WORDS.filter(w => w.word.length >= minLen && w.word.length <= maxLen);

  // pick ROUND_COUNT unique words
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const rounds = shuffled.slice(0, Math.min(ROUND_COUNT, shuffled.length));

  let totalScore  = 0;
  let bestStreak  = 0;
  let curStreak   = 0;
  let roundNum    = 0;

  for (const { word, hint } of rounds) {
    roundNum++;
    const scrambled = scramble(word);
    let hintUsed    = false;
    let startTime   = Date.now();
    let answered    = false;
    let skipped     = false;

    console.log("\n" + paint(C.cyan, `─────────────────────────────────────────`));
    console.log(paint(C.bold, `  Round ${roundNum}/${rounds.length}`) +
      paint(C.dim, `   Score: ${totalScore}`) +
      (curStreak > 1 ? paint(C.yellow, `   🔥 Streak ×${curStreak}`) : ""));
    console.log(paint(C.magenta + C.bold, `\n  Scrambled: `) +
      paint(C.white + C.bold, scrambled.toUpperCase()));
    console.log(paint(C.dim, `  (${word.length} letters)   ⏱  ${TIME_LIMIT}s\n`));

    while (!answered && !skipped) {
      const elapsed = (Date.now() - startTime) / 1000;
      const remaining = Math.max(0, TIME_LIMIT - elapsed);

      if (remaining <= 0) {
        console.log(paint(C.red, `\n  ⏰ Time's up! The word was: `) + paint(C.bold, word));
        curStreak = 0;
        answered = true;
        break;
      }

      const timeStr = paint(remaining < 6 ? C.red : C.dim, `[${Math.ceil(remaining)}s] `);
      const raw = await Promise.race([
        ask(`  ${timeStr}Your answer: `),
        new Promise(resolve => setTimeout(() => resolve("__timeout__"), (remaining * 1000) + 100)),
      ]);

      const guess = raw.trim().toLowerCase();

      if (guess === "__timeout__" || (Date.now() - startTime) / 1000 >= TIME_LIMIT) {
        console.log(paint(C.red, `\n  ⏰ Time's up! The word was: `) + paint(C.bold, word));
        curStreak = 0;
        answered = true;
        break;
      }

      if (guess === "quit") { rl.close(); process.exit(0); }

      if (guess === "hint") {
        if (!hintUsed) {
          hintUsed = true;
          console.log(paint(C.yellow, `  💡 Hint: ${hint}`) + paint(C.dim, ` (-${HINT_PENALTY} pts)`));
        } else {
          console.log(paint(C.dim, "  You already used your hint!"));
        }
        continue;
      }

      if (guess === "skip") {
        const penalty = Math.min(SKIP_PENALTY, totalScore);
        totalScore = Math.max(0, totalScore - penalty);
        console.log(paint(C.dim, `  Skipped. The word was: `) + paint(C.bold, word) +
          paint(C.red, ` (-${penalty} pts)`));
        curStreak = 0;
        skipped = true;
        break;
      }

      if (guess === word) {
        const secsLeft  = Math.max(0, TIME_LIMIT - (Date.now() - startTime) / 1000);
        let pts         = BASE_POINTS + Math.round(secsLeft * TIME_BONUS);
        if (hintUsed)   pts = Math.max(0, pts - HINT_PENALTY);
        curStreak++;
        if (curStreak > bestStreak) bestStreak = curStreak;
        const streakBonus = curStreak > 1 ? Math.round(pts * 0.2 * (curStreak - 1)) : 0;
        pts += streakBonus;
        totalScore += pts;
        answered = true;

        const streakMsg = curStreak > 1 ? paint(C.yellow, ` 🔥 Streak ×${curStreak}! (+${streakBonus} bonus)`) : "";
        console.log(paint(C.green, `  ✓ Correct!`) + paint(C.bold, ` +${pts} pts`) + streakMsg);
      } else {
        console.log(paint(C.red, `  ✗ Nope, try again...`));
      }
    }
  }

  // ── Final summary ─────────────────────────────────────────────────────────
  console.log("\n" + paint(C.cyan + C.bold, "═══════════════════════════════════════════"));
  console.log(paint(C.bold, `  Game over, ${name}!`));
  console.log(`  Final score : ${paint(C.green + C.bold, String(totalScore))} pts`);
  console.log(`  Best streak : ${paint(C.yellow, "🔥 ×" + bestStreak)}`);
  console.log(paint(C.cyan + C.bold, "═══════════════════════════════════════════\n"));

  addScore(name, totalScore, bestStreak);
  showLeaderboard();

  const again = (await ask(paint(C.yellow, "  Play again? [y/n]: "))).trim().toLowerCase();
  rl.close();
  if (again === "y") {
    // restart by spawning a new process
    const { spawn } = require("child_process");
    spawn(process.execPath, [__filename], { stdio: "inherit" }).on("exit", code => process.exit(code));
  } else {
    console.log(paint(C.cyan, "\n  Thanks for playing! 👋\n"));
  }
}

main().catch(err => { console.error(err); process.exit(1); });
