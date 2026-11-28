import { ACTION_NAME, money, pct, upLabel } from "./format";
import { rankLabel, type ActionCode, type HandEvaluation } from "./engine";

function bestEv(ev: HandEvaluation): { code: ActionCode; value: number } {
  let code: ActionCode = ev.best;
  let value = ev.actions[ev.best] ?? 0;
  if (ev.actions[code] === undefined) {
    code = "S";
    value = ev.actions.S ?? 0;
  }
  return { code, value };
}

function runnerUp(ev: HandEvaluation, best: ActionCode): { code: ActionCode; value: number } | null {
  let code: ActionCode | null = null;
  let value = Number.NEGATIVE_INFINITY;
  for (const candidate of ["S", "H", "D", "P", "R"] as const) {
    if (candidate === best) continue;
    const next = ev.actions[candidate];
    if (next === undefined) continue;
    if (next > value) {
      value = next;
      code = candidate;
    }
  }
  return code ? { code, value } : null;
}

export function explainHand(ranks: number[], up: number, ev: HandEvaluation, chartBest?: ActionCode): string[] {
  if (ev.blackjack) {
    const win = ev.stand.win;
    return [
      `Blackjack pays 3 to 2, so this hand is worth ${money(ev.actions.S ?? 1.5)} per dollar.`,
      up === 0 || up === 9
        ? `The dealer is showing ${upLabel(up)}, so there's a chance they have blackjack too. If they do, you push. You win the 3:2 payout ${pct(win)} of the time.`
        : `The dealer is showing ${upLabel(up)} and cannot have blackjack. You win $1.50 on every dollar.`,
    ];
  }

  const best = bestEv(ev);
  const next = runnerUp(ev, best.code);
  const gap = next ? best.value - next.value : 0;
  const upName = upLabel(up);
  const paragraphs: string[] = [];

  paragraphs.push(
    next
      ? `${ACTION_NAME[best.code]} is worth ${money(best.value)} per dollar already on the table. ${ACTION_NAME[next.code]} is next at ${money(next.value)}, so the edge for the right play is ${money(gap)}.`
      : `${ACTION_NAME[best.code]} is worth ${money(best.value)} per dollar.`,
  );

  paragraphs.push(situationCopy(ranks, up, ev, best.code, upName));

  if (gap > 0 && gap < 0.01 && best.code !== "R") {
    paragraphs.push("This is a close decision. The chart still picks a side, but the two plays are nearly a coin flip in dollars.");
  }

  if (chartBest && chartBest !== best.code) {
    paragraphs.push(
      `Basic strategy still prints ${ACTION_NAME[chartBest]} for every ${ev.soft ? "soft" : "hard"} ${ev.total} against a ${upName}, because that play is best when you average every way to make the total. These exact cards flip it to ${ACTION_NAME[best.code]}.`,
    );
  }

  return paragraphs;
}

