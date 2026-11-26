export interface BufferChannel {
  id: string;
  name: string;
  service: string;
  username?: string;
}

export interface BufferPostInput {
  token: string;
  channelIds: string[];
  text: string;
  mediaUrl?: string;
  scheduledAt?: string;
  now?: boolean;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}

export interface BufferPostResult {
  ok: boolean;
  message: string;
  updates?: Array<{ id?: string; channelId?: string; status?: string }>;
}

const BUFFER_TIMEOUT_MS = 30_000;

export async function listBufferChannels(input: {
  token: string;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}): Promise<BufferChannel[]> {
  const token = input.token.trim();
  if (!token) throw new Error("Buffer API token is not configured.");
  const fetchImpl = input.fetchImpl ?? fetch;
  const signal = input.signal
    ? AbortSignal.any([input.signal, AbortSignal.timeout(BUFFER_TIMEOUT_MS)])
    : AbortSignal.timeout(BUFFER_TIMEOUT_MS);

  // Try Buffer REST API v1 first
  const restRes = await fetchImpl("https://api.bufferapp.com/1/profiles.json", {
    method: "GET",
    headers: { authorization: `Bearer ${token}` },
    signal,
  });

  if (restRes.ok) {
    const data = (await restRes.json()) as Array<Record<string, unknown>>;
    if (Array.isArray(data)) {
      return data.map((p) => ({
        id: String(p.id ?? ""),
        name: String(p.formatted_username ?? p.service_username ?? p.id ?? ""),
        service: String(p.service ?? "unknown"),
        ...(typeof p.service_username === "string" ? { username: p.service_username } : {}),
      }));
    }
  }

  // Fallback to Buffer GraphQL API
  const gqlRes = await fetchImpl("https://api.buffer.com/graphql", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      query: "{ account { organizations { channels { id name service } } } }",
    }),
    signal,
  });

  if (gqlRes.ok) {
    const gqlData = (await gqlRes.json()) as {
      data?: { account?: { organizations?: Array<{ channels?: Array<Record<string, unknown>> }> } };
      errors?: Array<{ message?: string }>;
    };
    const orgs = gqlData.data?.account?.organizations;
    if (Array.isArray(orgs)) {
      return orgs.flatMap((org) =>
        (org.channels ?? []).map((ch) => ({
          id: String(ch.id ?? ""),
          name: String(ch.name ?? ch.id ?? ""),
          service: String(ch.service ?? "unknown"),
        })),
      );
    }
    if (gqlData.errors?.length) {
      throw new Error(`Buffer API error: ${gqlData.errors[0]?.message ?? "unknown error"}`);
    }
  }

  const errText = await restRes.text().catch(() => "");
  throw new Error(`Buffer channel lookup failed (HTTP ${restRes.status})${errText ? `: ${errText.slice(0, 200)}` : ""}`);
}

export async function createBufferPost(input: BufferPostInput): Promise<BufferPostResult> {
  const token = input.token.trim();
  if (!token) throw new Error("Buffer API token is not configured.");
  if (!input.channelIds.length) throw new Error("At least one Buffer channel ID is required.");
  const fetchImpl = input.fetchImpl ?? fetch;
  const signal = input.signal
    ? AbortSignal.any([input.signal, AbortSignal.timeout(BUFFER_TIMEOUT_MS)])
    : AbortSignal.timeout(BUFFER_TIMEOUT_MS);

  const params = new URLSearchParams();
  params.set("text", input.text);
  for (const id of input.channelIds) {
    params.append("profile_ids[]", id);
  }
  if (input.now !== undefined) params.set("now", input.now ? "true" : "false");
  if (input.scheduledAt) params.set("scheduled_at", input.scheduledAt);
  if (input.mediaUrl) params.set("media[link]", input.mediaUrl);

  const restRes = await fetchImpl("https://api.bufferapp.com/1/updates/create.json", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
    signal,
  });

  if (restRes.ok) {
    const json = (await restRes.json()) as {
      success?: boolean;
      message?: string;
      updates?: Array<{ id?: string; profile_id?: string; status?: string }>;
    };
    return {
      ok: json.success !== false,
      message: json.message ?? `Scheduled post to ${input.channelIds.length} Buffer channel(s).`,
      updates: json.updates?.map((u) => ({ id: u.id, channelId: u.profile_id, status: u.status })),
    };
  }

  // Fallback to Buffer GraphQL API
  const gqlRes = await fetchImpl("https://api.buffer.com/graphql", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      query: `mutation CreatePost($input: CreatePostInput!) {
        createPost(input: $input) {
          ... on PostActionSuccess { post { id status } }
          ... on MutationError { message }
        }
      }`,
      variables: {
        input: {
          text: input.text,
          channelId: input.channelIds[0],
          schedulingType: input.now ? "automatic" : "customScheduled",
          ...(input.scheduledAt ? { dueAt: input.scheduledAt } : {}),
          ...(input.mediaUrl ? { assets: { videos: [{ url: input.mediaUrl }] } } : {}),
        },
      },
    }),
    signal,
  });

  if (gqlRes.ok) {
    const gqlData = (await gqlRes.json()) as {
      data?: { createPost?: { post?: { id?: string; status?: string }; message?: string } };
      errors?: Array<{ message?: string }>;
    };
    const res = gqlData.data?.createPost;
    if (res?.post) {
      return {
        ok: true,
        message: `Created Buffer post ${res.post.id ?? ""} (${res.post.status ?? "queued"}).`,
        updates: [{ id: res.post.id, channelId: input.channelIds[0], status: res.post.status }],
      };
    }
    if (res?.message || gqlData.errors?.length) {
      throw new Error(`Buffer error: ${res?.message ?? gqlData.errors?.[0]?.message ?? "unknown error"}`);
    }
  }

  const errText = await restRes.text().catch(() => "");
  throw new Error(`Buffer post failed (HTTP ${restRes.status})${errText ? `: ${errText.slice(0, 200)}` : ""}`);
}
