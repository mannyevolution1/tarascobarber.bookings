import { withTip } from "../../src/pricing.js";
import { Resend } from "resend";
import { escapeHtml } from "./validation.js";
import { resolveAppointmentLocation } from "./settings.js";
import type {
  BookingStatus,
  BusinessSettings,
} from "../../src/types/business.js";

export interface SavedBookingRecord {
  id: string;
  experience: "studio" | "mobile";
  service_id: string;
  service_name: string;
  booking_date: string;
  booking_time: string;
  full_name: string;
  phone: string;
  email: string;
  notes: string | null;
  private_notes?: string | null;
  address: string | null;
  city: string | null;
  zip_code: string | null;
  status: BookingStatus;
  total_price: number;
  requested_tip?: number;
  travel_fee: number;
  service_location?: string | null;
  service_city?: string | null;
  customer_id?: string | null;
  rescheduled_from?: string | null;
  barber_email_sent?: boolean;
  customer_email_sent?: boolean;
  created_at: string;
}

export interface EmailSendResult {
  barberEmailSent: boolean;
  customerEmailSent: boolean;
  warnings: string[];
}

export interface EmailPayload {
  from: string;
  to: string[];
  replyTo: string;
  subject: string;
  html: string;
  text: string;
}

export type EmailSender = (
  payload: EmailPayload,
  options?: { idempotencyKey?: string }
) => Promise<{ error?: { message?: string } | null }>;

export function isResendConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() &&
      process.env.BARBER_EMAIL?.trim() &&
      process.env.FROM_EMAIL?.trim()
  );
}

