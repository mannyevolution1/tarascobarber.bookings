import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ApiRequest, ApiResponse } from "../api/_lib/http";
import { handleBookingsRequest } from "../api/_lib/bookingsController";
import type { EmailPayload } from "../api/_lib/emails";
import { DEFAULT_BUSINESS_SETTINGS } from "../api/_lib/settings";
import {
  computeTransactionTotals,
  upsertCustomerFromBooking,
} from "../api/_lib/customersAndLedger";
import { computeFinancialSummary } from "../api/_lib/financialAnalytics";
import type { TransactionRecord } from "../src/types/business";

interface Row {
  [key: string]: unknown;
}

/**
 * Lightweight in-memory Supabase query mock so automated tests never touch production DB.
 */
function createMockSupabase() {
  const tables: Record<string, Row[]> = {
    bookings: [],
    services_pricing: [],
    business_settings: [],
    customers: [],
    transactions: [],
    transaction_audit_logs: [],
  };

  function makeBuilder(table: string) {
    let op: "select" | "insert" | "update" | "upsert" = "select";
    let insertData: Row | Row[] | null = null;
    let updateData: Row | null = null;
    let conflictCol = "id";
    const filters: Array<(row: Row) => boolean> = [];
    const orders: Array<{ col: string; asc: boolean }> = [];
    let limitNum: number | null = null;

    const execute = async (mode: "all" | "single" | "maybeSingle") => {
      if (!tables[table]) tables[table] = [];
      const rows = tables[table];

      if (op === "insert" && insertData) {
        const items = Array.isArray(insertData) ? insertData : [insertData];
        const inserted: Row[] = [];
        for (const item of items) {
          if (table === "bookings") {
            if (
              item.idempotency_key &&
              rows.some((r) => r.idempotency_key === item.idempotency_key)
            ) {
              return { data: null, error: { code: "23505", message: "duplicate idempotency_key" } };
            }
            if (
              (item.status === "pending" || item.status === "approved") &&
              rows.some(
                (r) =>
                  (r.status === "pending" || r.status === "approved") &&
                  String(r.email).toLowerCase() === String(item.email).toLowerCase() &&
                  r.booking_date === item.booking_date &&
                  r.booking_time === item.booking_time
              )
            ) {
              return { data: null, error: { code: "23505", message: "duplicate active customer slot" } };
            }
            if (
              item.status === "approved" &&
              rows.some(
                (r) =>
                  r.status === "approved" &&
                  r.booking_date === item.booking_date &&
                  r.booking_time === item.booking_time
              )
            ) {
              return { data: null, error: { code: "23505", message: "duplicate approved slot" } };
            }
          }

          if (
            table === "customers" &&
            rows.some((r) => r.normalized_email === item.normalized_email)
          ) {
            return { data: null, error: { code: "23505", message: "duplicate customer email" } };
          }

          const saved = {
            ...item,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          rows.push(saved);
          inserted.push(saved);
        }
        return { data: mode === "all" ? inserted : inserted[0], error: null };
      }

      if (op === "upsert" && insertData) {
        const items = Array.isArray(insertData) ? insertData : [insertData];
        for (const item of items) {
          const idx = rows.findIndex((r) => r[conflictCol] === item[conflictCol]);
          if (idx >= 0) {
            rows[idx] = { ...rows[idx], ...item, updated_at: new Date().toISOString() };
          } else {
            rows.push({
              ...item,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            });
          }
        }
        return { data: items, error: null };
      }

      if (op === "update" && updateData) {
        const matched = rows.filter((r) => filters.every((f) => f(r)));
        for (const m of matched) {
          const nextStatus = updateData.status ?? m.status;
          const nextDate = updateData.booking_date ?? m.booking_date;
          const nextTime = updateData.booking_time ?? m.booking_time;
          if (
            table === "bookings" &&
            nextStatus === "approved" &&
            rows.some(
              (other) =>
                other.id !== m.id &&
                other.status === "approved" &&
                other.booking_date === nextDate &&
                other.booking_time === nextTime
            )
          ) {
            return { data: null, error: { code: "23505", message: "duplicate approved slot" } };
          }
          Object.assign(m, updateData, { updated_at: new Date().toISOString() });
        }
        if (mode === "maybeSingle" || mode === "single") {
          return { data: matched[0] ?? null, error: null };
        }
        return { data: matched, error: null };
      }

      let result = rows.filter((r) => filters.every((f) => f(r)));
      if (orders.length > 0) {
        result = [...result].sort((a, b) => {
          for (const ord of orders) {
            const av = String(a[ord.col] ?? "");
            const bv = String(b[ord.col] ?? "");
            const cmp = ord.asc ? av.localeCompare(bv) : bv.localeCompare(av);
            if (cmp !== 0) return cmp;
          }
          return 0;
        });
      }
      if (limitNum !== null) {
        result = result.slice(0, limitNum);
      }

      if (mode === "maybeSingle") {
        return { data: result[0] ?? null, error: null };
      }
      if (mode === "single") {
        return result[0]
          ? { data: result[0], error: null }
          : { data: null, error: { code: "PGRST116", message: "not found" } };
      }
      return { data: result, error: null, count: result.length };
    };

    const builder: Record<string, unknown> = {
      select: () => builder,
      insert: (payload: Row | Row[]) => {
        op = "insert";
        insertData = payload;
        return builder;
      },
      upsert: (payload: Row | Row[], opts?: { onConflict?: string }) => {
        op = "upsert";
        insertData = payload;
        if (opts?.onConflict) conflictCol = opts.onConflict;
        return builder;
      },
      update: (payload: Row) => {
        op = "update";
        updateData = payload;
        return builder;
      },
      eq: (col: string, val: unknown) => {
        filters.push((r) => r[col] === val);
        return builder;
      },
      neq: (col: string, val: unknown) => {
        filters.push((r) => r[col] !== val);
        return builder;
      },
      ilike: (col: string, val: string) => {
        filters.push((r) => String(r[col] ?? "").toLowerCase() === val.toLowerCase());
        return builder;
      },
      in: (col: string, vals: unknown[]) => {
        filters.push((r) => vals.includes(r[col]));
        return builder;
      },
      gte: (col: string, val: string) => {
        filters.push((r) => String(r[col] ?? "") >= val);
        return builder;
      },
      order: (col: string, opts?: { ascending?: boolean }) => {
        orders.push({ col, asc: opts?.ascending ?? true });
        return builder;
      },
      range: (start: number, end: number) => {
        assert.equal(start, 0, "Test dataset fits in a single page");
        limitNum = end + 1;
        return builder;
      },
      limit: (n: number) => {
        limitNum = n;
        return builder;
      },
      maybeSingle: () => execute("maybeSingle"),
      single: () => execute("single"),
      then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) =>
        execute("all").then(resolve, reject),
    };

    return builder;
  }

  return {
    tables,
    client: {
      from: (table: string) => makeBuilder(table),
    } as unknown as SupabaseClient,
  };
}

