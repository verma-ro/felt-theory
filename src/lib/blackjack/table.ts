import { scoreRanks, type Rules } from "./engine";

export type Suit = "s" | "h" | "d" | "c";

export interface TableCard {
  id: string;
  rank: number;
  face: string;
  suit: Suit;
}

export interface TableHand {
  cards: TableCard[];
  bet: number;
  stood: boolean;
  doubled: boolean;
  surrendered: boolean;
  fromAces: boolean;
}

export type Phase = "betting" | "acting" | "done";

export interface TableState {
  shoe: TableCard[];
  dealer: TableCard[];
  hands: TableHand[];
  active: number;
  phase: Phase;
  bankroll: number;
  bet: number;
  message: string;
  holeHidden: boolean;
}

const FACES: { face: string; rank: number }[] = [
  { face: "A", rank: 0 },
  { face: "2", rank: 1 },
  { face: "3", rank: 2 },
  { face: "4", rank: 3 },
  { face: "5", rank: 4 },
  { face: "6", rank: 5 },
  { face: "7", rank: 6 },
  { face: "8", rank: 7 },
  { face: "9", rank: 8 },
  { face: "10", rank: 9 },
  { face: "J", rank: 9 },
  { face: "Q", rank: 9 },
  { face: "K", rank: 9 },
];

const SUITS: Suit[] = ["s", "h", "d", "c"];

