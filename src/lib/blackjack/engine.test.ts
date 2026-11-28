import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_RULES,
  UP_ORDER,
  dealerOutcomes,
  evaluateHand,
  evaluateHardTotal,
  rankLabel,
  representativeRanks,
  type Rules,
} from "./engine.ts";

const S17_6: Rules = { ...DEFAULT_RULES };
const H17_6: Rules = { ...DEFAULT_RULES, hitSoft17: true };

/** Wizard of Odds, six decks, stand on soft 17, conditional on no dealer blackjack. */
const WIZARD_S17: Record<number, [number, number, number, number, number, number]> = {
  // rank -> 17, 18, 19, 20, 21, bust
  0: [0.188071, 0.189235, 0.188906, 0.189362, 0.077394, 0.167033],
  1: [0.139656, 0.134389, 0.13002, 0.124019, 0.118413, 0.353504],
  2: [0.134296, 0.130539, 0.125226, 0.120817, 0.114928, 0.374194],
  3: [0.130556, 0.124062, 0.121272, 0.116441, 0.111866, 0.395805],
  4: [0.121843, 0.122437, 0.117575, 0.111793, 0.107945, 0.418406],
  5: [0.165707, 0.106194, 0.106431, 0.101551, 0.097276, 0.422842],
  6: [0.369208, 0.137931, 0.078428, 0.078682, 0.073816, 0.261936],
  7: [0.12894, 0.359955, 0.128723, 0.069219, 0.06947, 0.243693],
  8: [0.12031, 0.117348, 0.351854, 0.120368, 0.060877, 0.229242],
  9: [0.121273, 0.121007, 0.121306, 0.368447, 0.037729, 0.230239],
};

function assertClose(actual: number, expected: number, tol: number, label: string) {
  assert.ok(Math.abs(actual - expected) <= tol, `${label}: got ${actual}, expected ${expected}`);
}

test("six-deck S17 dealer outcomes match Wizard of Odds", () => {
  for (const rank of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
    const got = dealerOutcomes(rank, S17_6);
    const exp = WIZARD_S17[rank];
    const values = [got.p17, got.p18, got.p19, got.p20, got.p21, got.bust];
    const sum = values.reduce((a, b) => a + b, 0);
    assertClose(sum, 1, 1e-9, `sum ${rankLabel(rank)}`);
    values.forEach((value, i) => {
      assertClose(value, exp[i], 1e-5, `${rankLabel(rank)} col ${i}`);
    });
  }
});

test("six-deck H17 dealer ace and six match Wizard of Odds", () => {
  const ace = dealerOutcomes(0, H17_6);
  assertClose(ace.p17, 0.082842, 1e-5, "H17 ace 17");
  assertClose(ace.bust, 0.201281, 1e-5, "H17 ace bust");
  const six = dealerOutcomes(5, H17_6);
  assertClose(six.bust, 0.439259, 1e-5, "H17 six bust");
  const seven = dealerOutcomes(6, H17_6);
  assertClose(seven.bust, 0.261936, 1e-5, "H17 seven bust unchanged");
});

function line(group: "hard" | "soft" | "pair", row: number, rules: Rules): string {
  return UP_ORDER.map((up) =>
    group === "hard"
      ? evaluateHardTotal(row, up, rules).best
      : evaluateHand(representativeRanks(group, row), up, rules).best,
  ).join("");
}

function fallbackLine(group: "hard" | "soft" | "pair", row: number, rules: Rules): string {
  return UP_ORDER.map((up) => evaluateHand(representativeRanks(group, row), up, rules).fallback).join("");
}

test("six-deck S17 DAS basic strategy matches the published chart", () => {
  const hard: Record<number, string> = {
    8: "HHHHHHHHHH",
    9: "HDDDDHHHHH",
    10: "DDDDDDDDHH",
    11: "DDDDDDDDDH",
    12: "HHSSSHHHHH",
    13: "SSSSSHHHHH",
    14: "SSSSSHHHHH",
    15: "SSSSSHHHHH",
    16: "SSSSSHHHHH",
    17: "SSSSSSSSSS",
  };
  const soft: Record<number, string> = {
    13: "HHHDDHHHHH",
    14: "HHHDDHHHHH",
    15: "HHDDDHHHHH",
    16: "HHDDDHHHHH",
    17: "HDDDDHHHHH",
    18: "SDDDDSSHHH",
    19: "SSSSSSSSSS",
    20: "SSSSSSSSSS",
  };
  const pairs: Record<number, string> = {
    1: "PPPPPPHHHH",
    2: "PPPPPPHHHH",
    3: "HHHPPHHHHH",
    4: "DDDDDDDDHH",
    5: "PPPPPHHHHH",
    6: "PPPPPPHHHH",
    7: "PPPPPPPPPP",
    8: "PPPPPSPPSS",
    9: "SSSSSSSSSS",
    0: "PPPPPPPPPP",
  };

  for (const [row, expected] of Object.entries(hard)) {
    const got = line("hard", Number(row), S17_6);
    assert.equal(got, expected, `hard ${row}: ${got}`);
  }
  for (const [row, expected] of Object.entries(soft)) {
    const got = line("soft", Number(row), S17_6);
    assert.equal(got, expected, `soft ${row}: ${got}`);
    if (Number(row) === 18) {
      assert.equal(fallbackLine("soft", 18, S17_6), "SSSSSSSHHH", "soft 18 falls back to stand except vs 9, 10, A");
    }
  }
  for (const [row, expected] of Object.entries(pairs)) {
    const got = line("pair", Number(row), S17_6);
    assert.equal(got, expected, `pair ${rankLabel(Number(row))}: ${got}`);
  }
});

