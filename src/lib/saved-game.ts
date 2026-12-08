import type { Category, QuestionResult } from "./jeopardy-data";
import type { FormatRound } from "./question-formats";
import type { QuizSlot } from "./quiz-repository";
import type { PlayerStats } from "../components/jeopardy/GameStats";

export interface GameBoard {
  quizId: string;
  slot: QuizSlot;
  title: string;
  rows: 5 | 6;
  categories: Category[];
  bonus?: unknown;
}

export interface SavedGame {
  version: 1;
  board: GameBoard;
  players: { name: string; color: string; score: number }[];
  answered: boolean[][];
  results: Record<string, QuestionResult>;
  formatRounds: Record<string, FormatRound>;
  stats: PlayerStats[];
  finishedBonuses: number[];
  active: { category: number; question: number } | null;
  showStats: boolean;
  ceremonyPlayed: boolean;
  /** Optional for compatibility with existing version-1 saves. */
  turnPlayerIndex?: number;
}

// Each fixed quiz and each custom quiz URL has its own independent save.
export function gameStorageKey(customId?: string, slot: QuizSlot = 1) {
  return customId ? "custom:" + customId : "legacy:" + slot;
}

export const FIXED_QUIZ_SLOTS = [1, 2, 3, 4] as const;

const DB = "nowotnick-quiz-games";
const STORE = "games";
let dbPromise: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); dbPromise = undefined; };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch(error => { dbPromise = undefined; throw error; });
  return dbPromise;
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function validSavedGame(value: unknown): value is SavedGame {
  if (!record(value) || value.version !== 1 || !record(value.board)) return false;
  const board = value.board;
  if (typeof board.quizId !== "string" || typeof board.title !== "string" ||
      ![1, 2, 3, 4].includes(board.slot as number) || (board.rows !== 5 && board.rows !== 6) ||
      !Array.isArray(board.categories) || board.categories.length < 1 || board.categories.length > 10) return false;
  const rows = board.rows;
  const count = board.categories.length;
  if (!board.categories.every(c => record(c) && typeof c.name === "string" &&
      Array.isArray(c.questions) && c.questions.length >= rows &&
      c.questions.every(q => record(q) && typeof q.question === "string" && typeof q.answer === "string"))) return false;
  if (!Array.isArray(value.players) || value.players.length < 1 || value.players.length > 6 ||
      !value.players.every(p => record(p) && typeof p.name === "string" && typeof p.color === "string" && finite(p.score))) return false;
  if (value.turnPlayerIndex !== undefined && (!finite(value.turnPlayerIndex) || !Number.isInteger(value.turnPlayerIndex) || value.turnPlayerIndex < 0 || value.turnPlayerIndex >= value.players.length)) return false;
  if (!Array.isArray(value.answered) || value.answered.length !== count ||
      !value.answered.every(r => Array.isArray(r) && r.length === rows && r.every(v => typeof v === "boolean"))) return false;
  const statKeys = ["mainCorrect", "mainWrong", "pointsWon", "pointsLost", "highestScore", "biggestGain", "biggestLoss", "leadershipChanges"];
  if (!Array.isArray(value.stats) || value.stats.length !== value.players.length ||
      !value.stats.every(s => record(s) && statKeys.every(key => finite(s[key])))) return false;
  if (!record(value.results) || !record(value.formatRounds) ||
      !Array.isArray(value.finishedBonuses) || !value.finishedBonuses.every(n => Number.isInteger(n) && n >= 0) ||
      typeof value.showStats !== "boolean" || typeof value.ceremonyPlayed !== "boolean") return false;
  const validKey = (key: string) => {
    if (!/^\d+:\d+$/.test(key)) return false;
    const [category, question] = key.split(":").map(Number);
    return category < count && question < rows;
  };
  if (!Object.entries(value.results).every(([key, result]) => validKey(key) && record(result) &&
      record(result.question) && typeof result.question.question === "string" &&
      typeof result.question.answer === "string" && typeof result.category === "string" &&
      finite(result.value) && typeof result.correct === "boolean")) return false;
  if (!Object.entries(value.formatRounds).every(([key, round]) => validKey(key) && record(round))) return false;
  return value.active === null || (record(value.active) && finite(value.active.category) && finite(value.active.question) &&
    Number.isInteger(value.active.category) && Number.isInteger(value.active.question) &&
    value.active.category >= 0 && value.active.category < count && value.active.question >= 0 && value.active.question < rows);
}

// Upgrade the former shared save atomically. Never replace a newer per-quiz save.
export async function migrateLegacySavedGame(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, "readwrite");
    const store = transaction.objectStore(STORE);
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("Save migration aborted"));
    transaction.onerror = () => reject(transaction.error ?? new Error("Save migration failed"));
    const old = store.get("legacy");
    old.onsuccess = () => {
      if (old.result === undefined) return;
      if (!validSavedGame(old.result)) { transaction.abort(); return; }
      const saved = old.result;
      const key = gameStorageKey(undefined, saved.board.slot);
      const existing = store.get(key);
      existing.onsuccess = () => {
        if (existing.result === undefined) store.put(saved, key);
        else if (!validSavedGame(existing.result)) { transaction.abort(); return; }
        store.delete("legacy");
      };
    };
  });
}

export async function readSavedGame(key: string): Promise<SavedGame | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, "readonly").objectStore(STORE).get(key);
    request.onsuccess = () => {
      if (request.result === undefined) resolve(null);
      else if (validSavedGame(request.result)) resolve(request.result);
      else reject(new Error("Unsupported or damaged saved game"));
    };
    request.onerror = () => reject(request.error);
  });
}

export async function readQuizSavedGames(customId?: string): Promise<Record<string, SavedGame>> {
  if (!customId) await migrateLegacySavedGame();
  const keys = customId ? [gameStorageKey(customId)] : FIXED_QUIZ_SLOTS.map(slot => gameStorageKey(undefined, slot));
  const entries = await Promise.all(keys.map(async key => [key, await readSavedGame(key)] as const));
  const games: Record<string, SavedGame> = {};
  for (const [key, saved] of entries) {
    if (!saved) continue;
    if (gameStorageKey(customId, saved.board.slot) !== key || (customId && saved.board.quizId !== customId)) {
      throw new Error("Saved game belongs to a different quiz");
    }
    games[key] = saved;
  }
  return games;
}

// IndexedDB handles large embedded question images without the small localStorage
// quota. Each transaction replaces a full snapshot, so no partial score is saved.
async function mutate(key: string, value?: SavedGame): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, "readwrite");
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("Game storage aborted"));
    transaction.onerror = () => reject(transaction.error ?? new Error("Game storage failed"));
    const store = transaction.objectStore(STORE);
    if (value) store.put(value, key);
    else store.delete(key);
  });
}
export function writeSavedGame(key: string, value: SavedGame) {
  return mutate(key, value);
}
export function deleteSavedGame(key: string) {
  return mutate(key);
}
