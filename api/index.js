// server/app.ts
import cookieParser from "cookie-parser";
import express from "express";

// server/accounts.ts
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

// src/game/types.ts
var SUITS = ["hearts", "diamonds", "clubs", "spades"];
var RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

// src/game/cards.ts
var RANK_LABELS = {
  2: "2",
  3: "3",
  4: "4",
  5: "5",
  6: "6",
  7: "7",
  8: "8",
  9: "9",
  10: "10",
  11: "J",
  12: "Q",
  13: "K",
  14: "A"
};
function cardId(rank, suit) {
  return `${RANK_LABELS[rank]}-${suit}`;
}
function createCard(rank, suit) {
  return { id: cardId(rank, suit), rank, suit };
}
function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push(createCard(rank, suit));
    }
  }
  return deck;
}
function shuffleDeck(deck, random = Math.random) {
  const next = [...deck];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const current = next[i];
    const swap = next[j];
    if (current === void 0 || swap === void 0) {
      continue;
    }
    next[i] = swap;
    next[j] = current;
  }
  return next;
}
function cryptoRandom() {
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    return (buffer[0] ?? 0) / 2 ** 32;
  }
  return Math.random();
}

// src/game/evaluate.ts
function rankName(rank) {
  if (rank === 14) return "Aces";
  if (rank === 13) return "Kings";
  if (rank === 12) return "Queens";
  if (rank === 11) return "Jacks";
  return `${RANK_LABELS[rank]}s`;
}
function evaluateHand(cards) {
  if (cards.length !== 2) {
    throw new Error("2-Card Poker hands must contain exactly two cards.");
  }
  const first = cards[0];
  const second = cards[1];
  if (!first || !second) {
    throw new Error("2-Card Poker hands must contain exactly two cards.");
  }
  const high = first.rank >= second.rank ? first.rank : second.rank;
  const kicker = first.rank >= second.rank ? second.rank : first.rank;
  const isPair = first.rank === second.rank;
  if (isPair) {
    return {
      category: "pair",
      isPair: true,
      pairRank: first.rank,
      high,
      kicker,
      label: `Pair of ${rankName(first.rank)}`
    };
  }
  return {
    category: "high-card",
    isPair: false,
    pairRank: null,
    high,
    kicker,
    label: `${RANK_LABELS[high]}-${RANK_LABELS[kicker]} high`
  };
}
function compareHands(player, dealer) {
  if (player.isPair && !dealer.isPair) return "win";
  if (!player.isPair && dealer.isPair) return "loss";
  if (player.isPair && dealer.isPair) {
    const playerPair = player.pairRank ?? 0;
    const dealerPair = dealer.pairRank ?? 0;
    if (playerPair > dealerPair) return "win";
    if (playerPair < dealerPair) return "loss";
    return "push";
  }
  if (player.high > dealer.high) return "win";
  if (player.high < dealer.high) return "loss";
  if (player.kicker > dealer.kicker) return "win";
  if (player.kicker < dealer.kicker) return "loss";
  return "push";
}

