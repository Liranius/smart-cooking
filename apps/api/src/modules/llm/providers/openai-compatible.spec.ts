import { afterEach, describe, expect, it, vi } from "vitest";
import { DeepSeekProvider } from "./deepseek.provider";
import { OpenAIProvider } from "./openai.provider";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe.each([
  { provider: new OpenAIProvider(), model: "gpt-4o-mini" },
  { provider: new DeepSeekProvider(), model: "deepseek-chat" },
])("$model SDK integration", ({ provider, model }) => {
  const options = {
    apiKey: "fixture-only",
    baseUrl: "https://fixture.invalid/v1",
    signal: new AbortController().signal,
  };

  it("preserves the chat request and returns the JSON message", async () => {
    const content = '{"recipeName":"测试菜"}';
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(Response.json({ choices: [{ message: { content } }] }));
    vi.stubGlobal("fetch", fetch);

    await expect(provider.generate("system", "user", options)).resolves.toBe(content);
    expect(fetch).toHaveBeenCalledTimes(1);
    const request = new Request(...fetch.mock.calls[0]);
    expect(request.url).toBe("https://fixture.invalid/v1/chat/completions");
    expect(request.method).toBe("POST");
    expect(request.headers.get("authorization")).toBe("Bearer fixture-only");
    await expect(request.json()).resolves.toMatchObject({
      model,
      temperature: 0.3,
      max_tokens: 4000,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: "system" },
        { role: "user", content: "user" },
      ],
    });
  });

  it("propagates authentication failures without retrying", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(Response.json({ error: { message: "denied" } }, { status: 401 }));
    vi.stubGlobal("fetch", fetch);
    await expect(provider.generate("system", "user", options)).rejects.toMatchObject({
      status: 401,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("honors cancellation before sending a request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    vi.stubGlobal("fetch", fetch);
    await expect(
      provider.generate("system", "user", { ...options, signal: AbortSignal.abort() }),
    ).rejects.toThrow(/abort/i);
    expect(fetch).not.toHaveBeenCalled();
  });
});
