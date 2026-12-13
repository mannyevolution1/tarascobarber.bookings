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
  "Costa Mesa",
  "East Long Beach",
  "North Long Beach",
  "Downtown Long Beach",
  "Lakewood",
  "Bellflower",
  "Norwalk",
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
  hours: string;
  unavailableSlots?: string;
}

export const BUSINESS_HOURS: BusinessDayHours[] = [
  {
    label: "Monday–Friday",
    hours: "3:00 PM–8:00 PM",
  },
  {
    label: "Saturday",
    hours: "10:00 AM–8:00 PM",
    unavailableSlots: "Unavailable: 3:00 PM–5:00 PM",
  },
  {
    label: "Sunday",
    hours: "10:00 AM–8:00 PM",
    unavailableSlots: "Unavailable: 3:00 PM–5:00 PM",
  },
];

export type ExperienceType = "studio" | "mobile";

export interface Booking {
  barberEmailSent?: boolean;
  customerEmailSent?: boolean;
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
  address?: string;
  city?: string;
  zipCode?: string;
  createdAt: string;
  status: "pending" | "approved" | "declined";
  totalPrice: number;
  travelFee: number;
}
