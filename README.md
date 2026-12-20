# Poker Play

Multiplayer No-Limit Hold'em with a Poker Now style mobile table, invite codes, X handle invites, daily chips, X handle login, and Base wallet connect.

## Local development

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

## Login and wallets

- Type an X handle to create or reopen an account. No Google or X password login is required.
- Logged-in handles are stored in `data/x-handles.txt`
- Optional `SESSION_SECRET` and `APP_ORIGIN`
- After login, each account receives a free Base onchain address
- Players can also connect MetaMask or Coinbase Wallet and switch to Base Mainnet (`8453`)

## Tests and build

```bash
npm test
npm run build
npm start
```

## Deploy to Vercel

1. Import this repository in Vercel
2. Add a Postgres `DATABASE_URL` for persistent multiplayer tables
3. Build command: `npm run build`
4. The build writes the Vercel API function to `api/index.js`

Without `DATABASE_URL` on a serverless host, table state will not persist across instances. Local development uses PGlite automatically.
