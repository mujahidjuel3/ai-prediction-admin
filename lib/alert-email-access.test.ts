import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canPreviewRiskEmail } from "./alert-email-access.ts";

const approved = {
  role: "ADMIN",
  thresholdApproval: "approved",
  status: "OPEN",
  classification: "HIGH",
  termId: "term-1",
};

describe("early warning risk email access", () => {
  it("shows preview for an administrator when thresholds are approved", () => {
    assert.equal(canPreviewRiskEmail(approved), true);
    assert.equal(canPreviewRiskEmail({ ...approved, classification: "CRITICAL", status: "ACKNOWLEDGED" }), true);
    assert.equal(canPreviewRiskEmail({ ...approved, classification: "MEDIUM" }), true);
  });

  it("keeps preview closed until threshold approval and for non-admin roles", () => {
    assert.equal(canPreviewRiskEmail({ ...approved, thresholdApproval: "pending_admin_approval" }), false);
    assert.equal(canPreviewRiskEmail({ ...approved, thresholdApproval: null }), false);
    assert.equal(canPreviewRiskEmail({ ...approved, role: "TEACHER" }), false);
    assert.equal(canPreviewRiskEmail({ ...approved, role: "STUDENT" }), false);
  });

  it("does not offer preview for a resolved, low, or termless alert", () => {
    assert.equal(canPreviewRiskEmail({ ...approved, status: "RESOLVED" }), false);
    assert.equal(canPreviewRiskEmail({ ...approved, classification: "LOW" }), false);
    assert.equal(canPreviewRiskEmail({ ...approved, termId: "" }), false);
  });
});
