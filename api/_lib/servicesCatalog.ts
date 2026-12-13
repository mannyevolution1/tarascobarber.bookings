import { SupabaseClient } from "@supabase/supabase-js";

export interface ServiceRecord {
  id: string;
  name: string;
  duration: string;
  durationMin: number;
  priceComeToMe: number;
  priceMobile: number;
}

export const DEFAULT_SERVICES: ServiceRecord[] = [
  {
    id: "haircut",
    name: "Haircut",
    duration: "45 min",
    durationMin: 45,
    priceComeToMe: 30,
    priceMobile: 45,
  },
  {
    id: "haircut-beard",
    name: "Haircut + Beard",
    duration: "60 min",
    durationMin: 60,
    priceComeToMe: 40,
    priceMobile: 55,
  },
  {
    id: "kids-haircut",
    name: "Kids Haircut",
    duration: "45 min",
    durationMin: 45,
    priceComeToMe: 25,
    priceMobile: 40,
  },
  {
    id: "haircut-eyebrows",
    name: "Haircut + Eyebrows",
    duration: "60 min",
    durationMin: 60,
    priceComeToMe: 35,
    priceMobile: 50,
  },
  {
    id: "haircut-beard-eyebrows",
    name: "Haircut + Beard + Eyebrows",
    duration: "60 min",
    durationMin: 60,
    priceComeToMe: 45,
    priceMobile: 60,
  },
  {
    id: "haircut-hot-towel",
    name: "Haircut + Hot Towel Shave",
    duration: "60 min",
    durationMin: 60,
    priceComeToMe: 50,
    priceMobile: 65,
  },
  {
    id: "haircut-design",
    name: "Haircut + Small Design",
    duration: "60 min",
    durationMin: 60,
    priceComeToMe: 35,
    priceMobile: 50,
  },
  {
    id: "beard-service",
    name: "Beard Service",
    duration: "30 min",
    durationMin: 30,
    priceComeToMe: 20,
    priceMobile: 35,
  },
  {
    id: "line-up",
    name: "Line Up",
    duration: "30 min",
    durationMin: 30,
    priceComeToMe: 15,
    priceMobile: 30,
  },
  {
    id: "father-son",
    name: "Father & Son",
    duration: "90 min",
    durationMin: 90,
    priceComeToMe: 55,
    priceMobile: 75,
  },
];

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
      priceMobile: Number(row.price_mobile),
    }));
  } catch {
    return DEFAULT_SERVICES;
  }
}
