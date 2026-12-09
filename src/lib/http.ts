export interface FetchWithTimeoutOptions {
  timeoutMilliseconds?: number;
  retries?: number;
  retryStatusCodes?: readonly number[];
}

export async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit = {},
  options: FetchWithTimeoutOptions = {},
): Promise<Response> {
  const timeoutMilliseconds = options.timeoutMilliseconds ?? 10_000;
  const retries = options.retries ?? 1;
  const retryStatusCodes = options.retryStatusCodes ?? [500, 502, 503, 504];
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      timeoutMilliseconds,
    );

    try {
      const response = await fetchImpl(url, {
        ...init,
        signal: controller.signal,
      });

      if (
        attempt < retries &&
        retryStatusCodes.includes(response.status)
      ) {
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
        continue;
      }

      return response;
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
        continue;
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("The external request failed.");
}