// src/game/tableEngine.ts
var TABLE_ANTE = 10;
var TABLE_MIN_RAISE = 10;
var TABLE_MAX_SEATS = 6;
var STARTING_CHIPS = 2500;
var DAILY_CHIPS = 1e3;
function createWaitingTable(players) {
  return {
    status: "waiting",
    pot: 0,
    currentBet: 0,
    toAct: null,
    dealerIndex: 0,
    players,
    deck: [],
    winners: [],
    message: players.length < 2 ? "Waiting for another player" : "Host can deal the next hand",
    handNumber: 0
  };
}
function startHand(state, random = cryptoRandom) {
  const eligible = state.players.filter((player) => player.stack >= TABLE_ANTE);
  if (eligible.length < 2) {
    throw new Error("Need at least two players with enough chips to deal.");
  }
  const players = state.players.map((player) => {
    if (player.stack < TABLE_ANTE) {
      return { ...player, cards: [], folded: true, bet: 0, acted: true };
    }
    return {
      ...player,
      stack: player.stack - TABLE_ANTE,
      cards: [],
      folded: false,
      bet: TABLE_ANTE,
      acted: false
    };
  });
  const deck = shuffleDeck(createDeck(), random);
  let cursor = 0;
  for (const player of players) {
    if (player.folded) continue;
    const first = deck[cursor];
    const second = deck[cursor + 1];
    if (!first || !second) throw new Error("Deck ran out while dealing.");
    player.cards = [first, second];
    cursor += 2;
  }
  const dealerIndex = state.handNumber === 0 ? 0 : (state.dealerIndex + 1) % players.length;
  const next = {
    status: "betting",
    pot: players.reduce((sum, player) => sum + player.bet, 0),
    currentBet: TABLE_ANTE,
    toAct: null,
    dealerIndex,
    players,
    deck: deck.slice(cursor),
    winners: [],
    message: "Hand dealt",
    handNumber: state.handNumber + 1
  };
  next.toAct = nextActiveUserId(next, dealerIndex);
  next.message = `${playerName(next, next.toAct)} to act`;
  return next;
}
function applyAction(state, userId, action, raiseTo) {
  if (state.status !== "betting") throw new Error("No betting round is open.");
  if (state.toAct !== userId) throw new Error("It is not your turn.");
  const players = state.players.map((player) => ({ ...player, cards: [...player.cards] }));
  const actor = players.find((player) => player.userId === userId);
  if (!actor || actor.folded) throw new Error("You are not in this hand.");
  if (action === "fold") {
    actor.folded = true;
    actor.acted = true;
  } else if (action === "check") {
    if (actor.bet !== state.currentBet) throw new Error("You must call or fold.");
    actor.acted = true;
  } else if (action === "call") {
    const need = state.currentBet - actor.bet;
    if (need <= 0) throw new Error("Nothing to call.");
    const paid = Math.min(need, actor.stack);
    actor.stack -= paid;
    actor.bet += paid;
    actor.acted = true;
  } else if (action === "raise") {
    const target = raiseTo ?? state.currentBet + TABLE_MIN_RAISE;
    if (target < state.currentBet + TABLE_MIN_RAISE && actor.stack + actor.bet > state.currentBet) {
      throw new Error(`Minimum raise is ${TABLE_MIN_RAISE}.`);
    }
    const need = target - actor.bet;
    if (need <= 0) throw new Error("Raise must increase the bet.");
    const paid = Math.min(need, actor.stack);
    actor.stack -= paid;
    actor.bet += paid;
    actor.acted = true;
    const nextBet = Math.max(state.currentBet, actor.bet);
    for (const player of players) {
      if (player.userId !== actor.userId && !player.folded) player.acted = false;
    }
    return finishAction({ ...state, players, currentBet: nextBet, pot: potOf(players) }, userId);
  } else {
    throw new Error("Unknown action.");
  }
  return finishAction({ ...state, players, pot: potOf(players) }, userId);
}
function publicTableView(state, viewerId, revealAll) {
  return {
    ...state,
    deck: [],
    players: state.players.map((player) => ({
      ...player,
      cards: revealAll || player.userId === viewerId || state.status === "showdown" ? player.cards : [],
      hidden: !(revealAll || player.userId === viewerId || state.status === "showdown")
    }))
  };
}
function finishAction(state, actorId) {
  const live = state.players.filter((player) => !player.folded);
  if (live.length === 1) {
    return settle(state, live.map((player) => player.userId), `${live[0]?.name ?? "Player"} wins the pot`);
  }
  const matched = live.every((player) => player.acted && (player.bet === state.currentBet || player.stack === 0));
  if (matched) {
    return settleShowdown(state);
  }
  const actorIndex = state.players.findIndex((player) => player.userId === actorId);
  const toAct = nextActiveUserId(state, actorIndex);
  return {
    ...state,
    toAct,
    message: `${playerName(state, toAct)} to act`
  };
}
function settleShowdown(state) {
  const live = state.players.filter((player) => !player.folded && player.cards.length === 2);
  let best = live[0];
  if (!best) return settle(state, [], "Hand ended");
  let winners = [best.userId];
  for (const player of live.slice(1)) {
    const result = compareHands(evaluateHand(player.cards), evaluateHand(best.cards));
    if (result === "win") {
      best = player;
      winners = [player.userId];
    } else if (result === "push") {
      winners.push(player.userId);
    }
  }
  const labels = winners.map((id) => playerName(state, id)).join(", ");
  return settle(state, winners, winners.length > 1 ? `Split pot: ${labels}` : `${labels} wins with ${evaluateHand(best.cards).label}`);
}
function settle(state, winners, message) {
  const players = state.players.map((player) => ({ ...player, cards: [...player.cards], bet: 0 }));
  if (winners.length > 0) {
    const share = Math.floor(state.pot / winners.length);
    let remainder = state.pot - share * winners.length;
    for (const winnerId of winners) {
      const winner = players.find((player) => player.userId === winnerId);
      if (!winner) continue;
      winner.stack += share + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
    }
  }
  return {
    ...state,
    status: "showdown",
    toAct: null,
    players,
    winners,
    message,
    pot: 0
  };
}
function nextActiveUserId(state, fromIndex) {
  const count = state.players.length;
  for (let step = 1; step <= count; step += 1) {
    const player = state.players[(fromIndex + step) % count];
    if (player && !player.folded && (player.stack > 0 || player.bet < state.currentBet || !player.acted)) {
      if (!player.folded) return player.userId;
    }
  }
  return state.players.find((player) => !player.folded)?.userId ?? null;
}
function potOf(players) {
  return players.reduce((sum, player) => sum + player.bet, 0);
}
function playerName(state, userId) {
  return state.players.find((player) => player.userId === userId)?.name ?? "Player";
}

