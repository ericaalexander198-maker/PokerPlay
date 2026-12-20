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

// src/game/holdem.ts
var CATEGORY = {
  high: 0,
  pair: 1,
  twoPair: 2,
  trips: 3,
  straight: 4,
  flush: 5,
  fullHouse: 6,
  quads: 7,
  straightFlush: 8
};
function rankLabel(rank) {
  return RANK_LABELS[rank] ?? String(rank);
}
function plural(rank) {
  if (rank === 14) return "Aces";
  if (rank === 13) return "Kings";
  if (rank === 12) return "Queens";
  if (rank === 11) return "Jacks";
  return `${rankLabel(rank)}s`;
}
function straightHigh(ranks) {
  const unique = [...new Set(ranks)].sort((a, b) => b - a);
  if (unique.includes(14)) unique.push(1);
  for (let i = 0; i <= unique.length - 5; i += 1) {
    const window = unique.slice(i, i + 5);
    if (window[0] - window[4] === 4) return window[0] === 14 && window[1] === 5 ? 5 : window[0];
  }
  return null;
}
function evaluateFive(cards) {
  if (cards.length !== 5) throw new Error("A Hold\u2019em made hand needs five cards.");
  const ranks = cards.map((card) => card.rank).sort((a, b) => b - a);
  const flush = cards.every((card) => card.suit === cards[0]?.suit);
  const straight = straightHigh(ranks);
  const counts = /* @__PURE__ */ new Map();
  for (const rank of ranks) counts.set(rank, (counts.get(rank) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  if (flush && straight) {
    return {
      score: [CATEGORY.straightFlush, straight],
      label: straight === 14 ? "Royal flush" : `Straight flush, ${rankLabel(straight)} high`
    };
  }
  if (groups[0]?.[1] === 4) {
    return { score: [CATEGORY.quads, groups[0][0], groups[1]?.[0] ?? 0], label: `Four of a kind, ${plural(groups[0][0])}` };
  }
  if (groups[0]?.[1] === 3 && groups[1]?.[1] === 2) {
    return {
      score: [CATEGORY.fullHouse, groups[0][0], groups[1][0]],
      label: `Full house, ${plural(groups[0][0])} full of ${plural(groups[1][0])}`
    };
  }
  if (flush) return { score: [CATEGORY.flush, ...ranks], label: `Flush, ${rankLabel(ranks[0] ?? 0)} high` };
  if (straight) return { score: [CATEGORY.straight, straight], label: `Straight, ${rankLabel(straight)} high` };
  if (groups[0]?.[1] === 3) {
    const kickers = groups.slice(1).map((group) => group[0]);
    return { score: [CATEGORY.trips, groups[0][0], ...kickers], label: `Three of a kind, ${plural(groups[0][0])}` };
  }
  if (groups[0]?.[1] === 2 && groups[1]?.[1] === 2) {
    const highPair = Math.max(groups[0][0], groups[1][0]);
    const lowPair = Math.min(groups[0][0], groups[1][0]);
    return {
      score: [CATEGORY.twoPair, highPair, lowPair, groups[2]?.[0] ?? 0],
      label: `Two pair, ${plural(highPair)} and ${plural(lowPair)}`
    };
  }
  if (groups[0]?.[1] === 2) {
    const kickers = groups.slice(1).map((group) => group[0]);
    return { score: [CATEGORY.pair, groups[0][0], ...kickers], label: `Pair of ${plural(groups[0][0])}` };
  }
  return { score: [CATEGORY.high, ...ranks], label: `High card ${rankLabel(ranks[0] ?? 0)}` };
}
function combinations(cards, size) {
  const result = [];
  const walk = (start, picked) => {
    if (picked.length === size) {
      result.push([...picked]);
      return;
    }
    for (let i = start; i < cards.length; i += 1) {
      const card = cards[i];
      if (!card) continue;
      picked.push(card);
      walk(i + 1, picked);
      picked.pop();
    }
  };
  walk(0, []);
  return result;
}
function compareHoldem(a, b) {
  const length = Math.max(a.score.length, b.score.length);
  for (let i = 0; i < length; i += 1) {
    const left = a.score[i] ?? 0;
    const right = b.score[i] ?? 0;
    if (left !== right) return left - right;
  }
  return 0;
}
function evaluateHoldem(cards) {
  if (cards.length < 5) throw new Error("Need at least five cards to evaluate a Hold\u2019em hand.");
  let best = evaluateFive(cards.slice(0, 5));
  for (const combo of combinations(cards, 5)) {
    const value = evaluateFive(combo);
    if (compareHoldem(value, best) > 0) best = value;
  }
  return best;
}

// src/game/tableEngine.ts
var SMALL_BLIND = 5;
var BIG_BLIND = 10;
var TABLE_MAX_SEATS = 9;
var STARTING_CHIPS = 2500;
var DAILY_CHIPS = 1e3;
var TURN_MS = 2e4;
var NEXT_HAND_MS = 4500;
function clonePlayers(players) {
  return players.map((player) => ({ ...player, cards: [...player.cards] }));
}
function cloneState(state) {
  return {
    ...state,
    players: clonePlayers(state.players),
    community: [...state.community],
    deck: [...state.deck],
    winners: [...state.winners],
    log: [...state.log],
    messages: [...state.messages]
  };
}
function pushLog(state, text) {
  state.log = [...state.log.slice(-79), { id: `${Date.now()}-${state.log.length}`, text, at: Date.now() }];
}
function playerName(state, userId) {
  return state.players.find((player) => player.userId === userId)?.name ?? "Player";
}
function livePlayers(state) {
  return state.players.filter((player) => !player.folded && player.cards.length === 2);
}
function canAct(player) {
  return !player.folded && player.stack > 0 && player.cards.length === 2;
}
function nextIndex(state, fromIndex, predicate) {
  const count = state.players.length;
  for (let step = 1; step <= count; step += 1) {
    const index = (fromIndex + step) % count;
    const player = state.players[index];
    if (player && predicate(player)) return index;
  }
  return fromIndex;
}
function postBlind(player, amount) {
  const paid = Math.min(amount, player.stack);
  player.stack -= paid;
  player.bet += paid;
  player.committed += paid;
  player.lastAction = paid < amount ? "all-in" : null;
  return paid;
}
function draw(state) {
  const card = state.deck.shift();
  if (!card) throw new Error("Deck ran out while dealing.");
  return card;
}
function createWaitingTable(players) {
  return {
    status: "waiting",
    street: "preflop",
    pot: 0,
    currentBet: 0,
    minRaise: BIG_BLIND,
    toAct: null,
    dealerIndex: 0,
    players: players.map((player) => ({
      ...player,
      cards: [],
      folded: false,
      bet: 0,
      committed: 0,
      acted: false,
      lastAction: null
    })),
    community: [],
    deck: [],
    winners: [],
    message: players.length < 2 ? "Waiting for another player" : "Starting next hand",
    handNumber: 0,
    turnStartedAt: null,
    nextHandAt: null,
    log: [],
    messages: []
  };
}
function startHand(state, random = cryptoRandom) {
  const next = cloneState(state);
  const ready = next.players.filter((player) => player.stack > 0);
  if (ready.length < 2) throw new Error("Need at least two players with chips to deal.");
  next.players = next.players.map((player) => ({
    ...player,
    cards: [],
    folded: player.stack <= 0,
    bet: 0,
    committed: 0,
    acted: player.stack <= 0,
    lastAction: null
  }));
  next.deck = shuffleDeck(createDeck(), random);
  next.community = [];
  next.winners = [];
  next.pot = 0;
  next.street = "preflop";
  next.currentBet = 0;
  next.minRaise = BIG_BLIND;
  next.nextHandAt = null;
  next.handNumber += 1;
  next.dealerIndex = next.handNumber === 1 ? next.players.findIndex((player) => player.stack > 0) : nextIndex(next, next.dealerIndex, (player) => player.stack > 0);
  const seated = next.players.filter((player) => !player.folded);
  const headsUp = seated.length === 2;
  const sbIndex = headsUp ? next.dealerIndex : nextIndex(next, next.dealerIndex, (player) => !player.folded);
  const bbIndex = nextIndex(next, sbIndex, (player) => !player.folded);
  const sb = next.players[sbIndex];
  const bb = next.players[bbIndex];
  if (!sb || !bb) throw new Error("Could not post blinds.");
  postBlind(sb, SMALL_BLIND);
  postBlind(bb, BIG_BLIND);
  next.currentBet = Math.max(sb.bet, bb.bet);
  for (let round = 0; round < 2; round += 1) {
    let index = next.dealerIndex;
    for (let step = 0; step < next.players.length; step += 1) {
      index = (index + 1) % next.players.length;
      const player = next.players[index];
      if (!player || player.folded) continue;
      player.cards.push(draw(next));
    }
  }
  const firstIndex = headsUp ? sbIndex : nextIndex(next, bbIndex, (player) => canAct(player));
  next.status = "betting";
  next.toAct = next.players[firstIndex]?.userId ?? null;
  next.turnStartedAt = Date.now();
  next.message = `${playerName(next, next.toAct)} to act`;
  pushLog(next, `Hand #${next.handNumber} dealt. Blinds ${SMALL_BLIND}/${BIG_BLIND}.`);
  return next;
}
function collectStreetBets(state) {
  for (const player of state.players) {
    state.pot += player.bet;
    player.bet = 0;
    player.acted = !canAct(player);
  }
  state.currentBet = 0;
  state.minRaise = BIG_BLIND;
}
function dealStreet(state) {
  draw(state);
  if (state.street === "preflop") {
    state.community.push(draw(state), draw(state), draw(state));
    state.street = "flop";
    pushLog(state, "Flop dealt.");
  } else if (state.street === "flop") {
    state.community.push(draw(state));
    state.street = "turn";
    pushLog(state, "Turn dealt.");
  } else if (state.street === "turn") {
    state.community.push(draw(state));
    state.street = "river";
    pushLog(state, "River dealt.");
  }
}
function bettingComplete(state) {
  const live = livePlayers(state);
  if (live.length <= 1) return true;
  const actors = live.filter((player) => player.stack > 0);
  if (actors.length === 0) return true;
  return live.every((player) => player.bet === state.currentBet || player.stack === 0) && actors.every((player) => player.acted);
}
function awardPots(state) {
  const contributors = state.players.filter((player) => player.committed > 0);
  const levels = [...new Set(contributors.map((player) => player.committed))].sort((a, b) => a - b);
  let previous = 0;
  const payouts = /* @__PURE__ */ new Map();
  for (const level of levels) {
    const slicePlayers = contributors.filter((player) => player.committed >= level);
    const amount = (level - previous) * slicePlayers.length;
    previous = level;
    if (amount <= 0) continue;
    const eligible = slicePlayers.filter((player) => !player.folded && player.cards.length === 2);
    if (eligible.length === 0) continue;
    let best = evaluateHoldem([...eligible[0].cards, ...state.community]);
    let winners = [eligible[0]];
    for (const player of eligible.slice(1)) {
      const value = evaluateHoldem([...player.cards, ...state.community]);
      const compared = compareHoldem(value, best);
      if (compared > 0) {
        best = value;
        winners = [player];
      } else if (compared === 0) {
        winners.push(player);
      }
    }
    const share = Math.floor(amount / winners.length);
    let remainder = amount - share * winners.length;
    for (const winner of winners) {
      const extra = remainder > 0 ? 1 : 0;
      if (remainder > 0) remainder -= 1;
      winner.stack += share + extra;
      payouts.set(winner.userId, (payouts.get(winner.userId) ?? 0) + share + extra);
    }
  }
  state.winners = [...payouts.keys()];
  const labels = state.winners.map((id) => playerName(state, id)).join(", ");
  if (state.winners.length === 1) {
    const winner = state.players.find((player) => player.userId === state.winners[0]);
    const label = winner ? evaluateHoldem([...winner.cards, ...state.community]).label : "";
    state.message = `${labels} wins ${payouts.get(state.winners[0]) ?? 0}${label ? ` with ${label}` : ""}`;
  } else {
    state.message = `Split pot: ${labels}`;
  }
  pushLog(state, state.message);
}
function finishHand(state, foldWin) {
  collectStreetBets(state);
  if (foldWin) {
    const winner = livePlayers(state)[0];
    if (winner) {
      winner.stack += state.pot;
      state.winners = [winner.userId];
      state.message = `${winner.name} wins ${state.pot}`;
      pushLog(state, state.message);
    }
  } else {
    while (state.community.length < 5) dealStreet(state);
    awardPots(state);
  }
  state.status = "showdown";
  state.toAct = null;
  state.turnStartedAt = null;
  state.nextHandAt = Date.now() + NEXT_HAND_MS;
  state.pot = 0;
  for (const player of state.players) player.bet = 0;
  return state;
}
function advanceIfNeeded(state) {
  const live = livePlayers(state);
  if (live.length === 1) return finishHand(state, true);
  if (!bettingComplete(state)) {
    const from = state.players.findIndex((player) => player.userId === state.toAct);
    const next = nextIndex(state, from < 0 ? state.dealerIndex : from, (player) => canAct(player) && !(player.acted && player.bet === state.currentBet));
    const actor = state.players[next];
    state.toAct = actor?.userId ?? null;
    state.turnStartedAt = Date.now();
    state.message = `${playerName(state, state.toAct)} to act`;
    return state;
  }
  collectStreetBets(state);
  const stillAble = livePlayers(state).filter((player) => player.stack > 0);
  if (state.street === "river" || stillAble.length <= 1) return finishHand(state, false);
  dealStreet(state);
  const first = nextIndex(state, state.dealerIndex, (player) => canAct(player));
  state.toAct = state.players[first]?.userId ?? null;
  state.turnStartedAt = Date.now();
  state.message = `${playerName(state, state.toAct)} to act`;
  if (livePlayers(state).filter((player) => player.stack > 0).length <= 1) return advanceIfNeeded(state);
  return state;
}
function applyAction(state, userId, action, raiseTo) {
  if (state.status !== "betting") throw new Error("No betting round is open.");
  if (state.toAct !== userId) throw new Error("It is not your turn.");
  const next = cloneState(state);
  const actor = next.players.find((player) => player.userId === userId);
  if (!actor || actor.folded) throw new Error("You are not in this hand.");
  if (action === "fold") {
    actor.folded = true;
    actor.acted = true;
    actor.lastAction = "fold";
    pushLog(next, `${actor.name} folds`);
  } else if (action === "check") {
    if (actor.bet !== next.currentBet) throw new Error("You must call or fold.");
    actor.acted = true;
    actor.lastAction = "check";
    pushLog(next, `${actor.name} checks`);
  } else if (action === "call") {
    const need = next.currentBet - actor.bet;
    if (need <= 0) throw new Error("Nothing to call.");
    const paid = Math.min(need, actor.stack);
    actor.stack -= paid;
    actor.bet += paid;
    actor.committed += paid;
    actor.acted = true;
    actor.lastAction = actor.stack === 0 ? "all-in" : "call";
    pushLog(next, `${actor.name} calls ${paid}`);
  } else if (action === "raise") {
    const minTarget = next.currentBet === 0 ? BIG_BLIND : next.currentBet + next.minRaise;
    const maxTarget = actor.bet + actor.stack;
    const target = Math.min(maxTarget, Math.max(raiseTo ?? minTarget, Math.min(minTarget, maxTarget)));
    if (target <= actor.bet) throw new Error("Raise must increase the bet.");
    if (target < minTarget && target !== maxTarget) throw new Error(`Minimum raise is to ${minTarget}.`);
    const paid = target - actor.bet;
    const raiseSize = target - next.currentBet;
    actor.stack -= paid;
    actor.bet = target;
    actor.committed += paid;
    actor.acted = true;
    actor.lastAction = actor.stack === 0 ? "all-in" : next.currentBet === 0 ? "bet" : "raise";
    if (target > next.currentBet) {
      next.minRaise = Math.max(BIG_BLIND, raiseSize);
      next.currentBet = target;
      for (const player of next.players) {
        if (player.userId !== actor.userId && canAct(player)) player.acted = false;
      }
    }
    pushLog(next, `${actor.name} ${actor.lastAction} ${target}`);
  } else {
    throw new Error("Unknown action.");
  }
  return advanceIfNeeded(next);
}
function applyTimeout(state, now = Date.now()) {
  if (state.status !== "betting" || !state.toAct || !state.turnStartedAt) return state;
  if (now - state.turnStartedAt < TURN_MS) return state;
  const actor = state.players.find((player) => player.userId === state.toAct);
  if (!actor) return state;
  return applyAction(state, actor.userId, actor.bet === state.currentBet ? "check" : "fold");
}
function maybeStartNextHand(state, now = Date.now(), random = cryptoRandom) {
  if (state.status === "betting") return state;
  if (state.status === "showdown" && state.nextHandAt && now < state.nextHandAt) return state;
  if (state.players.filter((player) => player.stack > 0).length < 2) {
    return { ...state, status: "waiting", message: "Waiting for another player", toAct: null };
  }
  return startHand(state, random);
}
function addChatMessage(state, userId, name, text) {
  const clean = text.trim().slice(0, 180);
  if (!clean) throw new Error("Type a chat message.");
  const next = cloneState(state);
  next.messages = [...next.messages.slice(-49), { id: `${Date.now()}-${next.messages.length}`, userId, name, text: clean, at: Date.now() }];
  return next;
}
function publicTableView(state, viewerId, revealAll) {
  const showCards = revealAll || state.status === "showdown";
  return {
    ...state,
    deck: [],
    pot: state.pot + state.players.reduce((sum, player) => sum + player.bet, 0),
    players: state.players.map((player) => ({
      ...player,
      cards: showCards || player.userId === viewerId ? player.cards : [],
      hidden: !(showCards || player.userId === viewerId)
    }))
  };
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
  const state = JSON.parse(row.state_json);
  state.community ??= [];
  state.log ??= [];
  state.messages ??= [];
  state.street ??= "preflop";
  state.minRaise ??= 10;
  state.turnStartedAt ??= null;
  state.nextHandAt ??= null;
  state.players = state.players.map((player) => ({
    ...player,
    committed: player.committed ?? 0,
    lastAction: player.lastAction ?? null
  }));
  return state;
}
async function saveState(id, state) {
  await sql("update tables set state_json = $1, updated_at = now() where id = $2", [JSON.stringify(state), id]);
}
async function syncStacks(state) {
  for (const player of state.players) {
    await sql("update users set chips = $1 where id = $2", [player.stack, player.userId]);
  }
}
async function refreshStacks(state) {
  if (state.status === "betting") return;
  for (const player of state.players) {
    const fresh = await getUser(player.userId);
    if (fresh) player.stack = fresh.chips;
  }
}
async function persistProgress(row, state) {
  let next = applyTimeout(state);
  if (next.status === "showdown" || next.status === "waiting") {
    await refreshStacks(next);
    next = maybeStartNextHand(next);
  }
  if (JSON.stringify(next) !== JSON.stringify(state)) {
    await saveState(row.id, next);
    if (next.status !== "betting") await syncStacks(next);
  }
  return next;
}
async function createTable(user) {
  const id = randomId();
  const code = inviteCode();
  const player = {
    userId: user.id,
    name: user.handle ? user.handle : user.name,
    handle: user.handle,
    stack: user.chips,
    cards: [],
    folded: false,
    bet: 0,
    committed: 0,
    acted: false,
    lastAction: null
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
  let state = parseState(row);
  if (state.players.some((player) => player.userId === user.id)) {
    await persistProgress(row, state);
    return await getTable(row.id) ?? row;
  }
  if (state.status === "betting") {
    throw new Error("Wait for the current hand to finish before sitting down.");
  }
  if (state.players.length >= TABLE_MAX_SEATS) throw new Error("This table is full.");
  const fresh = await getUser(user.id);
  state.players.push({
    userId: user.id,
    name: user.handle ? user.handle : user.name,
    handle: user.handle,
    stack: fresh?.chips ?? user.chips,
    cards: [],
    folded: false,
    bet: 0,
    committed: 0,
    acted: false,
    lastAction: null
  });
  state.message = state.players.length < 2 ? "Waiting for another player" : "Starting next hand";
  await refreshStacks(state);
  state = maybeStartNextHand(state);
  await saveState(row.id, state);
  if (state.status !== "betting") await syncStacks(state);
  return await getTable(row.id) ?? row;
}
async function loadTableForViewer(tableId) {
  const row = await getTable(tableId);
  if (!row) throw new Error("Table not found.");
  await persistProgress(row, parseState(row));
  return await getTable(tableId) ?? row;
}
async function dealHand(user, tableId) {
  const row = await loadTableForViewer(tableId);
  if (row.host_id !== user.id) throw new Error("Only the host can deal.");
  let state = parseState(row);
  if (state.status === "betting") throw new Error("A hand is already in progress.");
  await refreshStacks(state);
  state = maybeStartNextHand({ ...state, nextHandAt: null, status: state.status === "showdown" ? "waiting" : state.status });
  await saveState(tableId, state);
  await syncStacks(state);
  return state;
}
async function actOnTable(user, tableId, action, raiseTo) {
  const row = await loadTableForViewer(tableId);
  const next = applyAction(parseState(row), user.id, action, raiseTo);
  await saveState(tableId, next);
  if (next.status === "showdown") await syncStacks(next);
  return next;
}
async function chatOnTable(user, tableId, text) {
  const row = await loadTableForViewer(tableId);
  const state = parseState(row);
  if (!state.players.some((player) => player.userId === user.id)) throw new Error("Join the table before chatting.");
  const next = addChatMessage(state, user.id, user.handle ?? user.name, text);
  await saveState(tableId, next);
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
  try {
    const row = await loadTableForViewer(req.params.id);
    res.json(viewTable(row, user.id));
  } catch (error) {
    res.status(404).json({ error: error instanceof Error ? error.message : "Table not found." });
  }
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
app.post("/api/tables/:id/chat", async (req, res) => {
  const user = await requireUser(req, res);
  if (!user) return;
  try {
    await chatOnTable(user, req.params.id, String(req.body?.text ?? ""));
    const row = await loadTableForViewer(req.params.id);
    res.json(viewTable(row, user.id));
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Could not send chat." });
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
