import { describe, it, expect } from "vitest";
import express from "express";
import request from "supertest";
import { securityHeaders, makeRateLimiter } from "./security.js";

describe("securityHeaders (helmet)", () => {
  it("sets hardening headers and strips X-Powered-By", async () => {
    const app = express();
    app.use(securityHeaders);
    app.get("/ping", (_req, res) => {
      res.json({ ok: true });
    });

    const res = await request(app).get("/ping");

    expect(res.status).toBe(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-dns-prefetch-control"]).toBeDefined();
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});

describe("makeRateLimiter", () => {
  it("allows requests up to the limit, then returns 429", async () => {
    const app = express();
    app.use("/login", makeRateLimiter(3, "slow down"));
    app.post("/login", (_req, res) => {
      res.status(200).json({ ok: true });
    });

    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) {
      const res = await request(app).post("/login");
      statuses.push(res.status);
    }

    expect(statuses.slice(0, 3)).toEqual([200, 200, 200]);
    expect(statuses[3]).toBe(429);
    expect(statuses[4]).toBe(429);
  });

  it("responds with the API error envelope on rejection", async () => {
    const app = express();
    app.use("/x", makeRateLimiter(1, "too many"));
    app.get("/x", (_req, res) => {
      res.json({ ok: true });
    });

    await request(app).get("/x"); // consume the single allowed request
    const blocked = await request(app).get("/x");

    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ success: false, error: "too many" });
  });

  it("exposes the standard (draft-7) RateLimit header", async () => {
    const app = express();
    app.use(makeRateLimiter(10, "x"));
    app.get("/", (_req, res) => {
      res.json({ ok: true });
    });

    const res = await request(app).get("/");

    // draft-7 combines the fields into a single `RateLimit` header.
    expect(res.headers["ratelimit"]).toBeDefined();
    expect(res.headers["ratelimit"]).toContain("limit=10");
    expect(res.headers["ratelimit"]).toContain("remaining=9");
  });
});
