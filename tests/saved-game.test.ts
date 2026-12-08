import assert from "node:assert/strict";
import { gameStorageKey, validSavedGame, type SavedGame } from "../src/lib/saved-game.ts";

const question = { question: "Test?", answer: "Antwort", imageUrl: "data:image/webp;base64,IMAGE" };
const saved: SavedGame = {
  version: 1,
  board: { quizId: "quiz-3", slot: 3, title: "Testquiz", rows: 5,
    categories: [{ name: "Kategorie", questions: Array.from({ length: 5 }, () => ({ ...question })) }] },
  players: [{ name: "Spieler", color: "#60a5fa", score: 400 }],
  answered: [[true, false, false, false, false]],
  results: { "0:0": { question, category: "Kategorie", value: 400, playerIndex: 0, correct: true } },
  formatRounds: { "0:1": { owner: 0, stage: 2 } },
  stats: [{ mainCorrect: 1, mainWrong: 0, pointsWon: 400, pointsLost: 0, highestScore: 400, biggestGain: 400, biggestLoss: 0, leadershipChanges: 1 }],
  finishedBonuses: [],
  active: { category: 0, question: 1 },
  showStats: false,
  ceremonyPlayed: false,
};

assert.ok(validSavedGame(structuredClone(saved)), "Full round with media, points and active question can be restored");
assert.ok(validSavedGame({ ...saved, active: null }), "Board without open question can be restored");
assert.ok(validSavedGame({ ...saved, board: { ...saved.board, rows: 6, categories: [{ name: "Kategorie", questions: Array.from({ length: 6 }, () => question) }] }, answered: [[true, false, false, false, false, false]] }), "Six-row boards can be restored");
// New saves preserve a manually corrected chooser; old saves still work.
assert.ok(validSavedGame({ ...saved, turnPlayerIndex: 0 }));
const twoPlayers = { ...saved, players: [...saved.players, {name: "Spieler 2", color: "#c084fc", score: 0}], stats: [...saved.stats, {...saved.stats[0]}] };
assert.ok(validSavedGame({ ...twoPlayers, turnPlayerIndex: 1 }));
for (const invalid of [-1, 2, 0.5, NaN, "1", null]) {
  assert.equal(validSavedGame({ ...twoPlayers, turnPlayerIndex: invalid }), false);
}
assert.equal(validSavedGame({ ...saved, version: 2 }), false);
assert.equal(validSavedGame({ ...saved, answered: [[true]] }), false);
assert.equal(validSavedGame({ ...saved, active: { category: 9, question: 0 } }), false);
assert.equal(validSavedGame({ ...saved, stats: [] }), false);
assert.equal(validSavedGame({ ...saved, results: { "0:8": saved.results["0:0"] } }), false);
assert.equal(validSavedGame({ ...saved, players: [{ ...saved.players[0], score: NaN }] }), false);
assert.equal(gameStorageKey(), "legacy:1");
assert.equal(gameStorageKey(undefined, 3), "legacy:3");
assert.equal(new Set([1, 2, 3, 4].map(slot => gameStorageKey(undefined, slot as 1 | 2 | 3 | 4))).size, 4);
assert.equal(gameStorageKey("quiz-a", 1), gameStorageKey("quiz-a", 4));
assert.notEqual(gameStorageKey("quiz-a"), gameStorageKey("quiz-b"));
assert.notEqual(gameStorageKey("quiz-a"), gameStorageKey());
console.log("Saved-game snapshot validation passed");
