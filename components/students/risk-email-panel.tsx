"use client";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LoadingState } from "@/components/ui/loading-state";
import { isRecipientEmail, recipientLabel } from "@/lib/risk-email-recipient";
import { useState } from "react";

export interface RiskEmailPreviewView {
  canSend: boolean;
  blockReasons: string[];
  studentName: string | null;
  recipient: string | null;
  recipientStatus?: "ready" | "missing" | "opted_out" | null;
  termLabel: string | null;
  classification: string | null;
  attendancePercent: number | null;
  assessmentAverage: number | null;
  gpa: number | null;
  cgpa: number | null;
  reasons: { ruleId: string; summary: string }[];
  subject: string | null;
  text: string | null;
  alertId: string | null;
  calculationVersion: string;
}

export interface RiskEmailResultView {
  duplicate: boolean;
  status: string | null;
  lastErrorCode: string | null;
}

function recorded(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "No records available";
  return String(value);
}

export function riskEmailGateReasons(input: {
  thresholdApproval: string | null;
  classification: string | null;
  hasActionableAlert: boolean;
  hasProfileEmail: boolean;
  hasLinkedAccount: boolean;
}): string[] {
  const reasons: string[] = [];
  if (input.thresholdApproval !== "approved") reasons.push("Risk thresholds are still pending institutional approval.");
  if (!input.classification || input.classification === "LOW") reasons.push("No actionable risk classification is available.");
  if (!input.hasActionableAlert) reasons.push("No actionable stored risk alert is available.");
  if (!input.hasProfileEmail) reasons.push("The student profile has no email.");
  if (!input.hasLinkedAccount) reasons.push("This student has no linked account.");
  return reasons;
}

export function riskEmailResultMessage(result: RiskEmailResultView): string {
  const status = result.status === "SMTP_ACCEPTED"
    ? "Accepted by the provider. This does not confirm inbox delivery."
    : result.status === "FAILED"
      ? `Failed${result.lastErrorCode ? ` (${result.lastErrorCode})` : ""}.`
      : result.status === "PENDING"
        ? "Pending. The provider has not accepted the message."
        : result.status === "SENDING"
          ? "Sending."
          : result.status === "SUPPRESSED_PREFERENCE"
            ? "Not sent because the recipient has not opted in."
            : result.status === "SKIPPED_DISABLED"
              ? "Not sent because email delivery is turned off."
              : result.status ?? "No delivery status was returned.";
  return `${result.duplicate ? "This confirmation was already used, so the message was not sent again. " : ""}${status}`;
}

export function RiskEmailPanel({
  gateReasons,
  canOpenPreview,
  canOfferSend,
  open,
  loading,
  sending,
  error,
  preview,
  result,
  onOpen,
  onClose,
  onConfirm,
  onApplyRecipient,
  applyingRecipient = false,
}: {
  gateReasons: string[];
  canOpenPreview: boolean;
  canOfferSend: boolean;
  open: boolean;
  loading: boolean;
  sending: boolean;
  error: string;
  preview: RiskEmailPreviewView | null;
  result: string;
  onOpen: () => void;
  onClose: () => void;
  onConfirm: () => void;
  onApplyRecipient?: (email: string) => void;
  applyingRecipient?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState("");
  const confirmVisible = Boolean(preview?.canSend);
  const destination = preview?.recipientStatus === "ready" ? preview.recipient : null;
  function applyDraft() {
    if (!onApplyRecipient) return;
    if (!isRecipientEmail(draft)) {
      setDraftError("Enter a valid recipient email address.");
      return;
    }
    setDraftError("");
    onApplyRecipient(draft.trim().toLowerCase());
  }
  return (
    <div className="space-y-2">
      {gateReasons.map((reason) => <p key={reason}>{reason}</p>)}
      {canOfferSend || canOpenPreview ? <Button type="button" variant={canOfferSend ? "primary" : "outline"} onClick={onOpen}>Preview risk email</Button> : <p className="text-[13px] leading-5 text-slate-600">Risk email preview is unavailable.</p>}
      <Dialog
        open={open}
        title={confirmVisible ? "Send Alert Email" : "Alert email preview"}
        description="This review does not send email. Confirmation is required before any message is sent."
        size="lg"
        onClose={onClose}
      >
        {loading ? <LoadingState label="Loading email preview" /> : null}
        {sending ? <p role="status">Sending…</p> : null}
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        {preview ? (
          <div className="space-y-2 text-sm leading-5 text-slate-700">
            <p>Student: {preview.studentName ?? "No records available"}</p>
            <p>Recipient: {recipientLabel(preview.recipient, preview.recipientStatus)}</p>
            {destination ? <p>This alert will be sent to {destination}.</p> : null}
            {onApplyRecipient ? (
              <div className="space-y-2 rounded-md border border-slate-200 p-3">
                <Input id="alert-recipient-email" label="Enter recipient email address" type="email" autoComplete="email" value={draft} error={draftError} hint="Used only for this alert. The registered student email is not changed." onChange={(event) => setDraft(event.target.value)} />
                <Button type="button" variant="outline" disabled={applyingRecipient || sending} onClick={applyDraft}>{preview.recipientStatus === "missing" ? "Add Recipient Email" : "Use this address for this alert"}</Button>
              </div>
            ) : null}
            <p>Term: {preview.termLabel ?? "No records available"}</p>
            <p>Risk category: {preview.classification ?? "No records available"}</p>
            <p>Attendance: {preview.attendancePercent == null ? "No records available" : `${preview.attendancePercent}%`}</p>
            <p>Assessment average: {preview.assessmentAverage == null ? "No records available" : `${preview.assessmentAverage}%`}</p>
            <p>GPA: {recorded(preview.gpa)} · CGPA: {recorded(preview.cgpa)}</p>
            {preview.reasons.length ? <ul className="list-disc space-y-1 pl-5">{preview.reasons.map((reason) => <li key={reason.ruleId}>{reason.ruleId}: {reason.summary}</li>)}</ul> : <p>No records available</p>}
            <p>Subject: {preview.subject ?? "No records available"}</p>
            <pre className="whitespace-pre-wrap rounded-md bg-slate-50 p-3 text-[13px] leading-5 text-slate-700">{preview.text ?? "No records available"}</pre>
            <p className="text-xs leading-4 text-slate-600">Alert {preview.alertId ?? "No records available"} · {preview.calculationVersion}</p>
            {preview.blockReasons.map((reason) => <p key={reason}>{reason}</p>)}
            {result ? <p role="status">{result}</p> : null}
            {confirmVisible ? <Button type="button" disabled={sending} onClick={onConfirm}>{sending ? "Sending…" : "Confirm and send"}</Button> : <p>No confirm button is shown because this email cannot be sent.</p>}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