export function freshShoe(decks: number): TableCard[] {
  const cards: TableCard[] = [];
  for (let deck = 0; deck < decks; deck++) {
    for (const suit of SUITS) {
      for (const face of FACES) {
        cards.push({
          id: `${deck}-${suit}-${face}-${cards.length}`,
          rank: face.rank,
          face: face.face,
          suit,
        });
      }
    }
  }
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function createTable(rules: Rules, bankroll = 1000): TableState {
  return {
    shoe: freshShoe(rules.decks),
    dealer: [],
    hands: [],
    active: 0,
    phase: "betting",
    bankroll,
    bet: Math.min(25, bankroll),
    message: "Place a bet. The shoe uses the same rules as the chart.",
    holeHidden: true,
  };
}

function draw(state: TableState, rules: Rules): TableCard {
  if (state.shoe.length === 0) state.shoe = freshShoe(rules.decks);
  const card = state.shoe.pop();
  if (!card) throw new Error("Shoe empty");
  return card;
}

function handScore(hand: TableHand) {
  return scoreRanks(hand.cards.map((card) => card.rank));
}

function dealerScore(cards: TableCard[]) {
  return scoreRanks(cards.map((card) => card.rank));
}

function isBlackjack(cards: TableCard[]): boolean {
  return cards.length === 2 && scoreRanks(cards.map((card) => card.rank)).blackjack;
}

export function setBet(state: TableState, bet: number): TableState {
  if (state.phase !== "betting") return state;
  const next = Math.max(10, Math.min(bet, state.bankroll, 500));
  return { ...state, bet: next };
}

export function deal(state: TableState, rules: Rules): TableState {
  if (state.phase !== "betting") return state;
  if (state.bankroll < 10) {
    return { ...state, message: "The rack is empty. Rebuy to deal another shoe." };
  }
  const bet = Math.min(state.bet, state.bankroll);
  const next: TableState = {
    ...state,
    shoe: state.shoe.length < Math.max(52, rules.decks * 52 * 0.25) ? freshShoe(rules.decks) : state.shoe.slice(),
    dealer: [],
    hands: [],
    bet,
    bankroll: state.bankroll - bet,
    holeHidden: true,
    phase: "acting",
    active: 0,
    message: "",
  };
  const player = [draw(next, rules), draw(next, rules)];
  const dealer = [draw(next, rules), draw(next, rules)];
  next.dealer = dealer;
  next.hands = [{ cards: player, bet, stood: false, doubled: false, surrendered: false, fromAces: false }];

  const playerBj = isBlackjack(player);
  const dealerBj = isBlackjack(dealer);
  if (playerBj || dealerBj) {
    next.holeHidden = false;
    next.phase = "done";
    if (playerBj && dealerBj) {
      next.bankroll += bet;
      next.message = "Both blackjacks. Push.";
    } else if (playerBj) {
      next.bankroll += bet + bet * 1.5;
      next.message = "Blackjack. Paid 3 to 2.";
    } else {
      next.message = "Dealer blackjack. The hand is over before you act.";
    }
  }
  return next;
}

function settle(state: TableState, rules: Rules): TableState {
  const next: TableState = { ...state, holeHidden: false, shoe: state.shoe.slice(), dealer: state.dealer.slice(), hands: state.hands.map((hand) => ({ ...hand, cards: hand.cards.slice() })) };
  const live = next.hands.some((hand) => !hand.surrendered && !handScore(hand).bust);
  if (live) {
    let dealer = dealerScore(next.dealer);
    while (dealer.total < 17 || (rules.hitSoft17 && dealer.soft && dealer.total === 17)) {
      next.dealer.push(draw(next, rules));
      dealer = dealerScore(next.dealer);
    }
  }
  const dealerFinal = dealerScore(next.dealer);
  let won = 0;
  let lost = 0;
  let pushed = 0;
  for (const hand of next.hands) {
    if (hand.surrendered) {
      next.bankroll += hand.bet / 2;
      lost += 1;
      continue;
    }
    const player = handScore(hand);
    if (player.bust) {
      lost += 1;
      continue;
    }
    const natural = isBlackjack(hand.cards) && !hand.doubled && next.hands.length === 1;
    if (dealerFinal.bust || player.total > dealerFinal.total) {
      const profit = natural ? hand.bet * 1.5 : hand.bet;
      next.bankroll += hand.bet + profit;
      won += 1;
    } else if (player.total === dealerFinal.total) {
      next.bankroll += hand.bet;
      pushed += 1;
    } else {
      lost += 1;
    }
  }
  const bits = [];
  if (won) bits.push(won === 1 ? "won" : `won ${won}`);
  if (pushed) bits.push("pushed");
  if (lost) bits.push(lost === 1 && !won && !pushed ? "lost" : `lost ${lost}`);
  const dealerText = dealerFinal.bust ? "Dealer busts." : `Dealer has ${dealerFinal.total}.`;
  next.phase = "done";
  next.message = `${dealerText} You ${bits.join(", ") || "finished the hand"}.`;
  return next;
}

function advance(state: TableState, rules: Rules): TableState {
  const nextIndex = state.hands.findIndex((hand, index) => index > state.active && !hand.stood && !hand.surrendered && !handScore(hand).bust);
  if (nextIndex >= 0) return { ...state, active: nextIndex };
  return settle(state, rules);
}

export function hit(state: TableState, rules: Rules): TableState {
  if (state.phase !== "acting") return state;
  const next: TableState = {
    ...state,
    shoe: state.shoe.slice(),
    hands: state.hands.map((hand) => ({ ...hand, cards: hand.cards.slice() })),
  };
  const hand = next.hands[next.active];
  if (!hand || hand.fromAces || hand.stood) return state;
  hand.cards.push(draw(next, rules));
  const scored = handScore(hand);
  if (scored.bust) {
    hand.stood = true;
    next.message = `Hand ${next.active + 1} busts with ${scored.total}.`;
    return advance(next, rules);
  }
  if (hand.doubled || hand.fromAces) {
    hand.stood = true;
    return advance(next, rules);
  }
  next.message = `${scored.soft ? "Soft" : "Hard"} ${scored.total}.`;
  return next;
}

export function stand(state: TableState, rules: Rules): TableState {
  if (state.phase !== "acting") return state;
  const hands = state.hands.map((hand) => ({ ...hand, cards: hand.cards.slice() }));
  hands[state.active].stood = true;
  return advance({ ...state, hands }, rules);
}

export function doubleDown(state: TableState, rules: Rules): TableState {
  if (state.phase !== "acting") return state;
  const hand = state.hands[state.active];
  if (!hand || hand.cards.length !== 2 || hand.fromAces || state.bankroll < hand.bet) return state;
  const next: TableState = {
    ...state,
    bankroll: state.bankroll - hand.bet,
    shoe: state.shoe.slice(),
    hands: state.hands.map((item) => ({ ...item, cards: item.cards.slice() })),
  };
  const target = next.hands[next.active];
  target.bet += hand.bet;
  target.doubled = true;
  target.cards.push(draw(next, rules));
  target.stood = true;
  const scored = handScore(target);
  next.message = scored.bust ? "Doubled and busted." : `Doubled to ${scored.soft ? "soft" : "hard"} ${scored.total}.`;
  return advance(next, rules);
}

export function split(state: TableState, rules: Rules): TableState {
  if (state.phase !== "acting") return state;
  const hand = state.hands[state.active];
  if (!hand || hand.cards.length !== 2 || hand.cards[0].rank !== hand.cards[1].rank) return state;
  if (state.hands.length >= 4 || state.bankroll < hand.bet) return state;
  if (hand.fromAces) return state;
  const aces = hand.cards[0].rank === 0;
  const next: TableState = {
    ...state,
    bankroll: state.bankroll - hand.bet,
    shoe: state.shoe.slice(),
    hands: state.hands.map((item) => ({ ...item, cards: item.cards.slice() })),
  };
  const leftCard = next.hands[next.active].cards[0];
  const rightCard = next.hands[next.active].cards[1];
  const left: TableHand = {
    cards: [leftCard, draw(next, rules)],
    bet: hand.bet,
    stood: aces,
    doubled: false,
    surrendered: false,
    fromAces: aces,
  };
  const right: TableHand = {
    cards: [rightCard],
    bet: hand.bet,
    stood: false,
    doubled: false,
    surrendered: false,
    fromAces: aces,
  };
  right.cards.push(draw(next, rules));
  if (aces || handScore(left).total >= 21) left.stood = true;
  if (aces || handScore(right).total >= 21) right.stood = true;
  next.hands.splice(next.active, 1, left, right);
  next.message = aces ? "Split aces. Each hand gets one card." : "Split. Play the first hand out.";
  if (left.stood && right.stood) return settle(next, rules);
  if (left.stood) return advance(next, rules);
  return next;
}

export function surrender(state: TableState): TableState {
  if (state.phase !== "acting") return state;
  const hand = state.hands[state.active];
  if (!hand || hand.cards.length !== 2 || state.hands.length > 1) return state;
  const hands = state.hands.map((item) => ({ ...item, cards: item.cards.slice() }));
  hands[state.active].surrendered = true;
  hands[state.active].stood = true;
  const next = { ...state, hands, bankroll: state.bankroll + hand.bet / 2, holeHidden: false };
  next.phase = "done";
  next.message = "Surrendered. Half the bet comes back.";
  return next;
}

export function rebuy(rules: Rules): TableState {
  return { ...createTable(rules, 1000), message: "Fresh $1,000. The shoe follows the chart rules." };
}

export function canDouble(state: TableState, rules: Rules): boolean {
  if (state.phase !== "acting") return false;
  const hand = state.hands[state.active];
  if (!hand || hand.cards.length !== 2 || hand.fromAces) return false;
  if (state.bankroll < hand.bet) return false;
  if (state.hands.length > 1 && !rules.das) return false;
  return true;
}

export function canSplit(state: TableState): boolean {
  if (state.phase !== "acting") return false;
  const hand = state.hands[state.active];
  if (!hand || hand.cards.length !== 2 || hand.fromAces) return false;
  if (hand.cards[0].rank !== hand.cards[1].rank) return false;
  if (state.hands.length >= 4 || state.bankroll < hand.bet) return false;
  return true;
}

export function canSurrender(state: TableState, rules: Rules): boolean {
  if (!rules.surrender || state.phase !== "acting") return false;
  const hand = state.hands[state.active];
  return Boolean(hand && hand.cards.length === 2 && state.hands.length === 1);
}

export function cardName(card: TableCard): string {
  const suit = { s: "spades", h: "hearts", d: "diamonds", c: "clubs" }[card.suit];
  const rank = card.face === "A" ? "ace" : card.face === "K" ? "king" : card.face === "Q" ? "queen" : card.face === "J" ? "jack" : card.face;
  return `${rank} of ${suit}`;
}
