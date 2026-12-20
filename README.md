# Poker Play

Multiplayer 2-card poker with a Poker Now style table, invite codes, X handle invites, daily chips, Google/X login, and Base wallet connect.

## Local development

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

Local test sign-in is available in development so tables can be created before Google/X OAuth credentials are added.

## Login and wallets

- Google login uses `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`
- X login uses `X_CLIENT_ID` and `X_CLIENT_SECRET`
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
2. Set the OAuth environment variables above
3. Add a Postgres `DATABASE_URL` for persistent multiplayer tables
4. Build command: `npm run build`
5. Start the Node server or use the included `/api` routes

Without `DATABASE_URL` on a serverless host, table state will not persist across instances. Local development uses PGlite automatically.
