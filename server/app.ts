import type { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

export interface WishItem {
  text: string;
  url?: string;
  price?: string;
}

class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const LIMITS = {
  body: 200_000,
  participants: 50,
  name: 100,
  hint: 500,
  instructions: 1000,
  wishItems: 30,
  wishText: 200,
  wishUrl: 500,
  wishPrice: 30,
};

const token = () => randomBytes(18).toString('base64url');

// Loaded at runtime rather than imported, so test tooling that doesn't know
// about this (recent) builtin doesn't try to resolve it as a package
const { DatabaseSync: Database } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');

export function openDatabase(file: string) {
  const db = new Database(file);

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      admin_token TEXT NOT NULL UNIQUE,
      instructions TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS participants (
      id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      token TEXT NOT NULL UNIQUE,
      hint TEXT,
      wishlist TEXT NOT NULL DEFAULT '[]',
      receiver_id TEXT REFERENCES participants(id),
      updated_at TEXT
    );

    CREATE INDEX IF NOT EXISTS participants_event ON participants(event_id);
  `);

  return db;
}

function asString(value: unknown, max: number, field: string, required = false): string | undefined {
  if (value === undefined || value === null || value === '') {
    if (required)
      throw new HttpError(400, `${field} is required`);
    return undefined;
  }

  if (typeof value !== 'string')
    throw new HttpError(400, `${field} must be a string`);

  const trimmed = value.trim();
  if (trimmed.length > max)
    throw new HttpError(400, `${field} is too long`);
  if (required && !trimmed)
    throw new HttpError(400, `${field} is required`);

  return trimmed || undefined;
}

export function normalizeWishlist(value: unknown): WishItem[] {
  if (value === undefined || value === null)
    return [];
  if (!Array.isArray(value))
    throw new HttpError(400, 'wishlist must be an array');
  if (value.length > LIMITS.wishItems)
    throw new HttpError(400, 'wishlist has too many items');

  return value.flatMap((item): WishItem[] => {
    if (typeof item !== 'object' || !item)
      throw new HttpError(400, 'invalid wishlist item');

    const text = asString(item.text, LIMITS.wishText, 'wish text');
    if (!text)
      return [];

    const url = asString(item.url, LIMITS.wishUrl, 'wish url');
    if (url) {
      let protocol: string;
      try {
        protocol = new URL(url).protocol;
      } catch {
        throw new HttpError(400, 'wish url is invalid');
      }
      if (protocol !== 'http:' && protocol !== 'https:')
        throw new HttpError(400, 'wish url must be http(s)');
    }

    const price = asString(item.price, LIMITS.wishPrice, 'wish price');

    return [{text, ...(url ? {url} : {}), ...(price ? {price} : {})}];
  });
}

async function readJson(req: IncomingMessage): Promise<any> {
  let size = 0;
  const chunks: Buffer[] = [];

  for await (const chunk of req) {
    size += chunk.length;
    if (size > LIMITS.body)
      throw new HttpError(413, 'body too large');
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'invalid JSON');
  }
}

export function createApi(db: DatabaseSync) {
  const createEvent = (body: any) => {
    const instructions = asString(body?.instructions, LIMITS.instructions, 'instructions');

    if (!Array.isArray(body?.participants) || body.participants.length < 2 || body.participants.length > LIMITS.participants)
      throw new HttpError(400, 'invalid participants');

    const participants: {clientId: string, name: string, hint?: string, wishlist: WishItem[]}[] = body.participants.map((p: any) => ({
      clientId: asString(p?.id, 100, 'participant id', true)!,
      name: asString(p?.name, LIMITS.name, 'participant name', true)!,
      hint: asString(p?.hint, LIMITS.hint, 'participant hint'),
      wishlist: normalizeWishlist(p?.wishlist),
    }));

    const ids = new Set(participants.map(p => p.clientId));
    if (ids.size !== participants.length)
      throw new HttpError(400, 'duplicate participant ids');

    // Pairings must form a valid exchange: everyone gives once, receives once, never to themselves
    if (!Array.isArray(body?.pairings) || body.pairings.length !== participants.length)
      throw new HttpError(400, 'invalid pairings');

    const receiverOf = new Map<string, string>();
    const receivers = new Set<string>();
    for (const pairing of body.pairings) {
      const giver = pairing?.giverId, receiver = pairing?.receiverId;
      if (!ids.has(giver) || !ids.has(receiver) || giver === receiver || receiverOf.has(giver) || receivers.has(receiver))
        throw new HttpError(400, 'invalid pairings');
      receiverOf.set(giver, receiver);
      receivers.add(receiver);
    }

    const eventId = token();
    const adminToken = token();
    const serverIds = new Map(participants.map(p => [p.clientId, token()]));
    const created = participants.map(p => ({...p, id: serverIds.get(p.clientId)!, token: token()}));

    db.exec('BEGIN');
    try {
      db.prepare('INSERT INTO events (id, admin_token, instructions) VALUES (?, ?, ?)').run(eventId, adminToken, instructions ?? null);

      const insert = db.prepare('INSERT INTO participants (id, event_id, name, token, hint, wishlist) VALUES (?, ?, ?, ?, ?, ?)');
      for (const p of created)
        insert.run(p.id, eventId, p.name, p.token, p.hint ?? null, JSON.stringify(p.wishlist));

      const setReceiver = db.prepare('UPDATE participants SET receiver_id = ? WHERE id = ?');
      for (const p of created)
        setReceiver.run(serverIds.get(receiverOf.get(p.clientId)!)!, p.id);

      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    return {
      adminToken,
      participants: created.map(p => ({name: p.name, token: p.token})),
    };
  };

  const getAdmin = (adminToken: string) => {
    const event = db.prepare('SELECT id, instructions, created_at FROM events WHERE admin_token = ?').get(adminToken) as any;
    if (!event)
      throw new HttpError(404, 'not found');

    // Deliberately no receiver here: the organizer can play too
    const participants = db.prepare('SELECT name, token, wishlist, updated_at FROM participants WHERE event_id = ? ORDER BY name').all(event.id) as any[];

    return {
      event: {instructions: event.instructions ?? undefined, createdAt: event.created_at},
      participants: participants.map(p => ({
        name: p.name,
        token: p.token,
        wishCount: JSON.parse(p.wishlist).length,
        updatedAt: p.updated_at ?? undefined,
      })),
    };
  };

  const findParticipant = (participantToken: string) => {
    const me = db.prepare('SELECT * FROM participants WHERE token = ?').get(participantToken) as any;
    if (!me)
      throw new HttpError(404, 'not found');
    return me;
  };

  const getParticipant = (participantToken: string) => {
    const me = findParticipant(participantToken);
    const event = db.prepare('SELECT instructions FROM events WHERE id = ?').get(me.event_id) as any;
    const receiver = db.prepare('SELECT name, hint, wishlist FROM participants WHERE id = ?').get(me.receiver_id) as any;

    return {
      event: {instructions: event.instructions ?? undefined},
      me: {name: me.name, hint: me.hint ?? undefined, wishlist: JSON.parse(me.wishlist)},
      receiver: {name: receiver.name, hint: receiver.hint ?? undefined, wishlist: JSON.parse(receiver.wishlist)},
    };
  };

  const updateParticipant = (participantToken: string, body: any) => {
    const me = findParticipant(participantToken);
    const wishlist = normalizeWishlist(body?.wishlist);
    const hint = asString(body?.hint, LIMITS.hint, 'hint');

    db.prepare(`UPDATE participants SET wishlist = ?, hint = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(JSON.stringify(wishlist), hint ?? null, me.id);

    return {hint, wishlist};
  };

  return {createEvent, getAdmin, getParticipant, updateParticipant};
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

export function createHandler(db: DatabaseSync, staticDir?: string) {
  const api = createApi(db);

  const send = (res: ServerResponse, status: number, data: unknown) => {
    res.writeHead(status, {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'});
    res.end(JSON.stringify(data));
  };

  const serveStatic = (req: IncomingMessage, res: ServerResponse, pathname: string) => {
    if (!staticDir || (req.method !== 'GET' && req.method !== 'HEAD'))
      return send(res, 404, {error: 'not found'});

    const root = path.resolve(staticDir);
    let file = path.resolve(root, '.' + decodeURIComponent(pathname));

    // Unknown paths are client-side routes (e.g. /p/<token>): serve the app
    if (!file.startsWith(root + path.sep) || !existsSync(file) || !statSync(file).isFile())
      file = path.join(root, 'index.html');

    const isAsset = file.includes(`${path.sep}assets${path.sep}`);
    res.writeHead(200, {
      'content-type': MIME[path.extname(file)] ?? 'application/octet-stream',
      'cache-control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
    });
    if (req.method === 'HEAD')
      return res.end();
    createReadStream(file).pipe(res);
  };

  return async (req: IncomingMessage, res: ServerResponse) => {
    // Tokens live in the URL: never leak them to sites linked from wishlists
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('x-content-type-options', 'nosniff');

    const {pathname} = new URL(req.url ?? '/', 'http://localhost');

    try {
      if (!pathname.startsWith('/api/'))
        return serveStatic(req, res, pathname);

      const parts = pathname.split('/').filter(Boolean).slice(1);

      if (req.method === 'GET' && parts[0] === 'health' && parts.length === 1)
        return send(res, 200, {ok: true});

      if (req.method === 'POST' && parts[0] === 'events' && parts.length === 1)
        return send(res, 201, api.createEvent(await readJson(req)));

      if (req.method === 'GET' && parts[0] === 'admin' && parts.length === 2)
        return send(res, 200, api.getAdmin(parts[1]));

      if (parts[0] === 'participants' && parts.length === 2) {
        if (req.method === 'GET')
          return send(res, 200, api.getParticipant(parts[1]));
        if (req.method === 'PUT')
          return send(res, 200, api.updateParticipant(parts[1], await readJson(req)));
      }

      send(res, 404, {error: 'not found'});
    } catch (error) {
      if (error instanceof HttpError)
        return send(res, error.status, {error: error.message});

      console.error(error);
      send(res, 500, {error: 'internal error'});
    }
  };
}
