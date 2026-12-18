import type { SupabaseClient } from "@supabase/supabase-js";
import { SERVICES, type Service } from "../../src/data.js";
import { mobilePrice } from "../../src/pricing.js";

export type ServiceRecord = Service;
export const DEFAULT_SERVICES = SERVICES;

export async function getActiveServices(supabase: SupabaseClient | null): Promise<ServiceRecord[]> {
  if (!supabase) return DEFAULT_SERVICES;

  try {
    const { data, error } = await supabase
      .from("services_pricing")
      .select("id, name, duration, duration_min, price_come_to_me, price_mobile, sort_order")
      .order("sort_order", { ascending: true });

    if (error || !data || data.length === 0) {
      return DEFAULT_SERVICES;
    }

    return data.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      duration: String(row.duration),
      durationMin: Number(row.duration_min),
      priceComeToMe: Number(row.price_come_to_me),
      priceMobile: mobilePrice(Number(row.price_come_to_me)),
    }));
  } catch {
    return DEFAULT_SERVICES;
  }
}
