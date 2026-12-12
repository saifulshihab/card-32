import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "./config";

describe("loadConfig", () => {
  it("uses development defaults", () => {
    expect(loadConfig({})).toEqual({
      port: 5000,
      host: "0.0.0.0",
      nodeEnv: "development",
      allowedOrigins: ["http://localhost:5173", "http://127.0.0.1:5173"],
      logLevel: "info",
      trustProxy: false,
      sessionsPerMinute: 10,
    });
  });

  it("parses every variable", () => {
    expect(
      loadConfig({
        PORT: "8080",
        HOST: "127.0.0.1",
        NODE_ENV: "production",
        ALLOWED_ORIGINS: "https://card32.example, https://www.card32.example ,",
        LOG_LEVEL: "warn",
        TRUST_PROXY: "true",
        SESSIONS_PER_MINUTE: "100",
      }),
    ).toEqual({
      port: 8080,
      host: "127.0.0.1",
      nodeEnv: "production",
      allowedOrigins: ["https://card32.example", "https://www.card32.example"],
      logLevel: "warn",
      trustProxy: true,
      sessionsPerMinute: 100,
    });
  });

  it("requires ALLOWED_ORIGINS in production", () => {
    expect(() => loadConfig({ NODE_ENV: "production" })).toThrow(ConfigError);
    expect(() => loadConfig({ NODE_ENV: "production", ALLOWED_ORIGINS: " , " })).toThrow(
      /ALLOWED_ORIGINS: required in production/,
    );
  });

  it.each([
    [{ PORT: "abc" }, /PORT/],
    [{ PORT: "70000" }, /PORT/],
    [{ NODE_ENV: "staging" }, /NODE_ENV/],
    [{ LOG_LEVEL: "verbose" }, /LOG_LEVEL/],
    [{ TRUST_PROXY: "maybe" }, /TRUST_PROXY/],
    [{ SESSIONS_PER_MINUTE: "0" }, /SESSIONS_PER_MINUTE/],
  ])("rejects %j with a readable message", (env, message) => {
    expect(() => loadConfig(env)).toThrow(message);
  });
});
