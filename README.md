# Base 2-Card Poker

A browser-based 2-card poker table themed around the Base Layer 2 ecosystem. Play instantly in Demo / Free Play Mode with virtual Base Chips, or connect MetaMask / Coinbase Wallet and switch to Base Mainnet (`Chain ID 8453`).

No real crypto is wagered. Wallet connection is optional and only used for Base network identity.

## Local development

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Tests and production build

```bash
npm test
npm run build
npm run preview
```

## Deploy to Vercel

1. Push this repository to GitHub.
2. Go to [vercel.com/new](https://vercel.com/new) and import `ericaalexander198-maker/PokerPlay`.
3. Keep the default Vite settings:
   - Framework Preset: **Vite**
   - Build Command: `npm run build`
   - Output Directory: `dist`
4. Deploy. `vercel.json` already rewrites client routes to `index.html`.

You can also deploy from the Vercel CLI:

```bash
npm i -g vercel
vercel
```

## Game notes

- Both seats receive two cards. Your cards flip up after the deal.
- Pair of Aces is the top hand, then lower pairs, then high card with kicker.
- High Card win pays 1× profit, Pair pays 2× profit, Pair of Aces pays 3× profit, Push returns the stake.
- Double Down doubles the stake before showdown. All In stakes the remaining bankroll.
- Balance, stats, and the last 10 hands persist in `localStorage`.
