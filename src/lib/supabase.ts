const SUPABASE_URL =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
  "https://lrkfbalgkfucrjbwrded.supabase.co";

const SUPABASE_KEY =
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
  "sb_publishable_8RRSIFmvrjazi4hfjk7ExA_XlhwR3fJ";

export interface SupabaseFeedbackRow {
  id: string;
  name: string;
  rating: number;
  message: string;
  created_at: string;
}

function supabaseHeaders(): Record<string, string> {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    "Content-Type": "application/json",
  };
}

export async function fetchSupabaseFeedback(): Promise<SupabaseFeedbackRow[]> {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/feedback?select=id,name,rating,message,created_at&order=created_at.desc&limit=10`,
    { headers: supabaseHeaders() },
  );
  if (!res.ok) return [];
  const rows = (await res.json()) as unknown;
  return Array.isArray(rows) ? (rows as SupabaseFeedbackRow[]) : [];
}

export async function submitSupabaseFeedback(input: {
  name: string;
  rating: number;
  message: string;
}): Promise<SupabaseFeedbackRow | null> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/feedback`, {
    method: "POST",
    headers: {
      ...supabaseHeaders(),
      Prefer: "return=representation",
    },
    body: JSON.stringify({
      name: input.name.trim() || "Anonymous",
      rating: Math.min(5, Math.max(1, Math.round(input.rating))),
      message: input.message.trim(),
    }),
  });
  if (!res.ok) return null;
  const rows = (await res.json()) as unknown;
  return Array.isArray(rows) && rows[0] ? (rows[0] as SupabaseFeedbackRow) : null;
}
