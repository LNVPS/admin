import { describe, expect, it } from "vitest";
import { type EnhancedError, isAuthError, isPermissionError } from "./errorHandler";

function err(message: string, extra: Partial<EnhancedError> = {}): Error {
  return Object.assign(new Error(message), extra);
}

describe("isPermissionError", () => {
  it("matches by code", () => expect(isPermissionError(err("x", { errorCode: 403 }))).toBe(true));
  it("matches 403 in message", () => expect(isPermissionError(err("HTTP 403: no"))).toBe(true));
  it("matches Forbidden message", () => expect(isPermissionError(err("Forbidden"))).toBe(true));
  it("matches by reason", () => expect(isPermissionError(err("x", { errorReason: "Forbidden" }))).toBe(true));
  it("matches permission denied case insensitively", () =>
    expect(isPermissionError(err("Permission Denied for users"))).toBe(true));
  it("ignores ordinary 500", () =>
    expect(isPermissionError(err("Internal server error", { errorCode: 500 }))).toBe(false));
  it("ignores 401", () => expect(isPermissionError(err("x", { errorCode: 401 }))).toBe(false));
});

describe("isAuthError", () => {
  it("matches by code", () => expect(isAuthError(err("x", { errorCode: 401 }))).toBe(true));
  it("matches 401 in message", () => expect(isAuthError(err("HTTP 401"))).toBe(true));
  it("matches Unauthorized message", () => expect(isAuthError(err("Unauthorized"))).toBe(true));
  it("matches by reason", () => expect(isAuthError(err("x", { errorReason: "Unauthorized" }))).toBe(true));
  it("ignores ordinary 500", () => expect(isAuthError(err("Internal server error", { errorCode: 500 }))).toBe(false));
  it("ignores 403", () => expect(isAuthError(err("x", { errorCode: 403, errorReason: "Forbidden" }))).toBe(false));
});
