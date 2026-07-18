import { beforeEach, describe, expect, it } from "vitest";
import { signAuthCode, verifyAuthCode, timingSafeEqualString } from "@/lib/oauthCode";

describe("signAuthCode / verifyAuthCode", () => {
  beforeEach(() => {
    process.env.STASH_MCP_TOKEN = "test-secret-for-unit-tests";
  });

  it("round-trips a valid, unexpired code", () => {
    const payload = { code_challenge: "abc123", redirect_uri: "https://example.com/callback", exp: Date.now() + 60_000 };
    const code = signAuthCode(payload);
    expect(verifyAuthCode(code)).toEqual(payload);
  });

  it("rejects an expired code", () => {
    const payload = { code_challenge: "abc123", redirect_uri: "https://example.com/callback", exp: Date.now() - 1000 };
    const code = signAuthCode(payload);
    expect(verifyAuthCode(code)).toBeNull();
  });

  it("rejects a tampered payload (signature mismatch)", () => {
    const payload = { code_challenge: "abc123", redirect_uri: "https://example.com/callback", exp: Date.now() + 60_000 };
    const code = signAuthCode(payload);
    const [body, sig] = code.split(".");
    const tamperedBody = Buffer.from(JSON.stringify({ ...payload, redirect_uri: "https://evil.example/callback" })).toString("base64url");
    expect(verifyAuthCode(`${tamperedBody}.${sig}`)).toBeNull();
  });

  it("rejects a code signed with a different secret", () => {
    const payload = { code_challenge: "abc123", redirect_uri: "https://example.com/callback", exp: Date.now() + 60_000 };
    const code = signAuthCode(payload);
    process.env.STASH_MCP_TOKEN = "a-different-secret";
    expect(verifyAuthCode(code)).toBeNull();
  });

  it("rejects malformed input", () => {
    expect(verifyAuthCode("not-a-real-code")).toBeNull();
    expect(verifyAuthCode(null)).toBeNull();
    expect(verifyAuthCode(undefined)).toBeNull();
    expect(verifyAuthCode(12345)).toBeNull();
  });

  it("rejects a signature of the wrong length without throwing", () => {
    const payload = { code_challenge: "abc123", redirect_uri: "https://example.com/callback", exp: Date.now() + 60_000 };
    const code = signAuthCode(payload);
    const [body] = code.split(".");
    expect(() => verifyAuthCode(`${body}.short`)).not.toThrow();
    expect(verifyAuthCode(`${body}.short`)).toBeNull();
  });
});

describe("timingSafeEqualString", () => {
  it("returns true for identical strings", () => {
    expect(timingSafeEqualString("same-value", "same-value")).toBe(true);
  });

  it("returns false for different strings of the same length", () => {
    expect(timingSafeEqualString("aaaaaaaaaa", "bbbbbbbbbb")).toBe(false);
  });

  it("returns false for different-length strings without throwing", () => {
    expect(() => timingSafeEqualString("short", "a-much-longer-string")).not.toThrow();
    expect(timingSafeEqualString("short", "a-much-longer-string")).toBe(false);
  });

  it("returns false comparing against an empty string", () => {
    expect(timingSafeEqualString("", "nonempty")).toBe(false);
    expect(timingSafeEqualString("nonempty", "")).toBe(false);
  });
});
