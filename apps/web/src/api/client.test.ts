import { afterEach, describe, expect, it, vi } from "vitest";
import { authApi } from "./client";

afterEach(() => vi.unstubAllGlobals());

describe("认证客户端", () => {
  it("向部署子路径发送会话 cookie，并保留 API 返回的错误", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        Response.json({ code: "UNAUTHORIZED", message: "请登录" }, { status: 401 }),
      );
    vi.stubGlobal("fetch", fetch);

    await expect(authApi.me()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "请登录",
      status: 401,
    });
    expect(fetch).toHaveBeenCalledWith(
      "/smart-cooking/api/auth/me",
      expect.objectContaining({ credentials: "include" }),
    );
  });

  it("接受退出登录接口返回的空响应", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(authApi.logout()).resolves.toBeUndefined();
  });
});
