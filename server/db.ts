import path from "path";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import { InsertUser, users } from "../drizzle/schema";
import { ENV } from './_core/env';

// The managed database closes a connection after about 340 seconds without
// traffic, and TCP keep-alive does not prevent it. Keep this pool when changing
// the file: it closes idle connections first, so a request after a quiet period
// does not pick up a connection the server already dropped.
const IDLE_TIMEOUT_MS = 240_000;
const CONNECTION_LOST_CODES = new Set(["PROTOCOL_CONNECTION_LOST", "ECONNRESET", "EPIPE"]);

function isConnectionLost(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && CONNECTION_LOST_CODES.has(code);
}

function isReadStatement(query: unknown): boolean {
  const sql = typeof query === "string" ? query : (query as { sql?: unknown } | null)?.sql;
  return typeof sql === "string" && /^\s*(select|show)\b/i.test(sql);
}

function createDb(uri: string) {
  const pool = mysql.createPool({
    uri,
    connectionLimit: 10,
    // mysql2 closes idle connections only when maxIdle is below connectionLimit.
    maxIdle: 5,
    idleTimeout: IDLE_TIMEOUT_MS,
  });

  // Retry a read once on another connection when its connection was lost.
  // Writes are not retried: a lost connection cannot tell whether they applied.
  for (const method of ["query", "execute"] as const) {
    const run = pool[method].bind(pool) as (...args: unknown[]) => Promise<unknown>;
    const runWithRetry = async (...args: unknown[]) => {
      try {
        return await run(...args);
      } catch (error) {
        if (!isReadStatement(args[0]) || !isConnectionLost(error)) throw error;
        return run(...args);
      }
    };
    Object.assign(pool, { [method]: runWithRetry });
  }

  return drizzle(pool);
}

let _db: ReturnType<typeof createDb> | null = null;
let _migrationPromise: Promise<void> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && ENV.databaseUrl) {
    try {
      _db = createDb(ENV.databaseUrl);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function ensureMigrationsApplied(): Promise<void> {
  if (!ENV.databaseUrl) return;
  if (_migrationPromise) return _migrationPromise;

  _migrationPromise = (async () => {
    const db = await getDb();
    if (!db) return;
    const migrationsFolder = path.resolve(process.cwd(), "drizzle");
    try {
      await migrate(db, { migrationsFolder });
      console.log("[Database] Schema migrations applied.");
    } catch (error) {
      const code = (error as { code?: string; cause?: { code?: string } } | null)?.cause?.code ??
        (error as { code?: string } | null)?.code;
      if (code === "ER_TABLE_EXISTS_ERROR") {
        console.log("[Database] Tables already present; continuing.");
        return;
      }
      throw error;
    }
  })();

  return _migrationPromise;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    throw new Error("Database is not available");
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export const GUEST_OPEN_ID = "guest-candidate";
let cachedGuestUser: Awaited<ReturnType<typeof getUserByOpenId>> | null = null;

/**
 * Resolve the shared local/guest user when no OAuth session is present so the
 * app can be used without signing in. Cached in memory to avoid a DB query on
 * every API request.
 */
export async function getOrCreateGuestUser() {
  if (cachedGuestUser) return cachedGuestUser;
  const db = await getDb();
  if (!db) return null;

  try {
    let user = await getUserByOpenId(GUEST_OPEN_ID);
    if (!user) {
      await upsertUser({
        openId: GUEST_OPEN_ID,
        name: process.env.DEV_USER_NAME || "Guest Candidate",
        email: process.env.DEV_USER_EMAIL || "guest@local.interviewiq",
        loginMethod: "guest",
        lastSignedIn: new Date(),
      });
      user = await getUserByOpenId(GUEST_OPEN_ID);
    }
    if (user) cachedGuestUser = user;
    return user ?? null;
  } catch (error) {
    console.warn("[Auth] Failed to resolve guest user:", error);
    return null;
  }
}

// TODO: add feature queries here as your schema grows.
