import { createClient, SupabaseClient } from "@supabase/supabase-js";

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(url && key && /^https?:\/\//i.test(url));
}

export function getSupabaseAdmin(): SupabaseClient {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !key || !/^https?:\/\//i.test(url)) {
    throw new Error("Supabase server configuration is missing (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).");
  }

  if (!cachedClient) {
    cachedClient = createClient(url, key, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  return cachedClient;
}

export interface SupabaseErrorLike {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

export function formatSupabaseError(err: unknown): string {
  if (!err || typeof err !== "object") return String(err);
  const e = err as SupabaseErrorLike;
  return JSON.stringify({
    code: e.code ?? null,
    message: e.message ?? null,
    details: e.details ?? null,
    hint: e.hint ?? null,
  });
}

export function classifySupabaseError(
  err: unknown,
  fallbackMessage: string
): { status: number; message: string } {
  const e = (err && typeof err === "object" ? err : {}) as SupabaseErrorLike;
  const code = e.code || "";
  const msg = (e.message || "").toLowerCase();

  if (
    code === "PGRST205" ||
    code === "42P01" ||
    msg.includes("could not find the table") ||
    msg.includes("does not exist")
  ) {
    return {
      status: 503,
      message:
        "Supabase database tables are not initialized yet. Please run supabase/schema.sql in your Supabase SQL Editor.",
    };
  }

  if (
    code === "PGRST204" ||
    code === "42703" ||
    msg.includes("could not find the") ||
    msg.includes("column")
  ) {
    return {
      status: 503,
      message:
        "Supabase database schema is missing required columns. Please run supabase/schema.sql in your Supabase SQL Editor.",
    };
  }

  if (
    msg.includes("invalid api key") ||
    msg.includes("jwt") ||
    msg.includes("unauthorized") ||
    msg.includes("permission denied") ||
    code === "PGRST301" ||
    code === "42501"
  ) {
    return {
      status: 503,
      message:
        "Supabase server credentials were rejected. Please verify SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your environment secrets.",
    };
  }

  if (msg.includes("fetch failed") || msg.includes("enotfound") || msg.includes("econnrefused")) {
    return {
      status: 503,
      message: "Unable to reach Supabase. Please verify SUPABASE_URL is correct.",
    };
  }

  return {
    status: 500,
    message: fallbackMessage,
  };
}

// Fetch deterministic pages so annual totals and exports include older visits.
export async function readHistory(
  db: SupabaseClient,
  table: "bookings" | "customers" | "transactions" | "transaction_audit_logs",
  orderColumn: string
) {
  const rows: Record<string, unknown>[] = [];
  const pageSize = 500;
  while (true) {
    const { data, error } = await db.from(table).select("*")
      .order(orderColumn, { ascending: false }).order("id", { ascending: false })
      .range(rows.length, rows.length + pageSize - 1);
    if (error) return { data: null, error };
    rows.push(...data);
    if (data.length < pageSize) return { data: rows, error: null };
  }
}
