import assert from "node:assert/strict";
import { generateDueInterestPeriods, calculateBalanceBucketsAsOf } from "../lib/calculations/interest";
import { fromCents, toCents } from "../lib/calculations/money";

function money(n: number | string) { return Number(n).toFixed(2); }

function run(name: string, fn: () => void) {
  try { fn(); console.log(`PASS ${name}`); }
  catch (e) { console.error(`FAIL ${name}`); throw e; }
}

const baseRule = {
  id: "rule-1",
  interest_type: "percentage" as const,
  rate_percent: "5.0000",
  fixed_amount: null,
  frequency: "monthly" as const,
  calculation_base: "current_balance" as const,
  calculation_method: "compounded" as const,
  start_date: "2026-01-01",
  monthly_posting_day: 1,
  is_active: true,
};

run("A 1000 no payments", () => {
  const due = generateDueInterestPeriods({
    debt: { status: "active", principal_original: "1000.00" },
    rules: [baseRule],
    entries: [],
    charges: [],
    payments: [],
    existingBillingPeriods: new Set(),
    asOfDate: "2026-04-01",
  });
  assert.deepEqual(due.map((d) => d.amount), ["50.00", "52.50", "55.13"]);
  assert.equal(due[2].new_balance, "1157.63");
});

run("B 1000 payment 200 on Jan 15", () => {
  const due = generateDueInterestPeriods({
    debt: { status: "active", principal_original: "1000.00" },
    rules: [baseRule],
    entries: [],
    charges: [],
    payments: [{ payment_date: "2026-01-15", allocations: [{ allocation_type: "principal", amount: "200.00" }] }],
    existingBillingPeriods: new Set(),
    asOfDate: "2026-04-01",
  });
  assert.deepEqual(due.map((d) => d.amount), ["40.00", "42.00", "44.10"]);
  assert.equal(due[2].new_balance, "926.10");
});

run("C mid-cycle payment before posting", () => {
  const due = generateDueInterestPeriods({
    debt: { status: "active", principal_original: "1000.00" },
    rules: [baseRule],
    entries: [],
    charges: [],
    payments: [{ payment_date: "2026-01-20", allocations: [{ allocation_type: "principal", amount: "300.00" }] }],
    existingBillingPeriods: new Set(),
    asOfDate: "2026-02-01",
  });
  assert.equal(due[0].previous_balance, "700.00");
  assert.equal(due[0].amount, "35.00");
});

run("D 2.5% rate", () => {
  const due = generateDueInterestPeriods({
    debt: { status: "active", principal_original: "1000.00" },
    rules: [{ ...baseRule, rate_percent: "2.5000" }],
    entries: [],
    charges: [],
    payments: [],
    existingBillingPeriods: new Set(),
    asOfDate: "2026-03-01",
  });
  assert.deepEqual(due.map((d) => d.amount), ["25.00", "25.63"]);
  assert.equal(due[1].new_balance, "1050.63");
});

run("E rounding stays 2 decimals", () => {
  const due = generateDueInterestPeriods({
    debt: { status: "active", principal_original: "1000.01" },
    rules: [baseRule],
    entries: [],
    charges: [],
    payments: [],
    existingBillingPeriods: new Set(),
    asOfDate: "2026-02-01",
  });
  assert.equal(due[0].amount, "50.00");
  assert.match(due[0].new_balance, /^\d+\.\d{2}$/);
});

run("F fully paid before posting", () => {
  const due = generateDueInterestPeriods({
    debt: { status: "active", principal_original: "1000.00" },
    rules: [baseRule],
    entries: [],
    charges: [],
    payments: [{ payment_date: "2026-01-10", allocations: [{ allocation_type: "principal", amount: "1000.00" }] }],
    existingBillingPeriods: new Set(),
    asOfDate: "2026-03-01",
  });
  assert.deepEqual(due.map((d) => d.amount), ["0.00", "0.00"]);
});

run("G duplicate cron run does not duplicate", () => {
  const existing = new Set(["2026-02-01", "2026-03-01"]);
  const due = generateDueInterestPeriods({
    debt: { status: "active", principal_original: "1000.00" },
    rules: [baseRule],
    entries: [
      { amount: "50.00", period_end: "2026-01-31", posted_date: "2026-02-01", is_void: false },
      { amount: "52.50", period_end: "2026-02-28", posted_date: "2026-03-01", is_void: false },
    ],
    charges: [],
    payments: [],
    existingBillingPeriods: existing,
    asOfDate: "2026-04-01",
  });
  assert.equal(due.length, 1);
  assert.equal(due[0].billing_period, "2026-04-01");
  assert.equal(due[0].previous_balance, "1102.50");
});

run("H missed cron catch-up posts due months once", () => {
  const due = generateDueInterestPeriods({
    debt: { status: "active", principal_original: "1000.00" },
    rules: [baseRule],
    entries: [],
    charges: [],
    payments: [],
    existingBillingPeriods: new Set(),
    asOfDate: "2026-04-15",
  });
  assert.deepEqual(due.map((d) => d.billing_period), ["2026-02-01", "2026-03-01", "2026-04-01"]);
});

run("Balance uses payments before posting date", () => {
  const buckets = calculateBalanceBucketsAsOf({
    principalOriginal: "1000.00",
    entries: [{ amount: "50.00", period_end: "2026-01-31", posted_date: "2026-02-01", is_void: false }],
    charges: [],
    payments: [{ payment_date: "2026-01-15", allocations: [{ allocation_type: "principal", amount: "200.00" }] }],
    asOfDate: "2026-02-01",
  });
  assert.equal(buckets.totalOutstanding, "800.00");
});

console.log("ALL TESTS PASSED");
