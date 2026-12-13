import { Resend } from "resend";
import { escapeHtml } from "./validation.js";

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
  address: string | null;
  city: string | null;
  zip_code: string | null;
  status: "pending" | "approved" | "declined";
  total_price: number;
  travel_fee: number;
  created_at: string;
}

export interface EmailSendResult {
  barberEmailSent: boolean;
  customerEmailSent: boolean;
  warnings: string[];
}

export function isResendConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() &&
      process.env.BARBER_EMAIL?.trim() &&
      process.env.FROM_EMAIL?.trim()
  );
}

export async function sendBookingEmails(
  booking: SavedBookingRecord,
  serviceDuration: string
): Promise<EmailSendResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const barberEmail = process.env.BARBER_EMAIL?.trim();
  const fromEmail = process.env.FROM_EMAIL?.trim();

  if (!apiKey || !barberEmail || !fromEmail) {
    return {
      barberEmailSent: false,
      customerEmailSent: false,
      warnings: ["Email notification environment variables are not fully configured."],
    };
  }

  const resend = new Resend(apiKey);
  const warnings: string[] = [];

  const experienceLabel =
    booking.experience === "studio"
      ? "In-Studio (Come to Me)"
      : "Mobile Dispatch (I'll Come to You)";

  const fullAddress =
    booking.experience === "mobile" && booking.address
      ? `${booking.address}, ${booking.city}, ${booking.zip_code}`
      : "Private Barber Studio";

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
  const safeBarberEmail = escapeHtml(barberEmail);

  const baseRate = Number(booking.total_price) - Number(booking.travel_fee);

  // 1. Barber notification email (Reply-To set to customer's email for direct replies)
  const barberHtml = `
    <div style="background-color:#050505;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:32px 16px;">
      <div style="max-width:600px;margin:0 auto;background-color:#0B0B0B;border:1px solid #222222;border-top:3px solid #B11226;padding:28px;">
        <p style="margin:0 0 6px 0;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#B11226;font-weight:700;">
          NEW BOOKING REQUEST • PENDING CONFIRMATION
        </p>
        <h1 style="margin:0 0 20px 0;font-size:24px;letter-spacing:0.04em;text-transform:uppercase;color:#ffffff;">
          Tarasco Barber Shop
        </h1>

        <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#A1A1A1;">
          A new appointment request has been saved as <strong style="color:#ffffff;">Pending</strong>. Reply directly to this email to message <strong style="color:#ffffff;">${safeName}</strong>, or approve/decline the request in your Admin Dashboard.
        </p>

        <table style="width:100%;border-collapse:collapse;background-color:#111111;border:1px solid #222222;margin-bottom:20px;">
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Reference ID</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#B11226;font-family:monospace;font-weight:700;font-size:13px;text-align:right;">${safeId}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Customer</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-weight:700;font-size:13px;text-align:right;">${safeName}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Phone</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-size:13px;text-align:right;">${safePhone}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Email</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-size:13px;text-align:right;">${safeEmail}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Experience</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-weight:600;font-size:13px;text-align:right;">${escapeHtml(experienceLabel)}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Service</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-weight:600;font-size:13px;text-align:right;">${safeService} (${safeDuration})</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Date &amp; Time</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#B11226;font-family:monospace;font-weight:700;font-size:13px;text-align:right;">${safeDate} at ${safeTime}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Location</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-size:13px;text-align:right;">${safeAddress}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Base Service Rate</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-family:monospace;font-size:13px;text-align:right;">$${baseRate}</td></tr>
          ${
            booking.experience === "mobile"
              ? `<tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Mobile Travel Fee</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-family:monospace;font-size:13px;text-align:right;">$${booking.travel_fee}</td></tr>`
              : ""
          }
          <tr><td style="padding:12px 14px;color:#ffffff;font-weight:700;font-size:13px;text-transform:uppercase;">Estimated Total</td><td style="padding:12px 14px;color:#B11226;font-family:monospace;font-weight:800;font-size:18px;text-align:right;">$${booking.total_price}</td></tr>
        </table>

        <div style="background-color:#111111;border:1px solid #222222;padding:14px;margin-bottom:16px;">
          <p style="margin:0 0 6px 0;font-size:11px;text-transform:uppercase;letter-spacing:0.15em;color:#A1A1A1;">Client Notes</p>
          <p style="margin:0;font-size:13px;line-height:1.5;color:#ffffff;">${safeNotes}</p>
        </div>

        <p style="margin:0;font-size:11px;color:#777777;">
          Tip: Hit "Reply" in your email client to respond directly to ${safeName} (${safeEmail}).
        </p>
      </div>
    </div>
  `;

  const barberText = [
    `NEW BOOKING REQUEST (${booking.id}) - PENDING CONFIRMATION`,
    `Tarasco Barber Shop`,
    ``,
    `Customer: ${booking.full_name}`,
    `Phone: ${booking.phone}`,
    `Email: ${booking.email}`,
    `Experience: ${experienceLabel}`,
    `Service: ${booking.service_name} (${serviceDuration})`,
    `Date & Time: ${booking.booking_date} at ${booking.booking_time}`,
    `Location: ${fullAddress}`,
    `Estimated Total: $${booking.total_price}${booking.experience === "mobile" ? ` (includes $${booking.travel_fee} travel fee)` : ""}`,
    `Notes: ${booking.notes || "None provided"}`,
    ``,
    `Reply directly to this email to contact the customer.`,
  ].join("\n");

  // 2. Customer receipt email (Reply-To set to barber's email)
  const customerHtml = `
    <div style="background-color:#050505;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:32px 16px;">
      <div style="max-width:600px;margin:0 auto;background-color:#0B0B0B;border:1px solid #222222;border-top:3px solid #B11226;padding:28px;">
        <p style="margin:0 0 6px 0;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#B11226;font-weight:700;">
          BOOKING REQUEST RECEIPT
        </p>
        <h1 style="margin:0 0 16px 0;font-size:24px;letter-spacing:0.04em;text-transform:uppercase;color:#ffffff;">
          Tarasco Barber Shop
        </h1>

        <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#A1A1A1;">
          Thank you, <strong style="color:#ffffff;">${safeName}</strong>. Your appointment request has been received and is currently <strong style="color:#ffffff;">pending confirmation</strong>. We will review availability and follow up shortly to confirm your slot.
        </p>

        <table style="width:100%;border-collapse:collapse;background-color:#111111;border:1px solid #222222;margin-bottom:20px;">
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Reference ID</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#B11226;font-family:monospace;font-weight:700;font-size:13px;text-align:right;">${safeId}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Status</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#eab308;font-weight:700;font-size:12px;text-transform:uppercase;text-align:right;">Pending Confirmation</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Experience</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-weight:600;font-size:13px;text-align:right;">${escapeHtml(experienceLabel)}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Service</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-weight:600;font-size:13px;text-align:right;">${safeService} (${safeDuration})</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Requested Date &amp; Time</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#B11226;font-family:monospace;font-weight:700;font-size:13px;text-align:right;">${safeDate} at ${safeTime}</td></tr>
          ${
            booking.experience === "mobile"
              ? `<tr><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#A1A1A1;font-size:12px;">Dispatch Address</td><td style="padding:10px 14px;border-bottom:1px solid #1d1d1d;color:#ffffff;font-size:13px;text-align:right;">${safeAddress}</td></tr>`
              : ""
          }
          <tr><td style="padding:12px 14px;color:#ffffff;font-weight:700;font-size:13px;text-transform:uppercase;">Estimated Total</td><td style="padding:12px 14px;color:#B11226;font-family:monospace;font-weight:800;font-size:18px;text-align:right;">$${booking.total_price}</td></tr>
        </table>

        <p style="margin:0 0 8px 0;font-size:12px;line-height:1.5;color:#A1A1A1;">
          Need to adjust your request or share additional notes? Reply directly to this email or contact <span style="color:#ffffff;">${safeBarberEmail}</span>.
        </p>
        <p style="margin:0;font-size:10px;text-transform:uppercase;letter-spacing:0.15em;color:#666666;">
          COSTA MESA • LONG BEACH • CALIFORNIA
        </p>
      </div>
    </div>
  `;

  const customerText = [
    `BOOKING REQUEST RECEIPT - TARASCO BARBER SHOP`,
    ``,
    `Hi ${booking.full_name},`,
    `Your appointment request has been received and is currently PENDING CONFIRMATION.`,
    ``,
    `Reference ID: ${booking.id}`,
    `Experience: ${experienceLabel}`,
    `Service: ${booking.service_name} (${serviceDuration})`,
    `Requested Date & Time: ${booking.booking_date} at ${booking.booking_time}`,
    booking.experience === "mobile" ? `Dispatch Address: ${fullAddress}` : `Location: Private Barber Studio`,
    `Estimated Total: $${booking.total_price}`,
    ``,
    `Appointments remain pending until manually confirmed. If you have questions, reply directly to this email (${barberEmail}).`,
  ].join("\n");

  const [barberResult, customerResult] = await Promise.allSettled([
    resend.emails.send({
      from: fromEmail,
      to: [barberEmail],
      replyTo: booking.email,
      subject: `New Booking Request: ${booking.service_name} — ${booking.booking_date} at ${booking.booking_time}`,
      html: barberHtml,
      text: barberText,
    }),
    resend.emails.send({
      from: fromEmail,
      to: [booking.email],
      replyTo: barberEmail,
      subject: `Booking Request Received (${booking.id}) — Tarasco Barber Shop`,
      html: customerHtml,
      text: customerText,
    }),
  ]);

  let barberEmailSent = false;
  let customerEmailSent = false;

  if (barberResult.status === "fulfilled" && !barberResult.value.error) {
    barberEmailSent = true;
  } else {
    const errMsg =
      barberResult.status === "rejected"
        ? String(barberResult.reason)
        : barberResult.value.error?.message || "Unknown Resend error";
    console.error("[Resend] Barber email failed:", errMsg);
    warnings.push("Barber notification email could not be delivered.");
  }

  if (customerResult.status === "fulfilled" && !customerResult.value.error) {
    customerEmailSent = true;
  } else {
    const errMsg =
      customerResult.status === "rejected"
        ? String(customerResult.reason)
        : customerResult.value.error?.message || "Unknown Resend error";
    console.error("[Resend] Customer receipt email failed:", errMsg);
    warnings.push("Customer receipt email could not be delivered.");
  }

  return {
    barberEmailSent,
    customerEmailSent,
    warnings,
  };
}
