import assert from "node:assert/strict";
import { getNextInterestPreview } from "../lib/calculations/interest";
import { fromCents, toCents } from "../lib/calculations/money";

function run(name: string, fn: () => void) {
  try { fn(); console.log(`PASS ${name}`); }
  catch (e) { console.error(`FAIL ${name}`); throw e; }
}

const monthlyRule = {
  id: "rule-1",
  interest_type: "percentage" as const,
  rate_percent: "7.0000",
  fixed_amount: null,
  frequency: "monthly" as const,
  calculation_base: "current_balance" as const,
  calculation_method: "compounded" as const,
  start_date: "2026-01-15",
  monthly_posting_day: 15,
  is_active: true,
};

run("A partial payment preview", () => {
  const p = getNextInterestPreview({
    debt: { status: "active", principal_original: "10000.00", current_balance: "7490.00" },
    rule: monthlyRule,
    paymentDate: "2026-12-19",
    proposedPaymentAmount: "1000.00",
  });
  assert.equal(fromCents(toCents("7490.00") - toCents("1000.00")), "6490.00");
  assert.equal(p.nextPostingDate, "2027-01-15");
  assert.equal(p.estimatedInterest, "454.30");
  assert.equal(p.projectedBalance, "6944.30");
});

run("B next monthly interest uses remaining balance", () => {
  const p = getNextInterestPreview({
    debt: { status: "active", principal_original: "10000.00", current_balance: "6490.00" },
    rule: monthlyRule,
    paymentDate: "2026-12-19",
    proposedPaymentAmount: "0.00",
  });
  assert.equal(p.estimatedInterest, "454.30");
  assert.equal(p.projectedBalance, "6944.30");
});

run("C full payment", () => {
  const p = getNextInterestPreview({
    debt: { status: "active", principal_original: "7490.00", current_balance: "7490.00" },
    rule: monthlyRule,
    paymentDate: "2026-12-19",
    proposedPaymentAmount: "7490.00",
  });
  assert.equal(p.projectedBalance, "0.00");
  assert.equal(p.estimatedInterest, "0.00");
  assert.match(p.note.toLowerCase(), /fully settled/);
});

run("D no interest debt", () => {
  const p = getNextInterestPreview({
    debt: { status: "active", principal_original: "5000.00", current_balance: "5000.00" },
    rule: { ...monthlyRule, interest_type: "none" },
    paymentDate: "2026-12-19",
    proposedPaymentAmount: "1000.00",
  });
  assert.equal(p.estimatedInterest, "0.00");
  assert.equal(p.projectedBalance, "4000.00");
});

run("E payment date changes preview schedule", () => {
  const before = getNextInterestPreview({
    debt: { status: "active", principal_original: "7490.00", current_balance: "7490.00" },
    rule: monthlyRule,
    paymentDate: "2026-12-19",
    proposedPaymentAmount: "1000.00",
  });
  const after = getNextInterestPreview({
    debt: { status: "active", principal_original: "7490.00", current_balance: "7490.00" },
    rule: monthlyRule,
    paymentDate: "2027-01-16",
    proposedPaymentAmount: "1000.00",
  });
  assert.equal(before.nextPostingDate, "2027-01-15");
  assert.equal(after.nextPostingDate, "2027-02-15");
});

run("F multiple partial payments use latest balance", () => {
  const first = getNextInterestPreview({
    debt: { status: "active", principal_original: "10000.00", current_balance: "7490.00" },
    rule: monthlyRule,
    paymentDate: "2026-12-19",
    proposedPaymentAmount: "1000.00",
  });
  const second = getNextInterestPreview({
    debt: { status: "active", principal_original: "10000.00", current_balance: "6490.00" },
    rule: monthlyRule,
    paymentDate: "2026-12-20",
    proposedPaymentAmount: "490.00",
  });
  assert.equal(first.projectedBalance, "6944.30");
  assert.equal(second.estimatedInterest, "420.00");
  assert.equal(second.projectedBalance, "6420.00");
});

console.log("ALL PREVIEW TESTS PASSED");
