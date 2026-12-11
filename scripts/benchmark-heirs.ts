import assert from "node:assert/strict";
import { familyFixtures } from "../fixtures/families.js";
import { succession } from "../packages/domain/succession.js";

// Spec 11.3: every listed relative must be on the contact list (recall 100%), and no output ever states a share.
let expected = 0, found = 0, wrong = 0;
for (const family of familyFixtures) {
  const result = succession(family.people, family.deceasedSex, family.answers);
  const tokens = new Set(result.contactList.map(row => row.token));
  expected += family.mustContact.length;
  found += family.mustContact.filter(token => tokens.has(token)).length;
  wrong += family.mustNotContact.filter(token => tokens.has(token)).length;
  assert.doesNotMatch(JSON.stringify(result), /share|fraction|portion|exclud|entitle|percent/i, family.id);
}
const recall = found / expected;
console.log(JSON.stringify({ families: familyFixtures.length, expected, found, recall, wronglyListed: wrong }));
assert.equal(familyFixtures.length, 30);
assert.equal(recall, 1);
assert.equal(wrong, 0);
