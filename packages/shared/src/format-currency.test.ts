import { test } from "node:test";
import assert from "node:assert/strict";
import { formatBDT, formatMoney, formatSignedMoney } from "./format-currency.ts";

test("money always shows paisa; prices drop trailing zeros", () => {
  assert.equal(formatMoney("18975"), "৳18,975.00");
  assert.equal(formatMoney("0.5"), "৳0.50");
  assert.equal(formatBDT("6500.00"), "৳6,500");
  assert.equal(formatBDT("6500.50"), "৳6,500.5");
});

test("negatives put a true minus before the taka sign", () => {
  assert.equal(formatSignedMoney("-500"), "−৳500.00");
  assert.equal(formatSignedMoney("500"), "৳500.00");
});
