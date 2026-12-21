import test from "node:test";
import assert from "node:assert/strict";
import { plainDashes } from "./dom.js";

test("plainDashes keeps numeric ranges tight and spaces prose dashes", () => {
  assert.equal(plainDashes("2\u20133 days"), "2-3 days");
  assert.equal(plainDashes("by 10\u201325%"), "by 10-25%");
  assert.equal(plainDashes("payments \u2014 multi-currency"), "payments - multi-currency");
  assert.equal(plainDashes("Feb 2022 \u2013 Sep 2023"), "Feb 2022 - Sep 2023");
});
