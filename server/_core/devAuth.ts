import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import type { Express } from "express";
import * as db from "../db";
import { getSessionCookieOptions } from "./cookies";
import { DEV_APP_ID, sdk } from "./sdk";

/**
 * Local development sign-in.
 *
 * The product uses Manus OAuth in deployment. Running the repository on your
 * own machine would otherwise require platform OAuth credentials, so this
 * route issues a session for a single local user instead. It is registered
 * only when all of the following hold, and can never be enabled in production:
 *   NODE_ENV !== "production", DEV_AUTH=1 and a signing secret is present.
 */
export function isDevAuthEnabled(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.DEV_AUTH === "1" && !!process.env.MANUS_JWT_SECRET;
}

export function registerDevAuthRoutes(app: Express) {
  if (!isDevAuthEnabled()) return;

  const openId = "local-dev-user";
  const name = process.env.DEV_USER_NAME || "Local Candidate";

  app.get("/api/dev/login", async (req, res) => {
    await db.upsertUser({
      openId,
      name,
      email: process.env.DEV_USER_EMAIL || "local@example.com",
      loginMethod: "dev",
      lastSignedIn: new Date(),
    });
    const token = await sdk.signSession({ openId, appId: DEV_APP_ID, name }, { expiresInMs: ONE_YEAR_MS });
    // Plain http://localhost is a secure context, but Safari still rejects
    // Secure cookies there, so the local session cookie is relaxed.
    const cookieOptions = { ...getSessionCookieOptions(req), secure: false, sameSite: "lax" as const };
    res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: ONE_YEAR_MS });
    res.redirect(302, "/dashboard");
  });

  app.get("/api/dev/logout", (req, res) => {
    res.clearCookie(COOKIE_NAME, { ...getSessionCookieOptions(req), secure: false, sameSite: "lax" as const });
    res.redirect(302, "/");
  });

  console.log("[dev-auth] local sign-in enabled at http://localhost:%s/api/dev/login", process.env.PORT || "3000");
}