// server/crypto.ts
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
function randomId(bytes = 16) {
  return randomBytes(bytes).toString("hex");
}
function inviteCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(6);
  return Array.from(bytes, (value) => alphabet[value % alphabet.length]).join("");
}
function keyFromSecret(secret) {
  return createHash("sha256").update(secret).digest();
}
function encryptSecret(plain, secret) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFromSecret(secret), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

// server/db.ts
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";
var databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
var cache = globalThis;
async function sql(text, params = []) {
  if (databaseUrl !== "") {
    cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    return (await cache.dbPool.query(text, params)).rows;
  }
  cache.dbLocal ??= startLocal().catch((error) => {
    cache.dbLocal = void 0;
    throw error;
  });
  return (await (await cache.dbLocal).query(text, params)).rows;
}
async function startLocal() {
  const { PGlite } = await import("@electric-sql/pglite");
  const dataDir = process.env.VERCEL ? "/tmp/pokerplay-pglite" : process.env.NODE_ENV === "production" ? void 0 : ".pglite";
  const db = new PGlite(dataDir);
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set((await db.query("select name from schema_migrations")).rows.map((row) => row.name));
    const files = (await readdir("migrations").catch(() => [])).filter((file) => file.endsWith(".sql")).sort();
    for (const file of files.filter((name) => !done.has(name))) {
      const body = await readFile(`migrations/${file}`, "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(body);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => void 0);
    throw error;
  }
}

// server/accounts.ts
function todayStamp(now = /* @__PURE__ */ new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
function sessionSecret() {
  return process.env.SESSION_SECRET?.trim() || "poker-play-local-session-secret";
}
async function upsertUser(input) {
  const existing = await sql(
    "select * from users where provider = $1 and provider_id = $2",
    [input.provider, input.providerId]
  );
  if (existing[0]) {
    await sql("update users set name = $1, handle = $2, avatar_url = $3 where id = $4", [
      input.name,
      input.handle ?? existing[0].handle,
      input.avatarUrl ?? existing[0].avatar_url,
      existing[0].id
    ]);
    return await getUser(existing[0].id) ?? existing[0];
  }
  const id = randomId();
  const privateKey = generatePrivateKey();
  const account = privateKeyToAccount(privateKey);
  await sql(
    `insert into users (id, provider, provider_id, name, handle, avatar_url, chips, wallet_address, wallet_key_enc)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      id,
      input.provider,
      input.providerId,
      input.name,
      input.handle ?? null,
      input.avatarUrl ?? null,
      STARTING_CHIPS,
      account.address,
      encryptSecret(privateKey, sessionSecret())
    ]
  );
  const created = await getUser(id);
  if (!created) throw new Error("Failed to create account.");
  return created;
}
async function getUser(id) {
  const rows = await sql("select * from users where id = $1", [id]);
  return rows[0] ?? null;
}
async function getUserByHandle(handle) {
  const rows = await sql("select * from users where lower(handle) = $1 order by created_at asc limit 1", [handle]);
  return rows[0] ?? null;
}
async function createSession(userId) {
  const id = randomId(24);
  const expires = new Date(Date.now() + 1e3 * 60 * 60 * 24 * 30);
  await sql("insert into sessions (id, user_id, expires_at) values ($1, $2, $3)", [id, userId, expires.toISOString()]);
  return id;
}
async function userFromSession(sessionId) {
  if (!sessionId) return null;
  const rows = await sql(
    "select user_id, expires_at from sessions where id = $1",
    [sessionId]
  );
  const session = rows[0];
  if (!session) return null;
  if (new Date(session.expires_at).getTime() < Date.now()) {
    await sql("delete from sessions where id = $1", [sessionId]);
    return null;
  }
  return getUser(session.user_id);
}
async function claimDailyChips(user) {
  const today = todayStamp();
  if (user.last_claim_date === today) {
    throw new Error("Daily chips already claimed today.");
  }
  await sql("update users set chips = chips + $1, last_claim_date = $2 where id = $3", [DAILY_CHIPS, today, user.id]);
  const updated = await getUser(user.id);
  if (!updated) throw new Error("Account missing after claim.");
  return updated;
}
function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    handle: user.handle,
    avatarUrl: user.avatar_url,
    chips: user.chips,
    lastClaimDate: user.last_claim_date,
    canClaimDaily: user.last_claim_date !== todayStamp(),
    walletAddress: user.wallet_address,
    connectedWallet: user.connected_wallet,
    provider: user.provider
  };
}

// server/handles.ts
import { mkdir, readFile as readFile2, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
var HANDLE_FILE = "data/x-handles.txt";
async function readExisting(path) {
  try {
    return await readFile2(path, "utf8");
  } catch {
    return "Poker Play X handles\n";
  }
}
async function writeHandleFile(path, contents) {
  await mkdir(dirname(path), { recursive: true }).catch(() => void 0);
  await writeFile(path, contents.endsWith("\n") ? contents : `${contents}
`, "utf8");
}
async function recordHandle(handle, walletAddress) {
  const line = `@${handle} | ${walletAddress ?? "no-wallet"} | ${(/* @__PURE__ */ new Date()).toISOString()}`;
  const repoPath = HANDLE_FILE;
  const fallbackPath = "/tmp/x-handles.txt";
  const current = await readExisting(repoPath);
  const next = `${current.trimEnd()}
${line}
`;
  try {
    await writeHandleFile(repoPath, next);
  } catch {
    const fallbackCurrent = await readExisting(fallbackPath);
    await writeHandleFile(fallbackPath, `${fallbackCurrent.trimEnd()}
${line}
`);
  }
}

// src/game/handles.ts
function normalizeHandle(value) {
  return value.trim().replace(/^@/, "").trim().toLowerCase();
}
function isValidHandle(handle) {
  return /^[a-z0-9_]{1,15}$/.test(handle);
}

// server/origin.ts
function appOrigin(req) {
  const configured = process.env.APP_ORIGIN?.trim();
  if (configured) return configured.replace(/\/$/, "");
  const host = req.get("host") ?? "127.0.0.1:5173";
  const proto = req.get("x-forwarded-proto") ?? req.protocol;
  return `${proto}://${host}`;
}

// server/tables.ts
function parseState(row) {
  return JSON.parse(row.state_json);
}
async function saveState(id, state) {
  await sql("update tables set state_json = $1, updated_at = now() where id = $2", [JSON.stringify(state), id]);
}
async function syncStacks(state) {
  for (const player of state.players) {
    await sql("update users set chips = $1 where id = $2", [player.stack, player.userId]);
  }
}
async function createTable(user) {
  const id = randomId();
  const code = inviteCode();
  const player = {
    userId: user.id,
    name: user.name,
    handle: user.handle,
    stack: user.chips,
    cards: [],
    folded: false,
    bet: 0,
    acted: false
  };
  const state = createWaitingTable([player]);
  await sql("insert into tables (id, code, host_id, state_json) values ($1, $2, $3, $4)", [
    id,
    code,
    user.id,
    JSON.stringify(state)
  ]);
  return { id, code };
}
async function getTableByCode(code) {
  const rows = await sql("select * from tables where code = $1", [code.toUpperCase()]);
  return rows[0] ?? null;
}
async function getTable(id) {
  const rows = await sql("select * from tables where id = $1", [id]);
  return rows[0] ?? null;
}
async function joinTable(user, code) {
  const row = await getTableByCode(code);
  if (!row) throw new Error("No table found for that invite code.");
  const state = parseState(row);
  if (state.players.some((player) => player.userId === user.id)) return row;
  if (state.status !== "waiting" && state.status !== "showdown") {
    throw new Error("Wait for the current hand to finish before sitting down.");
  }
  if (state.players.length >= TABLE_MAX_SEATS) throw new Error("This table is full.");
  const fresh = await getUser(user.id);
  state.players.push({
    userId: user.id,
    name: user.name,
    handle: user.handle,
    stack: fresh?.chips ?? user.chips,
    cards: [],
    folded: false,
    bet: 0,
    acted: false
  });
  state.message = state.players.length < 2 ? "Waiting for another player" : "Host can deal the next hand";
  await saveState(row.id, state);
  return await getTable(row.id) ?? row;
}
async function dealHand(user, tableId) {
  const row = await getTable(tableId);
  if (!row) throw new Error("Table not found.");
  if (row.host_id !== user.id) throw new Error("Only the host can deal.");
  const current = parseState(row);
  if (current.status === "betting") throw new Error("A hand is already in progress.");
  for (const player of current.players) {
    const fresh = await getUser(player.userId);
    if (fresh) player.stack = fresh.chips;
  }
  const next = startHand({ ...current, status: current.status === "showdown" ? "waiting" : current.status });
  await saveState(tableId, next);
  await syncStacks(next);
  return next;
}
async function actOnTable(user, tableId, action, raiseTo) {
  const row = await getTable(tableId);
  if (!row) throw new Error("Table not found.");
  const next = applyAction(parseState(row), user.id, action, raiseTo);
  await saveState(tableId, next);
  if (next.status === "showdown") await syncStacks(next);
  return next;
}
async function inviteHandle(user, tableId, handle) {
  const row = await getTable(tableId);
  if (!row) throw new Error("Table not found.");
  if (!row.host_id || !parseState(row).players.some((player) => player.userId === user.id)) {
    throw new Error("Join the table before inviting someone.");
  }
  const clean = handle.replace(/^@/, "").trim().toLowerCase();
  if (!/^[a-z0-9_]{1,15}$/.test(clean)) throw new Error("Enter a valid X handle.");
  await sql("insert into invites (id, table_id, code, invited_handle, created_by) values ($1, $2, $3, $4, $5)", [
    randomId(),
    row.id,
    row.code,
    clean,
    user.id
  ]);
  return { code: row.code, handle: clean };
}
async function invitesForUser(user) {
  if (!user.handle) return [];
  return sql(
    "select code, invited_handle, created_at from invites where invited_handle = $1 order by created_at desc limit 10",
    [user.handle.toLowerCase()]
  );
}
function viewTable(row, viewerId) {
  const state = parseState(row);
  return {
    id: row.id,
    code: row.code,
    hostId: row.host_id,
    ...publicTableView(state, viewerId, state.status === "showdown")
  };
}

// server/app.ts
var isProd = process.env.NODE_ENV === "production";
var app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "32kb" }));
app.use(cookieParser());
function setSessionCookie(res, sessionId) {
  res.cookie("pp_session", sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    maxAge: 1e3 * 60 * 60 * 24 * 30,
    path: "/"
  });
}
async function requireUser(req, res) {
  const user = await userFromSession(req.cookies?.pp_session);
  if (!user) {
    res.status(401).json({ error: "Sign in to continue." });
    return null;
  }
  return user;
}
app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});
app.get("/api/me", async (req, res) => {
  const user = await userFromSession(req.cookies?.pp_session);
  if (!user) {
    res.json({ user: null });
    return;
  }
  const invites = await invitesForUser(user);
  res.json({ user: publicUser(user), invites });
});
app.post("/api/auth/handle", async (req, res) => {
  const handle = normalizeHandle(String(req.body?.handle ?? ""));
  if (!isValidHandle(handle)) {
    res.status(400).json({ error: "Enter a valid X handle, like @yourname." });
    return;
  }
  try {
    const existing = await getUserByHandle(handle);
    const user = existing ?? await upsertUser({
      provider: "handle",
      providerId: handle,
      name: `@${handle}`,
      handle
    });
    await recordHandle(handle, user.wallet_address).catch(() => void 0);
    setSessionCookie(res, await createSession(user.id));
    res.json({ user: publicUser(user) });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "Could not create account." });
  }
});
app.post("/api/auth/logout", async (req, res) => {
  const sessionId = req.cookies?.pp_session;
  if (sessionId) await sql("delete from sessions where id = $1", [sessionId]);
  res.clearCookie("pp_session", { path: "/" });
  res.json({ ok: true });
});
app.post("/api/chips/claim", async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  try {
    const updated = await claimDailyChips(user);
    res.json({ user: publicUser(updated) });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Could not claim chips." });
  }
});
app.post("/api/wallet/connect", async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  const address = String(req.body?.address ?? "");
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    res.status(400).json({ error: "Invalid wallet address." });
    return;
  }
  await sql("update users set connected_wallet = $1 where id = $2", [address, user.id]);
  const updated = await userFromSession(req.cookies?.pp_session);
  res.json({ user: updated ? publicUser(updated) : null });
});
app.post("/api/tables", async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  const table = await createTable(user);
  res.json(table);
});
app.post("/api/tables/join", async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  try {
    const row = await joinTable(user, String(req.body?.code ?? ""));
    res.json(viewTable(row, user.id));
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Could not join table." });
  }
});
app.get("/api/tables/:id", async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  const row = await getTable(req.params.id);
  if (!row) {
    res.status(404).json({ error: "Table not found." });
    return;
  }
  res.json(viewTable(row, user.id));
});
app.post("/api/tables/:id/deal", async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  try {
    await dealHand(user, req.params.id);
    const row = await getTable(req.params.id);
    if (!row) throw new Error("Table not found.");
    res.json(viewTable(row, user.id));
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Could not deal." });
  }
});
app.post("/api/tables/:id/action", async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  try {
    const action = String(req.body?.action ?? "");
    const raiseTo = req.body?.raiseTo === void 0 ? void 0 : Number(req.body.raiseTo);
    await actOnTable(user, req.params.id, action, raiseTo);
    const row = await getTable(req.params.id);
    if (!row) throw new Error("Table not found.");
    res.json(viewTable(row, user.id));
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Action failed." });
  }
});
app.post("/api/tables/:id/invite", async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  try {
    const invite = await inviteHandle(user, req.params.id, String(req.body?.handle ?? ""));
    const origin = appOrigin(req);
    const url = `${origin}/?invite=${invite.code}`;
    const text = `Join my Poker Play table. Invite code ${invite.code} ${url}`;
    res.json({
      ...invite,
      url,
      xIntent: `https://x.com/intent/post?text=${encodeURIComponent(text)}`,
      xDm: `https://x.com/messages/compose?text=${encodeURIComponent(`@${invite.handle} ${text}`)}`
    });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Could not create invite." });
  }
});
app.get("/api/time", (_req, res) => {
  res.json({ today: todayStamp() });
});
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});
app.use((error, _req, res, _next) => {
  console.error(error);
  if (!res.headersSent) {
    res.status(500).json({ error: "Something went wrong." });
  }
});

// server/vercel.ts
function handler(req, res) {
  return app(req, res);
}
export {
  handler as default
};
