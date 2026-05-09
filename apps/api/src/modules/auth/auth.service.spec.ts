import { describe, it, expect } from "vitest";
import { AuthService } from "./auth.service";
import { ConfigService } from "@nestjs/config";

describe("AuthService", () => {
  function makeService(getImpl: (key: string) => unknown): AuthService {
    const config = { get: getImpl } as ConfigService;
    return new AuthService(config);
  }

  it("returns null for wrong username", async () => {
    const service = makeService((key: string) => {
      if (key === "OWNER_USERNAME") return "admin";
      if (key === "OWNER_PASSWORD_HASH") return "$argon2id$hash";
      return undefined;
    });

    const result = await service.validateUser("wronguser", "password");
    expect(result).toBeNull();
  });

  it("throws when env vars are not configured", async () => {
    const service = makeService(() => undefined);

    await expect(
      service.validateUser("admin", "password"),
    ).rejects.toThrow("OWNER_USERNAME or OWNER_PASSWORD_HASH not configured");
  });
});
