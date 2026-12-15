import { test } from "node:test";
import { strict as assert } from "node:assert";
import { institutionalCharge } from "../packages/domain/institutionalPricing.js";

test("programme charges are per case and never charge families", () => {
  assert.deepEqual(institutionalCharge("PROGRAMME", 3), {
    familyPaise: 0, programmePaise: 60_000, branchPaise: 0, totalPaise: 60_000,
  });
});

test("branch pricing is a monthly fixed charge, independent of volume", () => {
  assert.equal(institutionalCharge("BRANCH", 100).totalPaise, 500_000);
  assert.equal(institutionalCharge("BRANCH", 0).familyPaise, 0);
  assert.throws(() => institutionalCharge("PROGRAMME", -1));
  assert.throws(() => institutionalCharge("PROGRAMME", Number.MAX_SAFE_INTEGER));
});
