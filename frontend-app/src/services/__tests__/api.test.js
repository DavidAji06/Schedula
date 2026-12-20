import { describe, expect, it, vi } from "vitest";
import { loginUser, registerUser, fetchEvents, AUTH_EXPIRED_EVENT } from "../api";

const respond = (status, body, contentType = "application/json") =>
  vi.stubGlobal("fetch", vi.fn(async () => new Response(
    typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "Content-Type": contentType } },
  )));

describe("error messages", () => {
  it("uses a string detail as-is", async () => {
    respond(400, { detail: "Email already registered" });
    await expect(registerUser("a", "a@example.com", "password123")).rejects.toThrow("Email already registered");
  });

  it("turns FastAPI validation errors into readable text", async () => {
    respond(422, { detail: [{ loc: ["body", "email"], msg: "value is not a valid email address" }] });
    await expect(registerUser("a", "bad", "password123")).rejects.toThrow("email: value is not a valid email address");
  });

  it("falls back when the body isn't JSON", async () => {
    respond(500, "<html>Internal Server Error</html>", "text/html");
    await expect(loginUser("a@example.com", "pw")).rejects.toThrow("Login failed");
  });

  it("explains network failures", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    await expect(loginUser("a@example.com", "pw")).rejects.toThrow("Can't reach the server");
  });
});

describe("expired sessions", () => {
  it("clears the token and announces it on 401", async () => {
    localStorage.setItem("token", "old");
    const dispatch = vi.spyOn(window, "dispatchEvent");
    respond(401, { detail: "Could not validate credentials" });
    await expect(fetchEvents()).rejects.toThrow("session has expired");
    expect(localStorage.getItem("token")).toBeNull();
    expect(dispatch.mock.calls[0][0].type).toBe(AUTH_EXPIRED_EVENT);
  });
});
