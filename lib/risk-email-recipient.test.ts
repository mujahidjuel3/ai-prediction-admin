import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isRecipientEmail, recipientLabel } from "./risk-email-recipient.ts";

describe("alert recipient entry", () => {
  it("accepts a normal email and rejects an invalid one", () => {
    assert.equal(isRecipientEmail(" Guardian@Example.edu "), true);
    assert.equal(isRecipientEmail("not-an-email"), false);
    assert.equal(isRecipientEmail(""), false);
  });

  it("labels a missing recipient and shows a resolved address", () => {
    assert.equal(recipientLabel(null, "missing"), "Recipient email not available");
    assert.equal(recipientLabel("student@example.edu", "ready"), "student@example.edu");
    assert.equal(recipientLabel("student@example.edu", "opted_out"), "student@example.edu");
  });
});
