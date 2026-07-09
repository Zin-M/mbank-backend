import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import type { RequestHandler, Router } from "express";
import config from "../config/index.js";
import { tierEvaluationQueue } from "../jobs/tier-evaluation/tier-evaluation.queue.js";

/** Base path the Bull-Board UI is mounted at. */
export const BULL_BOARD_PATH = "/admin/queues";

/**
 * Build the Bull-Board dashboard router, wired to every background queue. Mounted
 * behind `bullBoardBasicAuth` in app.ts.
 */
export function buildBullBoardRouter(): Router {
  const serverAdapter = new ExpressAdapter();
  serverAdapter.setBasePath(BULL_BOARD_PATH);

  createBullBoard({
    queues: [new BullMQAdapter(tierEvaluationQueue)],
    serverAdapter,
  });

  return serverAdapter.getRouter();
}

/**
 * HTTP Basic Auth guard for the dashboard. Browsers send credentials on every
 * request after the prompt, which suits a back-office UI better than bearer tokens.
 * Credentials come from BULL_BOARD_USER / BULL_BOARD_PASS — change them in production.
 */
export const bullBoardBasicAuth: RequestHandler = (req, res, next) => {
  const header = req.headers.authorization ?? "";
  const [scheme, encoded] = header.split(" ");

  if (scheme === "Basic" && encoded) {
    const decoded = Buffer.from(encoded, "base64").toString("utf8");
    const sep = decoded.indexOf(":");
    const user = decoded.slice(0, sep);
    const pass = decoded.slice(sep + 1);

    if (user === config.BULL_BOARD_USER && pass === config.BULL_BOARD_PASS) {
      next();
      return;
    }
  }

  res.set("WWW-Authenticate", 'Basic realm="MBank Queues"');
  res.status(401).send("Authentication required");
};
