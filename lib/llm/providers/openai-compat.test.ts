import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createOpenAICompatProvider } from "@/lib/llm/providers/openai-compat";

const schema = z.object({ answer: z.string() });

function completion(content: string) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ choices: [{ message: { content } }] }),
    text: async () => "",
  };
}

function error(status: number, body: string) {
  return { ok: false, status, json: async () => ({}), text: async () => body };
}

const bodyOf = (call: number, mock: ReturnType<typeof vi.fn>) =>
  JSON.parse((mock.mock.calls[call][1] as RequestInit).body as string);

afterEach(() => vi.unstubAllGlobals());

describe("openai-compat provider", () => {
  it("posts to /chat/completions with the role's model + bearer auth", async () => {
    const fetchMock = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) =>
        completion('{"answer":"42"}'),
    );
    vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);

    const llm = createOpenAICompatProvider({
      name: "gemini",
      baseURL: "https://example/v1beta/openai",
      apiKey: "secret",
      models: { fast: ["model-fast"], smart: ["model-smart"] },
    });

    const out = await llm.structured({
      role: "fast",
      system: "s",
      prompt: "p",
      schema,
      schemaName: "t",
    });

    expect(out).toEqual({ answer: "42" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://example/v1beta/openai/chat/completions");
    const body = JSON.parse((init as RequestInit).body as string);
    expect(body.model).toBe("model-fast");
    expect(body.response_format.type).toBe("json_schema");
    expect((init as RequestInit).headers).toMatchObject({
      authorization: "Bearer secret",
    });
  });

  it("falls back to json_object mode when json_schema is rejected (same model)", async () => {
    let call = 0;
    const fetchMock = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) => {
        call += 1;
        return call === 1
          ? error(400, "response_format not supported")
          : completion('{"answer":"ok"}');
      },
    );
    vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);

    const llm = createOpenAICompatProvider({
      name: "openrouter",
      baseURL: "https://openrouter/api/v1",
      apiKey: "k",
      models: { fast: ["f"], smart: ["s"] },
    });

    const out = await llm.structured({
      role: "smart",
      system: "s",
      prompt: "p",
      schema,
      schemaName: "t",
    });

    expect(out).toEqual({ answer: "ok" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodyOf(0, fetchMock).response_format.type).toBe("json_schema");
    expect(bodyOf(0, fetchMock).model).toBe("s"); // still the same model
    expect(bodyOf(1, fetchMock).response_format.type).toBe("json_object");
  });

  it("retries the SAME model on a per-minute rate limit, no switch", async () => {
    let call = 0;
    const fetchMock = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) => {
        call += 1;
        return call === 1
          ? error(429, "Resource exhausted: requests per minute")
          : completion('{"answer":"ok"}');
      },
    );
    vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);

    const onNotice = vi.fn();
    const llm = createOpenAICompatProvider({
      name: "gemini",
      baseURL: "https://g/v1beta/openai",
      apiKey: "k",
      models: { fast: ["primary", "fallback"], smart: ["primary"] },
    });

    const out = await llm.structured({
      role: "fast",
      system: "s",
      prompt: "p",
      schema,
      schemaName: "t",
      onNotice,
    });

    expect(out).toEqual({ answer: "ok" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodyOf(0, fetchMock).model).toBe("primary");
    expect(bodyOf(1, fetchMock).model).toBe("primary"); // retried, not switched
    expect(onNotice).not.toHaveBeenCalled();
  });

  it("switches model immediately on a per-day quota error", async () => {
    let call = 0;
    const fetchMock = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) => {
        call += 1;
        return call === 1
          ? error(429, "You exceeded your quota: requests per day")
          : completion('{"answer":"ok"}');
      },
    );
    vi.stubGlobal("fetch", fetchMock as unknown as typeof fetch);

    const onNotice = vi.fn();
    const llm = createOpenAICompatProvider({
      name: "gemini",
      baseURL: "https://g/v1beta/openai",
      apiKey: "k",
      models: { fast: ["primary", "fallback"], smart: ["primary"] },
    });

    const out = await llm.structured({
      role: "fast",
      system: "s",
      prompt: "p",
      schema,
      schemaName: "t",
      onNotice,
    });

    expect(out).toEqual({ answer: "ok" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(bodyOf(0, fetchMock).model).toBe("primary"); // tried once, no retry
    expect(bodyOf(1, fetchMock).model).toBe("fallback"); // switched immediately
    expect(onNotice).toHaveBeenCalledWith(
      expect.objectContaining({ type: "model-fallback", from: "primary", to: "fallback" }),
    );
  });
});
