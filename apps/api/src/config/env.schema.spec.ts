import { ConfigModule, ConfigService } from "@nestjs/config";
import { Test } from "@nestjs/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { envSchema } from "./env.schema";

describe("Nest environment validation", () => {
  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("PORT", "43198");
    vi.stubEnv("JWT_SECRET", "local-config-test-only");
    vi.stubEnv("OWNER_USERNAME", "config-test");
    vi.stubEnv("OWNER_PASSWORD_HASH", "unused-in-config-test");
    vi.stubEnv("DEEPSEEK_API_KEY", "unused-in-config-test");
    vi.stubEnv("COOKIE_DOMAIN", undefined);
    vi.stubEnv("COOKIE_PATH", undefined);
    vi.stubEnv("LOG_DIR", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // Exercise Nest's Standard Schema adapter without loading local .env files.
  function loadConfig() {
    return ConfigModule.forRoot({ validationSchema: envSchema, ignoreEnvFile: true });
  }

  it("accepts unrelated variables and applies Joi conversions and defaults", async () => {
    vi.stubEnv("UNRELATED_RUNTIME_OPTION", "extra");
    const app = await Test.createTestingModule({ imports: [loadConfig()] }).compile();
    try {
      const config = app.get(ConfigService);
      expect(config.get("PORT")).toBe(43198);
      expect(config.get("COOKIE_DOMAIN")).toBe("localhost");
      expect(config.get("COOKIE_PATH")).toBe("/");
      expect(config.get("LOG_DIR")).toBe("./logs");
    } finally {
      await app.close();
    }
  });

  it("reports invalid and missing fields together", async () => {
    vi.stubEnv("PORT", "invalid");
    vi.stubEnv("OWNER_USERNAME", undefined);
    const result = loadConfig();
    await expect(result).rejects.toThrow(/PORT/);
    await expect(result).rejects.toThrow(/OWNER_USERNAME/);
  });
});
