export interface OpenAIChatFallback {
  apiUrl: string;
  apiKey: string;
  model?: string;
}

const shouldFallbackStatus = (status: number) =>
  status === 401 || status === 402 || status === 403 || status === 404 || status === 429 || status >= 500;

export function hasImageUrls(messages: Array<{ content: unknown }>): boolean {
  return messages.some(
    (message) => Array.isArray(message.content) && message.content.some((part: { type?: string }) => part?.type === "image_url"),
  );
}

export async function sendWithFallbacks(params: {
  send: (url: string, init: RequestInit) => Promise<Response>;
  pathSuffix: string;
  apiUrl: string;
  apiKey: string;
  payload: string;
  fallbacks?: OpenAIChatFallback[];
  buildPayloadFor: (model: string) => string;
  messages: Array<{ content: unknown }>;
  signal: AbortSignal;
  toError: (status: number, body: string, activeUrl: string, activeKey: string) => Error;
}): Promise<{ response: Response; activeUrl: string; activeKey: string }> {
  const imageRedirect = hasImageUrls(params.messages) ? { redirect: "error" as const } : {};
  const attempt = (targetUrl: string, targetKey: string, targetBody: string) =>
    params.send(`${targetUrl}/${params.pathSuffix}`, {
      method: "POST",
      ...imageRedirect,
      headers: { authorization: `Bearer ${targetKey}`, "content-type": "application/json" },
      body: targetBody,
      signal: params.signal,
    });

  let activeUrl = params.apiUrl;
  let activeKey = params.apiKey;
  let response: Response | null = null;
  let primaryError: Error | null = null;

  try {
    response = await attempt(activeUrl, activeKey, params.payload);
  } catch (err) {
    if (params.signal.aborted) throw err;
    primaryError = err instanceof Error ? err : new Error(String(err));
  }

  if (response && !response.ok) {
    const errBody = await response.text().catch(() => "");
    primaryError = params.toError(response.status, errBody, activeUrl, activeKey);
    if (!shouldFallbackStatus(response.status) || !params.fallbacks?.length) {
      throw primaryError;
    }
    response = null;
  }

  if (!response && params.fallbacks?.length && !params.signal.aborted) {
    for (const fallback of params.fallbacks) {
      if (!fallback.apiKey || !fallback.apiUrl) continue;
      const fbBody = fallback.model ? params.buildPayloadFor(fallback.model) : params.payload;
      try {
        const fbResponse = await attempt(fallback.apiUrl, fallback.apiKey, fbBody);
        if (fbResponse.ok) {
          activeUrl = fallback.apiUrl;
          activeKey = fallback.apiKey;
          response = fbResponse;
          primaryError = null;
          break;
        }
        void fbResponse.body?.cancel();
      } catch {
        // Try next fallback provider.
      }
    }
  }

  if (!response) throw primaryError ?? new Error("upstream request failed");
  return { response, activeUrl, activeKey };
}