test("rule toggles move the published borderline cells", () => {
  const h17 = { ...S17_6, hitSoft17: true };
  assert.equal(evaluateHand(representativeRanks("hard", 11), 0, h17).best, "D");
  assert.equal(evaluateHand(representativeRanks("soft", 18), 1, h17).best, "D");
  assert.equal(evaluateHand(representativeRanks("soft", 19), 5, h17).best, "D");
  assert.equal(evaluateHand(representativeRanks("soft", 18), 1, S17_6).best, "S");

  const noDas = { ...S17_6, das: false };
  assert.equal(evaluateHand([1, 1], 1, noDas).best, "H", "22 vs 2 without DAS");
  assert.equal(evaluateHand([1, 1], 2, noDas).best, "H", "22 vs 3 without DAS");
  assert.equal(evaluateHand([2, 2], 1, noDas).best, "H", "33 vs 2 without DAS");
  assert.equal(evaluateHand([5, 5], 1, noDas).best, "H", "66 vs 2 without DAS");
  assert.equal(evaluateHand([5, 5], 2, noDas).best, "P", "66 vs 3 without DAS");
  assert.equal(evaluateHand([3, 3], 4, noDas).best, "H", "44 vs 5 without DAS");
  assert.equal(evaluateHand([1, 1], 3, noDas).best, "P", "22 vs 4 still splits");

  const surrender = { ...S17_6, surrender: true };
  for (const up of [8, 9, 0]) {
    const cell = evaluateHand(representativeRanks("hard", 16), up, surrender);
    assert.equal(cell.best, "R", `surrender 16 vs ${rankLabel(up)}`);
    assert.equal(cell.fallback, "H");
  }
  const fifteen = evaluateHand(representativeRanks("hard", 15), 9, surrender);
  assert.equal(fifteen.best, "R");
  assert.equal(fifteen.fallback, "H");
  assert.equal(evaluateHand(representativeRanks("hard", 16), 6, surrender).best, "H");
  assert.equal(evaluateHand([7, 7], 0, surrender).best, "P", "always split 8s under S17");

  const h17s = { ...h17, surrender: true };
  assert.equal(evaluateHand(representativeRanks("hard", 15), 0, h17s).best, "R");
  assert.equal(evaluateHand(representativeRanks("hard", 17), 0, h17s).best, "R");
  assert.equal(evaluateHand(representativeRanks("hard", 17), 0, h17s).fallback, "S");
  assert.equal(evaluateHand([7, 7], 0, h17s).best, "R");
});

test("close decisions have the right sign and sensible magnitude", () => {
  const exactTwelve = evaluateHand([9, 1], 3, S17_6);
  assert.equal(exactTwelve.best, "H", "ten-two vs 4 is a composition hit");
  assert.equal(evaluateHardTotal(12, 3, S17_6).best, "S", "hard 12 vs 4 still stands overall");

  const sixteen = evaluateHand([9, 5], 9, S17_6);
  const stand = sixteen.actions.S!;
  const hit = sixteen.actions.H!;
  assert.ok(hit > stand, `hit ${hit} should beat stand ${stand} on 16 vs 10`);
  assert.ok(stand < -0.5 && stand > -0.6, `stand EV ${stand}`);
  assert.ok(hit - stand < 0.03, `16 vs 10 should be close, gap ${hit - stand}`);

  const eleven = evaluateHand(representativeRanks("hard", 11), 5, S17_6);
  assert.ok(eleven.actions.D! > eleven.actions.H!, "double 11 vs 6 beats hitting");
  assert.ok(eleven.actions.D! > 0.2, `11 vs 6 double EV ${eleven.actions.D}`);

  const tens = evaluateHand([9, 9], 5, S17_6);
  assert.ok(tens.actions.S! > 0.6, `standing on 20 vs 6 should be very good (${tens.actions.S})`);
  assert.ok(tens.actions.S! > tens.actions.P!, "do not split tens");

  const surrendered = evaluateHand(representativeRanks("hard", 16), 9, { ...S17_6, surrender: true });
  assert.equal(surrendered.actions.R, -0.5);
  assert.ok(surrendered.actions.R! > surrendered.actions.H!);

  const soft = evaluateHand([0, 6], 8, S17_6);
  assert.equal(soft.best, "H");
  assert.equal(soft.hitBust, 0, "a soft hand cannot bust on one card");
  assert.ok(soft.actions.H! > soft.actions.S!);
});

test("single-deck S17 DAS matches the well-known exceptions", () => {
  const rules: Rules = { decks: 1, hitSoft17: false, das: true, surrender: false };
  assert.equal(line("hard", 8, rules), "HHHDDHHHHH");
  assert.equal(line("hard", 9, rules), "DDDDDHHHHH");
  assert.equal(line("hard", 11, rules), "DDDDDDDDDD");
  assert.equal(line("soft", 13, rules), "HHDDDHHHHH", "A,2 doubles vs 4");
  assert.equal(line("soft", 17, rules), "DDDDDHHHHH");
  assert.equal(line("soft", 18, rules)[9], "S", "soft 18 vs ace stands in one deck");
  assert.equal(line("soft", 19, rules)[4], "D", "soft 19 vs 6 doubles in one deck");
  assert.equal(evaluateHand([6, 6], 9, rules).best, "S", "pair of 7s vs 10 stands in one deck");
  assert.equal(evaluateHand([6, 6], 7, rules).best, "P", "pair of 7s vs 8 splits in one deck");
  assert.equal(line("pair", 0, rules), "PPPPPPPPPP");
  assert.equal(line("pair", 9, rules), "SSSSSSSSSS");
});