function makeMockRes() {
  let statusCode = 200;
  let body: unknown = null;
  const headers: Record<string, string> = {};

  const res = {
    setHeader(name: string, val: string) {
      headers[name] = val;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(data: unknown) {
      body = data;
      return res;
    },
  } as unknown as ApiResponse;

  return {
    res,
    getStatus: () => statusCode,
    getBody: <T = Record<string, unknown>>() => body as T,
    getHeaders: () => headers,
  };
}

function makeReq(
  method: string,
  body?: unknown,
  query?: Record<string, string>,
  headers: Record<string, string> = {}
): ApiRequest {
  return {
    method,
    body,
    query,
    headers: { "x-forwarded-for": "203.0.113.10", ...headers },
    socket: { remoteAddress: "203.0.113.10" },
  } as unknown as ApiRequest;
}

async function runAuditTests() {
  const mockDb = createMockSupabase();
  const sentEmails: Array<{ payload: EmailPayload; idempotencyKey?: string }> = [];
  let failEmails = false;

  const mockEmailSender = async (
    payload: EmailPayload,
    options?: { idempotencyKey?: string }
  ) => {
    if (failEmails) {
      return { error: { message: "Simulated Resend outage" } };
    }
    sentEmails.push({ payload, idempotencyKey: options?.idempotencyKey });
    return { error: null };
  };

  // Fixed simulated current time: Sunday, Dec 13, 2026 at 11:15 AM Pacific (19:15 UTC)
  const simulatedNow = () => new Date("2026-12-13T19:15:00Z");

  // Monday, Dec 14, 2026 (weekday -> Long Beach) & Saturday, Dec 19, 2026 (weekend -> Costa Mesa)
  const mondayDate = "2026-12-14";
  const saturdayDate = "2026-12-19";

  // 1. Studio appointment -> valid, auto-approved, accurate pricing, Long Beach weekday location, NO customer payment input required, informational emails
  {
    const { res, getStatus, getBody } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "studio",
        serviceId: "father-son", // 90 min, $65 studio
        date: mondayDate,
        time: "3:00 PM", // 3:00 PM - 4:30 PM
        fullName: "Simulated Studio Client",
        phone: "(714) 555-0101",
        email: "studio@test.example",
        notes: "Test studio booking",
        idempotencyKey: "key_studio_001",
      }),
      res,
      {
        supabase: mockDb.client,
        emailSender: mockEmailSender,
        now: simulatedNow,
        bypassRateLimit: true,
      }
    );

    assert.equal(getStatus(), 201, "Valid studio booking should return 201 without payment info");
    const body = getBody<{
      success: boolean;
      booking: {
        id: string;
        status: string;
        totalPrice: number;
        travelFee: number;
        serviceLocation: string;
      };
      emailNotification: { barberEmailSent: boolean; customerEmailSent: boolean };
    }>();
    assert.equal(body.success, true);
    assert.equal(body.booking.status, "approved", "Valid booking must be auto-approved");
    assert.equal(body.booking.totalPrice, 65);
    assert.equal(body.booking.travelFee, 0);
    assert.ok(
      body.booking.serviceLocation.includes("Long Beach"),
      "Weekday in-studio appointment must resolve to Long Beach, California"
    );
    assert.equal(body.emailNotification.barberEmailSent, true);
    assert.equal(body.emailNotification.customerEmailSent, true);
    assert.equal(sentEmails.length, 2, "Should send barber + customer emails");

    const barberEmail = sentEmails[0].payload;
    const customerEmail = sentEmails[1].payload;
    assert.equal(barberEmail.replyTo, "studio@test.example");
    assert.ok(barberEmail.text.includes("Simulated Studio Client"));
    assert.ok(barberEmail.text.includes("(714) 555-0101"));
    assert.ok(barberEmail.text.includes("Father & Son"));
    assert.ok(barberEmail.text.includes(mondayDate));
    assert.ok(barberEmail.text.includes("3:00 PM"));
    assert.ok(barberEmail.text.includes("Long Beach"));
    assert.ok(barberEmail.text.includes("$65"));
    assert.ok(customerEmail.text.includes("CONFIRMED"));
    assert.ok(customerEmail.text.includes("Apple Pay, Zelle, Cash App"));
    assert.ok(customerEmail.text.includes("time of service"));
    assert.equal(sentEmails[0].idempotencyKey, `${body.booking.id}-barber`);
    assert.equal(sentEmails[1].idempotencyKey, `${body.booking.id}-customer`);
  }

  // 2. Duplicate submission protection (same idempotency key) -> 409, zero new emails
  {
    const beforeEmails = sentEmails.length;
    const { res, getStatus } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "studio",
        serviceId: "father-son",
        date: mondayDate,
        time: "3:00 PM",
        fullName: "Simulated Studio Client",
        phone: "(714) 555-0101",
        email: "studio@test.example",
        idempotencyKey: "key_studio_001",
      }),
      res,
      {
        supabase: mockDb.client,
        emailSender: mockEmailSender,
        now: simulatedNow,
        bypassRateLimit: true,
      }
    );
    assert.equal(getStatus(), 409, "Duplicate idempotencyKey must return 409");
    assert.equal(sentEmails.length, beforeEmails, "Must not send duplicate email");
  }

  // 3. Overlapping studio appointment check: 3:00 PM Father & Son (90 min) blocks 4:00 PM, allows 4:30 PM
  {
    const { res: r1, getStatus: s1 } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "studio",
        serviceId: "haircut",
        date: mondayDate,
        time: "4:00 PM", // overlaps 3:00-4:30
        fullName: "Overlap Tester",
        phone: "(714) 555-0202",
        email: "overlap@test.example",
        idempotencyKey: "key_overlap_001",
      }),
      r1,
      {
        supabase: mockDb.client,
        emailSender: mockEmailSender,
        now: simulatedNow,
        bypassRateLimit: true,
      }
    );
    assert.equal(s1(), 409, "4:00 PM must conflict with 3:00 PM 90-min booking");

    // 4:30 PM Studio (45 min -> 4:30-5:15) should succeed
    const { res: r2, getStatus: s2 } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "studio",
        serviceId: "haircut",
        date: mondayDate,
        time: "4:30 PM",
        fullName: "Back-to-Back Studio",
        phone: "(714) 555-0203",
        email: "b2b@test.example",
        idempotencyKey: "key_b2b_001",
      }),
      r2,
      {
        supabase: mockDb.client,
        emailSender: mockEmailSender,
        now: simulatedNow,
        bypassRateLimit: true,
      }
    );
    assert.equal(s2(), 201, "4:30 PM studio immediately after 3:00-4:30 studio should succeed");
  }

  // 4. Mobile appointment + 30-min travel buffer before & after + Weekend Costa Mesa studio resolution
  {
    const { res, getStatus, getBody } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "mobile",
        serviceId: "haircut",
        date: saturdayDate,
        time: "11:00 AM",
        fullName: "Simulated Mobile Client",
        phone: "(562) 555-0303",
        email: "mobile@test.example",
        address: "123 Ocean Blvd",
        city: "Whittier",
        zipCode: "90601",
        tipAmount: 7.25,
        quotedTotal: 57.25,
        idempotencyKey: "key_mobile_001",
      }),
      res,
      {
        supabase: mockDb.client,
        emailSender: mockEmailSender,
        now: simulatedNow,
        bypassRateLimit: true,
      }
    );
    assert.equal(getStatus(), 201, "Valid mobile booking should return 201");
    const mobileBody = getBody<{
      booking: { id: string; tipAmount: number; totalPrice: number; travelFee: number; serviceCity: string };
    }>();
    assert.equal(mobileBody.booking.totalPrice, 57.25);
    assert.equal(mobileBody.booking.tipAmount, 7.25);
    const ledger = mockDb.tables.transactions.find(t => t.booking_id === mobileBody.booking.id)!;
    assert.equal(ledger.tip_amount, 7.25);
    assert.equal(ledger.final_service_price, 35);
    assert.equal(ledger.travel_fee, 15);
    assert.equal(ledger.gross_received, 0);
    assert.equal(ledger.payment_status, "unpaid");
    for (const { payload } of sentEmails.slice(-2)) {
      for (const msg of [payload.text, payload.html]) {
        for (const value of ["$35", "$15", "$7.25", "$57.25"]) assert.ok(msg.includes(value), value);
      }
    }
    assert.equal(mobileBody.booking.travelFee, 15);
    assert.equal(mobileBody.booking.serviceCity, "Whittier");

    // 10:30 AM overlaps pre-travel buffer -> 409
    const { res: preRes, getStatus: preStatus } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "studio",
        serviceId: "line-up",
        date: saturdayDate,
        time: "10:30 AM",
        fullName: "Pre-Buffer Clash",
        phone: "(562) 555-0304",
        email: "pre@test.example",
        idempotencyKey: "key_pre_001",
      }),
      preRes,
      {
        supabase: mockDb.client,
        emailSender: mockEmailSender,
        now: simulatedNow,
        bypassRateLimit: true,
      }
    );
    assert.equal(preStatus(), 409, "10:30 AM must be blocked by 30-min mobile travel buffer");

    // 12:00 PM overlaps post-travel buffer -> 409
    const { res: postRes, getStatus: postStatus } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "studio",
        serviceId: "haircut",
        date: saturdayDate,
        time: "12:00 PM",
        fullName: "Post-Buffer Clash",
        phone: "(562) 555-0305",
        email: "post@test.example",
        idempotencyKey: "key_post_001",
      }),
      postRes,
      {
        supabase: mockDb.client,
        emailSender: mockEmailSender,
        now: simulatedNow,
        bypassRateLimit: true,
      }
    );
    assert.equal(postStatus(), 409, "12:00 PM must be blocked by 30-min mobile travel buffer");

    // 12:30 PM weekend studio -> SUCCEED + resolve to Costa Mesa
    const { res: okRes, getStatus: okStatus, getBody: okBody } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "studio",
        serviceId: "haircut",
        date: saturdayDate,
        time: "12:30 PM",
        fullName: "Post-Buffer Clear",
        phone: "(562) 555-0306",
        email: "clear@test.example",
        idempotencyKey: "key_clear_001",
      }),
      okRes,
      {
        supabase: mockDb.client,
        emailSender: mockEmailSender,
        now: simulatedNow,
        bypassRateLimit: true,
      }
    );
    assert.equal(okStatus(), 201, "12:30 PM after mobile travel buffer should succeed");
    assert.ok(
      okBody<{ booking: { serviceLocation: string } }>().booking.serviceLocation.includes(
        "Costa Mesa"
      ),
      "Weekend in-studio booking must resolve to Costa Mesa, California"
    );
  }

  // 5. Business hours, service duration fit, past-date, and past-time checks
  {
    const { res: rLate, getStatus: sLate } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "studio",
        serviceId: "father-son",
        date: mondayDate,
        time: "7:00 PM",
        fullName: "Too Late",
        phone: "(714) 555-0401",
        email: "late@test.example",
      }),
      rLate,
      { supabase: mockDb.client, emailSender: mockEmailSender, now: simulatedNow, bypassRateLimit: true }
    );
    assert.equal(sLate(), 400, "90-min service at 7:00 PM exceeds 8:00 PM closing");

    const { res: rBreak, getStatus: sBreak } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "studio",
        serviceId: "haircut",
        date: saturdayDate,
        time: "2:30 PM",
        fullName: "Break Overlap",
        phone: "(714) 555-0402",
        email: "break@test.example",
      }),
      rBreak,
      { supabase: mockDb.client, emailSender: mockEmailSender, now: simulatedNow, bypassRateLimit: true }
    );
    assert.equal(sBreak(), 400, "45-min service at 2:30 PM Saturday hits 3:00-5:00 PM break");

    const { res: rPastDate, getStatus: sPastDate } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "studio",
        serviceId: "haircut",
        date: "2026-12-12",
        time: "5:00 PM",
        fullName: "Past Date",
        phone: "(714) 555-0403",
        email: "pastdate@test.example",
      }),
      rPastDate,
      { supabase: mockDb.client, emailSender: mockEmailSender, now: simulatedNow, bypassRateLimit: true }
    );
    assert.equal(sPastDate(), 400, "Past date must be rejected");

    const { res: rPastTime, getStatus: sPastTime } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "studio",
        serviceId: "haircut",
        date: "2026-12-13",
        time: "11:00 AM",
        fullName: "Past Time",
        phone: "(714) 555-0404",
        email: "pasttime@test.example",
      }),
      rPastTime,
      { supabase: mockDb.client, emailSender: mockEmailSender, now: simulatedNow, bypassRateLimit: true }
    );
    assert.equal(sPastTime(), 400, "Past time on today's date must be rejected");
  }

  // 6. Failed email delivery handling (booking still saves; emailNotification reports failure cleanly)
  {
    failEmails = true;
    const { res, getStatus, getBody } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "studio",
        serviceId: "line-up",
        date: mondayDate,
        time: "7:30 PM",
        fullName: "Email Fail Resilience",
        phone: "(714) 555-0501",
        email: "emailfail@test.example",
        idempotencyKey: "key_email_fail_001",
      }),
      res,
      { supabase: mockDb.client, emailSender: mockEmailSender, now: simulatedNow, bypassRateLimit: true }
    );
    assert.equal(getStatus(), 201, "Booking must still save if Resend fails");
    const body = getBody<{
      booking: { id: string };
      emailNotification: { barberEmailSent: boolean; customerEmailSent: boolean; warnings: string[] };
    }>();
    assert.equal(body.emailNotification.barberEmailSent, false);
    assert.equal(body.emailNotification.customerEmailSent, false);
    assert.equal(body.emailNotification.warnings.length, 2);
    failEmails = false;
  }

  // 7. Admin auth enforcement, status update / cancellation, and slot release
  {
    const { res: unauthRes, getStatus: unauthStatus } = makeMockRes();
    await handleBookingsRequest(makeReq("GET"), unauthRes, {
      supabase: mockDb.client,
      verifyAdmin: async () => false,
    });
    assert.equal(unauthStatus(), 401, "Unauthenticated admin GET must return 401");

    const { res: authRes, getStatus: authStatus, getBody: getAuthBody } = makeMockRes();
    await handleBookingsRequest(makeReq("GET"), authRes, {
      supabase: mockDb.client,
      verifyAdmin: async () => true,
    });
    assert.equal(authStatus(), 200);
    const list = getAuthBody<{ bookings: Array<{ id: string; time: string; date: string }> }>();
    assert.ok(list.bookings.length >= 4);

    const mobileBooking = list.bookings.find(
      (b) => b.date === saturdayDate && b.time === "11:00 AM"
    )!;
    const { res: cancelRes, getStatus: cancelStatus } = makeMockRes();
    await handleBookingsRequest(
      makeReq("PATCH", { id: mobileBooking.id, status: "declined" }),
      cancelRes,
      { supabase: mockDb.client, verifyAdmin: async () => true }
    );
    assert.equal(cancelStatus(), 200, "Admin cancellation PATCH must return 200");

    const { res: availRes, getStatus: availStatus, getBody: getAvailBody } = makeMockRes();
    await handleBookingsRequest(
      makeReq("GET", undefined, {
        availability: "1",
        date: saturdayDate,
        experience: "studio",
        serviceId: "haircut",
      }),
      availRes,
      { supabase: mockDb.client, now: simulatedNow }
    );
    assert.equal(availStatus(), 200);
    const availData = getAvailBody<{ slots: Array<{ time: string; available: boolean }> }>();
    const elevenAm = availData.slots.find((s) => s.time === "11:00 AM");
    assert.equal(elevenAm?.available, true, "Cancelled 11:00 AM slot must become available again");
  }

  // 8. BusinessSettings blockedDates, vacationRanges, and unavailableTimeSlots enforcement
  {
    await mockDb.client.from("business_settings").upsert(
      {
        id: "default",
        settings: {
          ...DEFAULT_BUSINESS_SETTINGS,
          blockedDates: ["2026-12-21"],
          vacationRanges: [
            { id: "vac-1", startDate: "2026-12-24", endDate: "2026-12-26", label: "Christmas Holiday" },
          ],
          unavailableTimeSlots: [
            { id: "slot-1", date: mondayDate, time: "5:30 PM", reason: "Private Event" },
          ],
        },
      },
      { onConflict: "id" }
    );

    const { res: blkRes, getStatus: blkStatus } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "studio",
        serviceId: "haircut",
        date: "2026-12-21",
        time: "4:00 PM",
        fullName: "Blocked Date Test",
        phone: "(714) 555-0901",
        email: "blocked@test.example",
      }),
      blkRes,
      { supabase: mockDb.client, emailSender: mockEmailSender, now: simulatedNow, bypassRateLimit: true }
    );
    assert.equal(blkStatus(), 400, "Blocked date must reject bookings");

    const { res: vacRes, getStatus: vacStatus } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "studio",
        serviceId: "haircut",
        date: "2026-12-25",
        time: "4:00 PM",
        fullName: "Vacation Test",
        phone: "(714) 555-0902",
        email: "vac@test.example",
      }),
      vacRes,
      { supabase: mockDb.client, emailSender: mockEmailSender, now: simulatedNow, bypassRateLimit: true }
    );
    assert.equal(vacStatus(), 400, "Vacation range date must reject bookings");

    const { res: slotRes, getStatus: slotStatus } = makeMockRes();
    await handleBookingsRequest(
      makeReq("POST", {
        experience: "studio",
        serviceId: "haircut",
        date: mondayDate,
        time: "5:30 PM",
        fullName: "Blocked Slot Test",
        phone: "(714) 555-0903",
        email: "slotblk@test.example",
      }),
      slotRes,
      { supabase: mockDb.client, emailSender: mockEmailSender, now: simulatedNow, bypassRateLimit: true }
    );
    assert.equal(slotStatus(), 400, "Custom unavailableTimeSlot must reject bookings");
  }

  // 9. Auto-creation of customers, manual ledger transactions, audit logs + safe customer deduplication
  {
    assert.ok(mockDb.tables.customers.length >= 3, "Customers should be auto-created on bookings");
    assert.ok(mockDb.tables.transactions.length >= 3, "Transactions should be auto-created on bookings");
    assert.ok(
      mockDb.tables.transaction_audit_logs.length >= 3,
      "Audit logs should be appended on transaction creation"
    );

    // Distinct people sharing the same phone number must NOT merge!
    const fatherId = await upsertCustomerFromBooking(mockDb.client, {
      fullName: "Carlos Mendoza",
      phone: "(562) 555-7777",
      email: "carlos@family.example",
    });
    const sonId = await upsertCustomerFromBooking(mockDb.client, {
      fullName: "Mateo Mendoza",
      phone: "(562) 555-7777",
      email: "mateo@family.example",
    });
    const carlosRepeatId = await upsertCustomerFromBooking(mockDb.client, {
      fullName: "Carlos Mendoza",
      phone: "5625557777",
      email: "CARLOS@FAMILY.EXAMPLE",
    });
    assert.ok(fatherId && sonId);
    assert.notEqual(fatherId, sonId, "Distinct family members sharing phone must stay separate");
    assert.equal(fatherId, carlosRepeatId, "Matching email must reuse existing customer profile");
  }

  // 10. Admin rescheduling via PATCH (self-excludes current booking, rejects overlap with another booking)
  {
    const b2b = mockDb.tables.bookings.find((b) => b.email === "b2b@test.example")!;
    // Trying to reschedule 4:30 PM Monday back into 3:30 PM Monday (clashes with 3:00-4:30 Father & Son) -> 409
    const { res: clashRes, getStatus: clashStatus } = makeMockRes();
    await handleBookingsRequest(
      makeReq("PATCH", { id: b2b.id, date: mondayDate, time: "3:30 PM" }),
      clashRes,
      { supabase: mockDb.client, verifyAdmin: async () => true, now: simulatedNow }
    );
    assert.equal(clashStatus(), 409, "Rescheduling into occupied slot must return 409");

    // Reschedule 4:30 PM -> 6:00 PM Monday -> 200 OK
    const { res: okRes, getStatus: okStatus } = makeMockRes();
    await handleBookingsRequest(
      makeReq("PATCH", { id: b2b.id, date: mondayDate, time: "6:00 PM", status: "completed" }),
      okRes,
      { supabase: mockDb.client, verifyAdmin: async () => true, now: simulatedNow }
    );
    assert.equal(okStatus(), 200, "Rescheduling to open 6:00 PM slot + marking completed must succeed");
  }

  // 11. Manual Payment Tracking Math (Apple Pay / Zelle / Cash App, Tips, Zero Fees, Zero Double-Counting)
  {
    const calc = computeTransactionTotals({
      finalServicePrice: 40,
      additionalServices: [{ id: "a1", name: "Hot Towel", price: 10 }],
      travelFee: 15,
      discountAmount: 5,
      tipAmount: 10,
      refundAmount: 0,
      grossReceived: 0,
      paymentStatus: "paid",
    });
    assert.equal(calc.expectedServiceTotal, 60); // 40 + 10 + 15 - 5
    assert.equal(calc.grossReceived, 70); // 60 + 10 tip
    assert.equal(calc.netReceived, 70); // Zero processing fees

    const statusMap = new Map<string, "approved" | "completed" | "cancelled">([
      ["BK-ZELLE", "completed"],
      ["BK-APPLE", "completed"],
      ["BK-CASHAPP", "completed"],
      ["BK-UNPAID", "approved"],
    ]);

    const txns: TransactionRecord[] = [
      {
        id: "TXN-1",
        bookingId: "BK-ZELLE",
        customerId: "C1",
        customerName: "Zelle Client",
        customerEmail: "z@t.co",
        customerPhone: "1",
        appointmentDate: mondayDate,
        transactionDate: mondayDate,
        appointmentTime: "3:00 PM",
        serviceBookedId: "haircut",
        serviceBookedName: "Haircut",
        actualServiceId: "haircut-beard",
        actualServiceName: "Haircut + Beard",
        additionalServices: [],
        experience: "studio",
        serviceLocation: "Long Beach, California",
        serviceCity: "Long Beach",
        originalPrice: 30,
        finalServicePrice: 40,
        travelFee: 0,
        discountAmount: 0,
        tipAmount: 10,
        grossReceived: 50,
        netReceived: 50,
        refundAmount: 0,
        actualPaymentMethod: "zelle",
        paymentConfirmationRef: "Z-101",
        paymentStatus: "paid",
        paymentReceivedAt: new Date().toISOString(),
        adminNotes: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      // Duplicate ID entry to prove zero double counting
      {
        id: "TXN-1",
        bookingId: "BK-ZELLE",
        customerId: "C1",
        customerName: "Zelle Client",
        customerEmail: "z@t.co",
        customerPhone: "1",
        appointmentDate: mondayDate,
        transactionDate: mondayDate,
        appointmentTime: "3:00 PM",
        serviceBookedId: "haircut",
        serviceBookedName: "Haircut",
        actualServiceId: "haircut-beard",
        actualServiceName: "Haircut + Beard",
        additionalServices: [],
        experience: "studio",
        serviceLocation: "Long Beach, California",
        serviceCity: "Long Beach",
        originalPrice: 30,
        finalServicePrice: 40,
        travelFee: 0,
        discountAmount: 0,
        tipAmount: 10,
        grossReceived: 50,
        netReceived: 50,
        refundAmount: 0,
        actualPaymentMethod: "zelle",
        paymentConfirmationRef: "Z-101",
        paymentStatus: "paid",
        paymentReceivedAt: new Date().toISOString(),
        adminNotes: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "TXN-2",
        bookingId: "BK-APPLE",
        customerId: "C2",
        customerName: "Apple Pay Client",
        customerEmail: "a@t.co",
        customerPhone: "2",
        appointmentDate: mondayDate,
        transactionDate: mondayDate,
        appointmentTime: "4:00 PM",
        serviceBookedId: "haircut",
        serviceBookedName: "Haircut",
        actualServiceId: "haircut",
        actualServiceName: "Haircut",
        additionalServices: [],
        experience: "studio",
        serviceLocation: "Long Beach, California",
        serviceCity: "Long Beach",
        originalPrice: 30,
        finalServicePrice: 30,
        travelFee: 0,
        discountAmount: 0,
        tipAmount: 5,
        grossReceived: 35,
        netReceived: 35,
        refundAmount: 0,
        actualPaymentMethod: "apple_pay",
        paymentConfirmationRef: "AP-202",
        paymentStatus: "paid",
        paymentReceivedAt: new Date().toISOString(),
        adminNotes: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "TXN-3",
        bookingId: "BK-CASHAPP",
        customerId: "C3",
        customerName: "Cash App Client",
        customerEmail: "c@t.co",
        customerPhone: "3",
        appointmentDate: saturdayDate,
        transactionDate: saturdayDate,
        appointmentTime: "10:00 AM",
        serviceBookedId: "haircut",
        serviceBookedName: "Haircut",
        actualServiceId: "haircut",
        actualServiceName: "Haircut",
        additionalServices: [],
        experience: "mobile",
        serviceLocation: "456 Oak Ave, Norwalk",
        serviceCity: "Norwalk",
        originalPrice: 45,
        finalServicePrice: 30,
        travelFee: 15,
        discountAmount: 0,
        tipAmount: 10,
        grossReceived: 55,
        netReceived: 55,
        refundAmount: 0,
        actualPaymentMethod: "cash_app",
        paymentConfirmationRef: "$CASHTAG-303",
        paymentStatus: "paid",
        paymentReceivedAt: new Date().toISOString(),
        adminNotes: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      {
        id: "TXN-4",
        bookingId: "BK-UNPAID",
        customerId: "C4",
        customerName: "Unpaid Client",
        customerEmail: "u@t.co",
        customerPhone: "4",
        appointmentDate: saturdayDate,
        transactionDate: saturdayDate,
        appointmentTime: "11:30 AM",
        serviceBookedId: "haircut",
        serviceBookedName: "Haircut",
        actualServiceId: "haircut",
        actualServiceName: "Haircut",
        additionalServices: [],
        experience: "mobile",
        serviceLocation: "123 St, Whittier",
        serviceCity: "Whittier",
        originalPrice: 45,
        finalServicePrice: 30,
        travelFee: 15,
        discountAmount: 0,
        tipAmount: 0,
        grossReceived: 0,
        netReceived: 0,
        refundAmount: 0,
        actualPaymentMethod: null,
        paymentConfirmationRef: null,
        paymentStatus: "unpaid",
        paymentReceivedAt: null,
        adminNotes: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];

    const summary = computeFinancialSummary(txns, statusMap);
    assert.equal(summary.projectedRevenue, 160); // 40 + 30 + 45 + 45 (no double count!)
    assert.equal(summary.completedServiceRevenue, 115); // 40 + 30 + 45
    assert.equal(summary.grossCollectedRevenue, 140); // 50 + 35 + 55
    assert.equal(summary.netCollections, 140);
    assert.equal(summary.totalTips, 25); // 10 + 5 + 10
    assert.equal(summary.outstandingBalance, 45);
    assert.equal(summary.byPaymentMethod.zelle, 50);
    assert.equal(summary.byPaymentMethod.apple_pay, 35);
    assert.equal(summary.byPaymentMethod.cash_app, 55);
  }

  console.log(
    "ALL 11 AUDIT & MANUAL PAYMENT TEST SUITES PASSED (0 real emails sent, 0 production DB writes)"
  );
}

runAuditTests().catch((err) => {
  console.error("AUDIT TEST FAILED:", err);
  process.exit(1);
});
