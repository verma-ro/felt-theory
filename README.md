# Felt Theory

A blackjack trainer that shows basic strategy and the odds behind it. The chart, the explanations, and the drill all come from a finite-shoe calculation in the browser. There is no server.

The default game is six decks, dealer stands on soft 17, double after split, no surrender, blackjack pays 3 to 2, and the dealer peeks. You can switch decks, hit or stand on soft 17, double-after-split, and late surrender. The chart rebuilds for the rules you pick.

## Run it

```bash
npm install
npm test
npm run dev -- -p 3847
```

Open [http://127.0.0.1:3847](http://127.0.0.1:3847).

## Deploy

Pushes to `main` build the static export and publish it with GitHub Actions to [https://verma-ro.github.io/felt-theory/](https://verma-ro.github.io/felt-theory/). `basePath` and `assetPrefix` are `/felt-theory`, so the pages, assets, and links stay on that subpath. No environment variables.

- **Chart** — hard totals, soft totals, and pairs. Tap a cell for the expected value of each play.
- **Odds** — any hand against any upcard. Stand, hit, double, and split are counted from the shoe, with the dealer’s bust rate and your bust rate if you hit.
- **Drill** — random hands, immediate feedback, and a record stored in this browser. Misses show up again.
- **Table** — play a shoe, with a basic-strategy hint you can turn on.

Hard-total cells are the best play averaged over every two-card way to make that total. A ten and a two against a 4 is the famous near-tie: hitting is a hair better for those exact cards, and the chart still says stand because the other hard 12s want to stand. The odds lab shows that difference.

`npm test` checks dealer final totals against the Wizard of Odds six-deck tables and checks the strategy chart against the published six-deck, rule-variation, and single-deck plays.