function situationCopy(ranks: number[], up: number, ev: HandEvaluation, best: ActionCode, upName: string): string {
  const bust = ev.dealer.bust;
  const { total, soft, pairRank } = ev;
  const weak = up >= 1 && up <= 5;

  if (best === "R") {
    const alt = ev.fallback;
    return `Both staying and drawing lose more than half a bet. Surrender gives back half your stake and stops the hand, which saves ${money((ev.actions.R ?? -0.5) - (ev.actions[alt] ?? -1))} versus ${ACTION_NAME[alt].toLowerCase()}. The dealer busts only ${pct(bust)} of the time from a ${upName}, so a stiff total has too little to hope for.`;
  }

  if (pairRank === 0 && best === "P") {
    return `A pair of aces is a soft 12, a poor total to play as one hand. Splitting deals each ace its own card. A ten makes 21, paid even money, not 3:2, and you cannot hit again. Two shots at a made hand are worth ${money(ev.actions.P ?? 0)} together.`;
  }

  if (pairRank === 7 && best === "P") {
    return `Two eights make 16, the worst total in the game. Standing wins only when the dealer busts (${pct(bust)} from a ${upName}). Splitting spends a second bet to start two hands from 8, and that loses less than grinding out the 16.`;
  }

  if (pairRank === 9 && best === "S") {
    return `Twenty wins against every dealer total except 21 and ties a dealer 20. You win ${pct(ev.stand.win)} of the time, push ${pct(ev.stand.push)}, and lose ${pct(ev.stand.lose)}. Splitting tens throws that away to start two hands from 10.`;
  }

  if (pairRank !== null && best === "P") {
    const name = rankLabel(pairRank);
    return `Playing the pair as ${soft ? "soft" : "hard"} ${total} is worth ${money(ev.actions.H ?? ev.actions.S ?? 0)}. Splitting starts two hands from ${name}, and with the dealer showing ${upName} those two hands together are worth ${money(ev.actions.P ?? 0)}. You do put out a second bet.`;
  }

  if (pairRank !== null && best !== "P") {
    return `Splitting is legal and worth ${money(ev.actions.P ?? 0)}, which is worse than ${ACTION_NAME[best].toLowerCase()}. Treat the hand as ${soft ? "soft" : "hard"} ${total}. The dealer busts ${pct(bust)} of the time from a ${upName}.`;
  }

  if (best === "D") {
    const doubled = ev.double;
    const win = doubled ? ` You win the doubled stake ${pct(doubled.win)} of the time, push ${pct(doubled.push)}, and lose it ${pct(doubled.lose)}.` : "";
    return `Doubling takes one card and puts a second dollar beside the first. The dealer showing ${upName} busts ${pct(bust)} of the time.${win} Hitting keeps the option to draw again, but that option is worth less (${money(ev.actions.H ?? 0)}) than committing the extra bet.`;
  }

  if (soft && best === "H") {
    return `Soft ${total} counts an ace as 11, so one more card cannot bust you. If the total would pass 21, the ace turns back into a one. Against a ${upName}, which busts ${pct(bust)} of the time, drawing is free of the usual bust risk and is worth ${money(ev.actions.H ?? 0)} versus ${money(ev.actions.S ?? 0)} for standing.`;
  }

  if (soft && best === "S") {
    return `Soft ${total} is already a made hand. Standing wins ${pct(ev.stand.win)} of the time against a ${upName}. Hitting cannot bust on the next card, but it often turns a good total into a stiff one, and that costs more than it saves.`;
  }

  if (!soft && total >= 12 && total <= 16 && best === "S") {
    return `A hard ${total} wins a stand only when the dealer busts. From a ${upName} that happens ${pct(bust)} of the time, so standing is worth ${money(ev.actions.S ?? 0)} — a loser, but the smaller one. Hitting busts ${pct(ev.hitBust)} of the time${weak ? ", and the dealer is already fragile enough that you should not take that risk" : ""}.`;
  }

  if (!soft && total >= 12 && total <= 16 && best === "H") {
    return `Standing on ${total} wins only the ${pct(bust)} of hands where a ${upName} busts, and otherwise loses to 17–21. That is ${money(ev.actions.S ?? 0)}. Hitting busts ${pct(ev.hitBust)} of the time, but the cards that don't bust leave you on 17–21 often enough to beat standing.`;
  }

  if (!soft && total >= 17 && best === "S") {
    return `Hard ${total} is a made hand. You win ${pct(ev.stand.win)}, push ${pct(ev.stand.push)}, and lose ${pct(ev.stand.lose)} against a ${upName}. Drawing again busts ${pct(ev.hitBust)} of the time and gives back more than those busts could ever earn.`;
  }

  if (best === "H") {
    return `The dealer showing ${upName} busts ${pct(bust)} of the time. Hitting this ${total} busts ${pct(ev.hitBust)} of the time on the next card, and the cards that stay in play are worth ${money(ev.actions.H ?? 0)} once you play them correctly afterward.`;
  }

  return `Against a ${upName}, the dealer busts ${pct(bust)} of the time. ${ACTION_NAME[best]} returns ${money(ev.actions[best] ?? 0)} per dollar.`;
}
