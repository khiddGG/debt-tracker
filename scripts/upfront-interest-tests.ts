import assert from "node:assert/strict";
import { upfrontInterestAmount, initialTotalOwed, firstDueDate, nextAutoDueDate } from "../lib/calculations/upfront-interest";
import { nextMonthlyAnniversary } from "../lib/dates";

function run(name: string, fn: () => void) {
  try { fn(); console.log(`PASS ${name}`); }
  catch (e) { console.error(`FAIL ${name}`); throw e; }
}

run("A no-interest debt computes zero upfront interest", () => {
  const interest = upfrontInterestAmount({ principal: "5000.00", interestType: "none" });
  assert.equal(interest, "0.00");
  assert.equal(initialTotalOwed("5000.00", interest), "5000.00");
  assert.equal(firstDueDate("2026-01-15"), "2026-02-15");
});

run("B percentage interest is computed once", () => {
  const interest = upfrontInterestAmount({ principal: "10000.00", interestType: "percentage", ratePercent: "10" });
  assert.equal(interest, "1000.00");
  assert.equal(initialTotalOwed("10000.00", interest), "11000.00");
});

run("C short-month due dates keep original borrowing-day anchor", () => {
  assert.equal(firstDueDate("2026-01-31"), "2026-02-28");
  assert.equal(nextMonthlyAnniversary("2026-01-31", "2026-02-28"), "2026-03-31");
});

run("D partial payment keeps the next generated due date", () => {
  const due = nextAutoDueDate({
    borrowedDate: "2026-01-31",
    paymentDate: "2026-02-10",
    currentBalance: "11000.00",
    paymentAmount: "1000.00",
  });
  assert.equal(due, "2026-02-28");
  assert.equal(nextAutoDueDate({
    borrowedDate: "2026-01-31",
    paymentDate: "2026-02-28",
    currentBalance: "11000.00",
    paymentAmount: "1000.00",
  }), "2026-03-31");
});

run("E full payment clears future due dates", () => {
  const due = nextAutoDueDate({
    borrowedDate: "2026-01-31",
    paymentDate: "2026-02-10",
    currentBalance: "1000.00",
    paymentAmount: "1000.00",
  });
  assert.equal(due, null);
});

console.log("ALL UPFRONT INTEREST TESTS PASSED");
