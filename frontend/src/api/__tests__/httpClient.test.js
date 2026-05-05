import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fetchJson } from "../httpClient";

describe("fetchJson", () => {
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function mockResponse({ ok = true, status = 200, body = null } = {}) {
    return {
      ok,
      status,
      json: vi.fn().mockResolvedValue(body),
    };
  }

  it("returns parsed JSON on a 200", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(mockResponse({ body: { hello: "world" } }));
    const result = await fetchJson("/api/x");
    expect(result).toEqual({ hello: "world" });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "/api/x",
      expect.objectContaining({
        credentials: "same-origin",
        headers: expect.objectContaining({ "Content-Type": "application/json" }),
      }),
    );
  });

  it("returns null on a 204", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(mockResponse({ status: 204 }));
    const result = await fetchJson("/api/x");
    expect(result).toBeNull();
  });

  it("throws Error with detail on a 401", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      mockResponse({ ok: false, status: 401, body: { detail: "Not authenticated" } }),
    );
    await expect(fetchJson("/api/x")).rejects.toThrow("Not authenticated");
  });

  it("throws Error with detail on a 403", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      mockResponse({ ok: false, status: 403, body: { detail: "Access denied" } }),
    );
    await expect(fetchJson("/api/x")).rejects.toThrow("Access denied");
  });

  it("surfaces friendly Gemini-busy 503 detail through the same path", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      mockResponse({
        ok: false,
        status: 503,
        body: { detail: "The AI assistant is temporarily busy. Please try again in a moment." },
      }),
    );
    await expect(fetchJson("/api/planning/assistant", { method: "POST" })).rejects.toThrow(
      "The AI assistant is temporarily busy. Please try again in a moment.",
    );
  });

  it("falls back to a generic message when the body has no detail", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(mockResponse({ ok: false, status: 500, body: {} }));
    await expect(fetchJson("/api/x")).rejects.toThrow("Request failed 500");
  });

  it("flattens array detail (FastAPI-style validation errors)", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      mockResponse({
        ok: false,
        status: 422,
        body: { detail: [{ msg: "field a is required" }, { msg: "field b must be int" }] },
      }),
    );
    await expect(fetchJson("/api/x")).rejects.toThrow(/field a is required.*field b must be int/);
  });
});
