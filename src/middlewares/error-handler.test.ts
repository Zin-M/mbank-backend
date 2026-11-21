import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";
import { z } from "zod";
import { errorHandler } from "./error-handler.js";
import { HttpError } from "../utils/http-error.js";

function appThrowing(err: unknown) {
  const app = express();
  app.use(express.json());
  app.get("/boom", () => {
    throw err;
  });
  app.post("/echo", (req, res) => {
    res.json({ ok: true, body: req.body });
  });
  app.use(errorHandler);
  return app;
}

describe("errorHandler", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("UT-E1 hides internal details of unexpected errors (SEC-16)", async () => {
    const leaky = new Error(
      "Invalid `tx.transaction.create()` invocation in /Users/someone/app/src/x.repository.ts:161:48",
    );
    const res = await request(appThrowing(leaky)).get("/boom");

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ success: false, error: "An unexpected error occurred" });
    expect(JSON.stringify(res.body)).not.toContain("/Users/");
  });

  it("UT-E2 keeps the status and message of an HttpError", async () => {
    const res = await request(appThrowing(new HttpError(404, "Recipient account not found"))).get("/boom");

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, error: "Recipient account not found" });
  });

  it("UT-E3 returns 400 with field details for validation errors", async () => {
    let zodError: unknown;
    try {
      z.object({ amount: z.number() }).parse({});
    } catch (e) {
      zodError = e;
    }
    const res = await request(appThrowing(zodError)).get("/boom");

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Validation failed");
    expect(res.body.message).toContain("amount");
  });

  it("UT-E4 returns 400 for a malformed JSON body", async () => {
    const res = await request(appThrowing(null))
      .post("/echo")
      .set("Content-Type", "application/json")
      .send('{"amount": ');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, error: "Invalid JSON body" });
  });
});
