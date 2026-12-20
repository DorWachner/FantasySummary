import test from "node:test";
import assert from "node:assert/strict";
import { getAverageGames, getPace } from "../js/pace.js";

test("pace levels around an average of 280 games", () => {
  const levels = { 300: "fast", 294: "fast", 293: "bit-fast", 283: "bit-fast", 282: "good", 280: "good", 278: "good", 277: "bit-slow", 267: "bit-slow", 266: "slow", 250: "slow" };
  Object.entries(levels).forEach(([games, level]) => assert.equal(getPace(Number(games), 280).level, level, games));
});

test("no pace before the first game", () => {
  assert.equal(getPace(0, getAverageGames([{ gamesPlayed: 0 }])), null);
  assert.equal(getAverageGames([]), 0);
});
