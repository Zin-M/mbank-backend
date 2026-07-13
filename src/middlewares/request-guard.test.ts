import { describe, it, expect } from "vitest";
import express from "express";
import request from "supertest";
import { requestGuard } from "./request-guard.js";

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use(requestGuard);
  app.all("/api/thing/:id", (req, res) => {
    res.json({ ok: true, id: req.params.id, body: req.body });
  });
  return app;
}

describe("requestGuard", () => {
  it("allows a normal request through", async () => {
    const res = await request(makeApp())
      .post("/api/thing/abc123")
      .send({ amount: 100, note: "regular payment" });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it("blocks path traversal in the URL", async () => {
    const res = await request(makeApp()).get("/api/thing/..%2f..%2fetc%2fpasswd");

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, error: "Malformed request path" });
  });

  it("blocks a raw ../ traversal segment in the query string", async () => {
    // Query strings aren't path-normalized by the client, so raw `../` survives.
    const res = await request(makeApp()).get("/api/thing/abc?file=../../secret");
    expect(res.status).toBe(400);
  });

  it("blocks null bytes in the URL", async () => {
    const res = await request(makeApp()).get("/api/thing/file%00.txt");
    expect(res.status).toBe(400);
  });

  it("blocks prototype-pollution keys in the body", async () => {
    const res = await request(makeApp())
      .post("/api/thing/abc")
      .set("Content-Type", "application/json")
      .send('{"__proto__": {"isAdmin": true}}');

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Request contains disallowed keys");
  });

  it("blocks prototype-pollution keys nested in the body", async () => {
    const res = await request(makeApp())
      .post("/api/thing/abc")
      .set("Content-Type", "application/json")
      .send('{"profile": {"constructor": {"x": 1}}}');

    expect(res.status).toBe(400);
  });

  it("does not flag ordinary values that merely contain SQL-ish text", async () => {
    // A blocklist WAF would false-positive here; we rely on Prisma + Zod instead.
    const res = await request(makeApp())
      .post("/api/thing/abc")
      .send({ note: "Robert'); DROP TABLE users; -- and 1=1 OR SELECT" });

    expect(res.status).toBe(200);
  });
});
