import { test } from "node:test";
import assert from "node:assert/strict";
import { validateBookingPayload } from "../api/_lib/validation.ts";
import { DEFAULT_SERVICES } from "../api/_lib/servicesCatalog.ts";
import { withTip } from "../src/pricing.ts";

const check = fields => validateBookingPayload({
  experience: "mobile", serviceId: "haircut", date: "2026-12-19", time: "11:00 AM",
  fullName: "Sample Customer", phone: "5625550000", email: "sample@example.invalid",
  address: "123 Example", city: "Long Beach", zipCode: "90802", ...fields
}, DEFAULT_SERVICES, new Date("2026-12-13T19:00:00Z"));

test("one driving fee, including the two-person visit", () => {
  for (const s of DEFAULT_SERVICES) assert.equal(s.priceMobile, s.priceComeToMe + 15);
  for (const [serviceId, studio] of [["haircut", 35], ["father-son", 65]]) {
    for (const experience of ["studio", "mobile"]) {
      for (const tipAmount of [undefined, 0, 5, 10, 15, 9.99, "8,05"]) {
        const tip = Number(String(tipAmount ?? 0).replace(",", "."));
        const fee = experience === "mobile" ? 15 : 0;
        const quotedTotal = studio + fee + tip;
        const r = check({ experience, serviceId, tipAmount, quotedTotal, travelFee: 500, totalPrice: 1 });
        assert.equal(r.ok, true);
        assert.equal(r.data.travelFee, fee);
        assert.equal(r.data.tipAmount, tip);
        assert.equal(withTip(r.data.totalPrice, r.data.tipAmount), quotedTotal);
      }
    }
  }
});
test("reject invalid amounts and stale totals", () => {
  for (const tipAmount of [-1, {}, true, "12.345", "", Infinity, null, "1e3", "abc", 10000]) {
    assert.equal(check({tipAmount}).ok, false);
  }
  assert.equal(check({tipAmount: 5, quotedTotal: 50}).ok, false);
});