export async function sendBookingEmails(
  booking: SavedBookingRecord,
  serviceDuration: string,
  customSender?: EmailSender,
  settings?: BusinessSettings
): Promise<EmailSendResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const barberEmail = process.env.BARBER_EMAIL?.trim();
  const fromEmail = process.env.FROM_EMAIL?.trim();

  if (!customSender && (!apiKey || !barberEmail || !fromEmail)) {
    return {
      barberEmailSent: Boolean(booking.barber_email_sent),
      customerEmailSent: Boolean(booking.customer_email_sent),
      warnings: ["Email notification environment variables are not fully configured."],
    };
  }

  const effectiveBarberEmail = barberEmail || "christian.larakdp@icloud.com";
  const effectiveFromEmail = fromEmail || "bookings@tarasco.alcantarmanuel.com";

  const sendFn: EmailSender =
    customSender ??
    (async (payload, options) => {
      const resend = new Resend(apiKey!);
      const result = await resend.emails.send(payload, options);
      return { error: result.error };
    });

  const warnings: string[] = [];
  const isApproved = booking.status === "approved";

  const experienceLabel =
    booking.experience === "studio"
      ? "In-Studio (En mi ubicación)"
      : "Mobile Service (A domicilio)";

  const resolvedLoc = resolveAppointmentLocation({
    dateIso: booking.booking_date,
    experience: booking.experience,
    settings,
    address: booking.address,
    city: booking.city,
    zipCode: booking.zip_code,
  });

  const fullAddress = booking.service_location || resolvedLoc.serviceLocation;

  const safeId = escapeHtml(booking.id);
  const safeName = escapeHtml(booking.full_name);
  const safePhone = escapeHtml(booking.phone);
  const safeEmail = escapeHtml(booking.email);
  const safeService = escapeHtml(booking.service_name);
  const safeDuration = escapeHtml(serviceDuration);
  const safeDate = escapeHtml(booking.booking_date);
  const safeTime = escapeHtml(booking.booking_time);
  const safeAddress = escapeHtml(fullAddress);
  const safeNotes = booking.notes ? escapeHtml(booking.notes) : "None provided";
  const safeBarberEmail = escapeHtml(effectiveBarberEmail);

  const baseRate = Number(booking.total_price) - Number(booking.travel_fee);
  const tip = Number(booking.requested_tip ?? 0);
  const amountDue = withTip(Number(booking.total_price), tip).toFixed(2);
  const pricingText = [
    `Service rate: $${baseRate.toFixed(2)}`,
    ...(booking.experience === "mobile" ? [`Driving fee: $${booking.travel_fee}`] : []),
    ...(tip > 0 ? [`Tip / Propina: $${tip.toFixed(2)}`] : []),
    `Total Price: $${amountDue}`,
  ];
  const pricingRows = `<tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Base Service Rate</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-family:monospace;font-size:13px;text-align:right;">$${baseRate}</td></tr>
          ${
            booking.experience === "mobile"
              ? `<tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Mobile Travel Fee</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-family:monospace;font-size:13px;text-align:right;">$${booking.travel_fee}</td></tr>`
              : ""
          }
          ${tip > 0 ? `<tr><td style="padding:10px 14px;color:#ccc">Tip / Propina</td><td style="padding:10px 14px;text-align:right">$${tip.toFixed(2)}</td></tr>` : ""}
          <tr><td style="padding:12px 14px;color:#ffffff;font-weight:700;font-size:13px;text-transform:uppercase;">Total Price</td><td style="padding:12px 14px;color:#B11226;font-family:monospace;font-weight:800;font-size:18px;text-align:right;">$${amountDue}</td></tr>`;

  const statusLabel = isApproved ? "Confirmed" : "Pending Confirmation";
  const statusColor = isApproved ? "#22c55e" : "#eab308";

  // 1. Barber notification email (Reply-To set to customer's email for direct replies)
  const barberHtml = `
    <div style="background-color:#050505;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:32px 16px;">
      <div style="max-width:600px;margin:0 auto;background-color:#0B0B0B;border:1px solid #222222;border-top:3px solid #B11226;padding:28px;">
        <p style="margin:0 0 6px 0;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#B11226;font-weight:700;">
          ${isApproved ? "NEW CONFIRMED APPOINTMENT" : "NEW BOOKING REQUEST • PENDING CONFIRMATION"}
        </p>
        <h1 style="margin:0 0 20px 0;font-size:24px;letter-spacing:0.04em;text-transform:uppercase;color:#ffffff;">
          Tarasco Barber Shop
        </h1>

        <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#A1A1A1;">
          ${
            isApproved
              ? `A new appointment has been automatically verified and saved as <strong style="color:#ffffff;">Confirmed</strong>.`
              : `A new appointment request has been saved as <strong style="color:#ffffff;">Pending</strong>.`
          } Reply directly to this email to message <strong style="color:#ffffff;">${safeName}</strong>, or manage payment &amp; status in your Admin Dashboard.
        </p>

        <table style="width:100%;border-collapse:collapse;background-color:#111111;border:1px solid #222222;margin-bottom:20px;">
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Reference ID</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#B11226;font-family:monospace;font-weight:700;font-size:13px;text-align:right;">${safeId}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Status</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:${statusColor};font-weight:700;font-size:12px;text-transform:uppercase;text-align:right;">${statusLabel}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Customer</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-weight:700;font-size:13px;text-align:right;">${safeName}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Phone</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-size:13px;text-align:right;">${safePhone}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Email</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-size:13px;text-align:right;">${safeEmail}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Experience</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-weight:600;font-size:13px;text-align:right;">${escapeHtml(experienceLabel)}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Service</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-weight:600;font-size:13px;text-align:right;">${safeService} (${safeDuration})</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Date &amp; Time</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#B11226;font-family:monospace;font-weight:700;font-size:13px;text-align:right;">${safeDate} at ${safeTime}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Location</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-size:13px;text-align:right;">${safeAddress}</td></tr>
          ${pricingRows}
        </table>

        <div style="background-color:#111111;border:1px solid #222222;padding:14px;margin-bottom:16px;">
          <p style="margin:0 0 6px 0;font-size:11px;text-transform:uppercase;letter-spacing:0.15em;color:#A1A1A1;">Client Notes</p>
          <p style="margin:0;font-size:13px;line-height:1.5;color:#ffffff;">${safeNotes}</p>
        </div>

        <p style="margin:0;font-size:11px;color:#777777;">
          Accepted Payments at Service: Apple Pay, Zelle, Cash App. Hit "Reply" to respond directly to ${safeName} (${safeEmail}).
        </p>
      </div>
    </div>
  `;

  const barberText = [
    `${isApproved ? "NEW CONFIRMED APPOINTMENT" : "NEW BOOKING REQUEST"} (${booking.id})`,
    `Tarasco Barber Shop`,
    ``,
    `Status: ${statusLabel}`,
    `Customer: ${booking.full_name}`,
    `Phone: ${booking.phone}`,
    `Email: ${booking.email}`,
    `Experience: ${experienceLabel}`,
    `Service: ${booking.service_name} (${serviceDuration})`,
    `Date & Time: ${booking.booking_date} at ${booking.booking_time}`,
    `Location: ${fullAddress}`,
    ...pricingText,
    `Payment: Collected directly at time of service (Apple Pay, Zelle, or Cash App)`,
    `Notes: ${booking.notes || "None provided"}`,
    ``,
    `Reply directly to this email to contact the customer.`,
  ].join("\n");

  // 2. Customer confirmation / receipt email (Reply-To set to barber's email)
  const customerHtml = `
    <div style="background-color:#050505;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:32px 16px;">
      <div style="max-width:600px;margin:0 auto;background-color:#0B0B0B;border:1px solid #222222;border-top:3px solid #B11226;padding:28px;">
        <p style="margin:0 0 6px 0;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#B11226;font-weight:700;">
          ${isApproved ? "APPOINTMENT CONFIRMED · CITA CONFIRMADA" : "BOOKING REQUEST RECEIPT"}
        </p>
        <h1 style="margin:0 0 16px 0;font-size:24px;letter-spacing:0.04em;text-transform:uppercase;color:#ffffff;">
          Tarasco Barber Shop
        </h1>

        <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#A1A1A1;">
          Thank you, <strong style="color:#ffffff;">${safeName}</strong>. ${
            isApproved
              ? `Your appointment is <strong style="color:#ffffff;">confirmed</strong> and reserved on the schedule.`
              : `Your appointment request has been received and is currently <strong style="color:#ffffff;">pending confirmation</strong>.`
          }
        </p>

        <table style="width:100%;border-collapse:collapse;background-color:#111111;border:1px solid #222222;margin-bottom:20px;">
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Reference ID</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#B11226;font-family:monospace;font-weight:700;font-size:13px;text-align:right;">${safeId}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Status</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:${statusColor};font-weight:700;font-size:12px;text-transform:uppercase;text-align:right;">${statusLabel}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Client</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-weight:600;font-size:13px;text-align:right;">${safeName} • ${safePhone}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Experience</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-weight:600;font-size:13px;text-align:right;">${escapeHtml(experienceLabel)}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Service</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-weight:600;font-size:13px;text-align:right;">${safeService} (${safeDuration})</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Date &amp; Time</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#B11226;font-family:monospace;font-weight:700;font-size:13px;text-align:right;">${safeDate} at ${safeTime}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Location</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-size:13px;text-align:right;">${safeAddress}</td></tr>
          ${pricingRows}
        </table>

        <div style="background-color:#111111;border:1px solid #222222;padding:12px 14px;margin-bottom:16px;">
          <p style="margin:0 0 4px 0;font-size:11px;letter-spacing:0.15em;text-transform:uppercase;color:#B11226;font-weight:700;">ACCEPTED PAYMENTS · MÉTODOS DE PAGO ACEPTADOS</p>
          <p style="margin:0 0 6px 0;font-size:13px;color:#ffffff;font-weight:700;">Apple Pay &bull; Zelle &bull; Cash App</p>
          <p style="margin:0 0 2px 0;font-size:12px;color:#A1A1A1;">Payment is made directly to your barber at the time of service.</p>
          <p style="margin:0;font-size:11px;color:#888888;">El pago se realiza directamente con tu barbero al momento del servicio.</p>
        </div>

        <p style="margin:0 0 8px 0;font-size:12px;line-height:1.5;color:#A1A1A1;">
          Need to adjust or cancel your appointment? Reply directly to this email or contact <span style="color:#ffffff;">${safeBarberEmail}</span>.
        </p>
        <p style="margin:0;font-size:10px;text-transform:uppercase;letter-spacing:0.15em;color:#666666;">
          LONG BEACH • COSTA MESA • ORANGE COUNTY • CALIFORNIA
        </p>
      </div>
    </div>
  `;

  const customerText = [
    `${isApproved ? "APPOINTMENT CONFIRMED" : "BOOKING REQUEST RECEIPT"} - TARASCO BARBER SHOP`,
    ``,
    `Hi ${booking.full_name},`,
    isApproved
      ? `Your appointment is CONFIRMED and reserved on our schedule.`
      : `Your appointment request has been received and is currently PENDING CONFIRMATION.`,
    ``,
    `Reference ID: ${booking.id}`,
    `Client: ${booking.full_name} (${booking.phone})`,
    `Experience: ${experienceLabel}`,
    `Service: ${booking.service_name} (${serviceDuration})`,
    `Date & Time: ${booking.booking_date} at ${booking.booking_time}`,
    `Location: ${fullAddress}`,
    ...pricingText,
    ``,
    `ACCEPTED PAYMENTS / MÉTODOS DE PAGO ACEPTADOS: Apple Pay, Zelle, Cash App`,
    `Payment is made directly to your barber at the time of service.`,
    `El pago se realiza directamente con tu barbero al momento del servicio.`,
    ``,
    `Need to adjust or cancel? Reply directly to this email (${effectiveBarberEmail}).`,
  ].join("\n");

  let barberEmailSent = Boolean(booking.barber_email_sent);
  let customerEmailSent = Boolean(booking.customer_email_sent);

  const tasks: Array<Promise<void>> = [];

  if (!barberEmailSent) {
    tasks.push(
      sendFn(
        {
          from: effectiveFromEmail,
          to: [effectiveBarberEmail],
          replyTo: booking.email,
          subject: `${isApproved ? "New Confirmed Booking" : "New Booking Request"}: ${booking.service_name} — ${booking.booking_date} at ${booking.booking_time}`,
          html: barberHtml,
          text: barberText,
        },
        { idempotencyKey: `${booking.id}-barber` }
      )
        .then((res) => {
          if (!res.error) {
            barberEmailSent = true;
          } else {
            console.error("[Resend] Barber email failed:", res.error.message || "Unknown Resend error");
            warnings.push("Barber notification email could not be delivered.");
          }
        })
        .catch((err) => {
          console.error("[Resend] Barber email failed:", err instanceof Error ? err.message : String(err));
          warnings.push("Barber notification email could not be delivered.");
        })
    );
  }

  if (!customerEmailSent) {
    tasks.push(
      sendFn(
        {
          from: effectiveFromEmail,
          to: [booking.email],
          replyTo: effectiveBarberEmail,
          subject: `${isApproved ? "Appointment Confirmed" : "Booking Request Received"} (${booking.id}) — Tarasco Barber Shop`,
          html: customerHtml,
          text: customerText,
        },
        { idempotencyKey: `${booking.id}-customer` }
      )
        .then((res) => {
          if (!res.error) {
            customerEmailSent = true;
          } else {
            console.error("[Resend] Customer email failed:", res.error.message || "Unknown Resend error");
            warnings.push("Customer confirmation email could not be delivered.");
          }
        })
        .catch((err) => {
          console.error("[Resend] Customer email failed:", err instanceof Error ? err.message : String(err));
          warnings.push("Customer confirmation email could not be delivered.");
        })
    );
  }

  await Promise.all(tasks);

  return {
    barberEmailSent,
    customerEmailSent,
    warnings,
  };
}
