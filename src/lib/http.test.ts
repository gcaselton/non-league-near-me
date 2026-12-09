import { describe, expect, it, vi } from "vitest";
import { fetchWithTimeout } from "@/lib/http";

describe("fetchWithTimeout", () => {
  it("retries retryable upstream status codes", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("unavailable", { status: 503 }))
      .mockResolvedValueOnce(new Response("ok", { status: 200 }));

    const response = await fetchWithTimeout(
      fetchMock,
      "https://example.test",
      {},
      { timeoutMilliseconds: 100, retries: 1 },
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry 429 responses", async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () => new Response("limited", { status: 429 }),
    );

    const response = await fetchWithTimeout(
      fetchMock,
      "https://example.test",
      {},
      { timeoutMilliseconds: 100, retries: 1 },
    );

    expect(response.status).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
