// Unit checks for the pure owner-matching helpers.
import assert from "node:assert/strict";
import { emailFromIdToken, emailFromUserInfo, isOwnerEmail, maskEmail, normalizeEmail, parseOwnerList } from "../lib/owner.ts";

const b64url = (o) => Buffer.from(JSON.stringify(o), "utf8").toString("base64url");
const jwt = (p) => `${b64url({ alg: "RS256" })}.${b64url(p)}.sig`;

let n = 0;
const t = (name, fn) => { fn(); n++; console.log(`PASS  ${name}`); };

t("normalize strips quotes, spaces, mailto, capitals", () => {
  assert.equal(normalizeEmail('  "Mailto:Ahmed.Samir.Farid@Gmail.com"  '), "ahmed.samir.farid@gmail.com");
  assert.equal(normalizeEmail("a@b.com\u200b"), "a@b.com");
  assert.equal(normalizeEmail("a@b.com."), "a@b.com");
});

t("owner list splits on comma/semicolon/space", () => {
  assert.deepEqual(parseOwnerList('"a@b.com", c@d.com; e@f.com\n g@h.com'), ["a@b.com", "c@d.com", "e@f.com", "g@h.com"]);
  assert.deepEqual(parseOwnerList(""), []);
});

t("exact and gmail-equivalent matches", () => {
  assert.equal(isOwnerEmail("ahmed.samir.farid@gmail.com", ["ahmed.samir.farid@gmail.com"]), true);
  assert.equal(isOwnerEmail("AhmedSamirFarid@googlemail.com", ["ahmed.samir.farid@gmail.com"]), true);
  assert.equal(isOwnerEmail("ahmed.samir.farid@outlook.com", ["ahmed.samir.farid@gmail.com"]), false);
  assert.equal(isOwnerEmail("", ["a@b.com"]), false);
  assert.equal(isOwnerEmail("a@b.com", []), false);
});

t("mask keeps first three characters and the domain", () => {
  assert.equal(maskEmail("ahmed.samir.farid@gmail.com"), "ahm***@gmail.com");
  assert.equal(maskEmail("ab@x.com"), "ab***@x.com");
  assert.equal(maskEmail(""), "(none)");
});

t("id_token claims", () => {
  assert.deepEqual(
    { ...emailFromIdToken(jwt({ email: "A@B.com", email_verified: true })) },
    { email: "a@b.com", verified: true, source: "id_token", name: undefined },
  );
  assert.equal(emailFromIdToken(jwt({ email_verified: true })), null);
  assert.equal(emailFromIdToken("garbage"), null);
  assert.equal(emailFromIdToken(undefined), null);
  assert.equal(emailFromIdToken(jwt({ email: "a@b.com", email_verified: false })).verified, false);
});

t("userinfo payload", () => {
  assert.equal(emailFromUserInfo({ email: "A@B.com", email_verified: true }).email, "a@b.com");
  assert.equal(emailFromUserInfo({}), null);
  assert.equal(emailFromUserInfo(null), null);
});

console.log(`\n${n} unit checks passed`);
