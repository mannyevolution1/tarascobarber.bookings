import type { BookingStatus, ExperienceType } from "./types/business";

export interface Service {
  id: string;
  name: string;
  duration: string;
  durationMin: number;
  priceComeToMe: number;
  priceMobile: number;
}

export const SERVICES: Service[] = [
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

export const SERVICE_AREAS: string[] = [
  "Orange County, CA",
  "Whittier, CA",
  "Norwalk, CA",
  "Long Beach, CA",
  "Costa Mesa, CA",
  "East Long Beach",
  "North Long Beach",
  "Downtown Long Beach",
  "Lakewood",
  "Bellflower",
  "Cerritos",
  "Downey",
  "Surrounding Areas",
];

export interface Policy {
  id: string;
  text: string;
}

export const POLICIES: Policy[] = [
  { id: "1", text: "Please arrive on time." },
  { id: "2", text: "Mobile appointments require a clean, safe, and well-lit workspace." },
  { id: "3", text: "Parking access is appreciated." },
  { id: "4", text: "Same-day appointments depend on availability." },
  { id: "5", text: "Please provide notice if you need to cancel or reschedule." },
];

export interface BusinessDayHours {
  label: string;
  location: string;
  hours: string;
  unavailableSlots?: string;
}

export const BUSINESS_HOURS: BusinessDayHours[] = [
  {
    label: "Monday–Friday",
    location: "Long Beach, California (In-Studio)",
    hours: "3:00 PM–8:00 PM",
  },
  {
    label: "Saturday",
    location: "Costa Mesa, California (Weekend Studio)",
    hours: "10:00 AM–8:00 PM",
    unavailableSlots: "Unavailable: 3:00 PM–5:00 PM",
  },
  {
    label: "Sunday",
    location: "Costa Mesa, California (Weekend Studio)",
    hours: "10:00 AM–8:00 PM",
    unavailableSlots: "Unavailable: 3:00 PM–5:00 PM",
  },
];

export type { ExperienceType };

export interface Booking {
  id: string;
  experience: ExperienceType;
  serviceId: string;
  serviceName?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM AM/PM
  fullName: string;
  phone: string;
  email: string;
  notes?: string;
  privateNotes?: string;
  address?: string;
  city?: string;
  zipCode?: string;
  serviceLocation?: string;
  serviceCity?: string;
  customerId?: string;
  rescheduledFrom?: string;
  createdAt: string;
  status: BookingStatus;
  barberEmailSent?: boolean;
  customerEmailSent?: boolean;
  totalPrice: number;
  travelFee: number;
}

export function getStudioLocationLabelForDate(
  dateIso: string,
  weekdayLoc = "Long Beach, California",
  weekendLoc = "Costa Mesa, California"
): string {
  if (!dateIso || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    return `${weekdayLoc} (Mon–Fri) · ${weekendLoc} (Sat–Sun)`;
  }
  const day = new Date(`${dateIso}T12:00:00Z`).getUTCDay();
  return day === 0 || day === 6 ? weekendLoc : weekdayLoc;
}
