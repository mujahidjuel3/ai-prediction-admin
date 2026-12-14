import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { invitationTokenFromUrl } from "./invitation-token.ts";

const token = "abcDEF123_-abcDEF123_-abcDEF123_-abcDEF12";

describe("invitation token extraction", () => {
  it("reads the token query parameter from an invitation URL", () => {
    const url = `https://admin.academicsentinel.live/accept-invitation?token=${encodeURIComponent(token)}`;
    assert.equal(invitationTokenFromUrl(url), token);
    assert.equal(invitationTokenFromUrl(`https://academicsentinel.live/accept-invitation?token=${encodeURIComponent(token)}`), token);
  });

  it("reads a token carried in the invitation path", () => {
    assert.equal(invitationTokenFromUrl(`https://admin.academicsentinel.live/accept-invitation/${encodeURIComponent(token)}`), token);
  });

  it("leaves the field empty when the invitation URL has no token", () => {
    assert.equal(invitationTokenFromUrl("https://admin.academicsentinel.live/accept-invitation"), "");
    assert.equal(invitationTokenFromUrl("https://admin.academicsentinel.live/accept-invitation?token=short"), "");
  });
});
