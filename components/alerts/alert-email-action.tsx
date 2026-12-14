"use client";

import { RiskEmailPanel, riskEmailResultMessage, type RiskEmailPreviewView } from "@/components/students/risk-email-panel";
import { apiGet, apiRequest } from "@/lib/api";
import { useRef, useState } from "react";

interface RiskEmailPreview extends RiskEmailPreviewView {
  attendance: { percent: number | null };
  previewHash: string | null;
  recipientSource?: "account" | "profile" | "manual" | null;
}

interface RiskEmailSendResult {
  duplicate: boolean;
  emailDelivery: { status: string; lastErrorCode: string | null } | null;
}

export function AlertEmailAction({ studentId, termId }: { studentId: string; termId: string }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [applying, setApplying] = useState(false);
  const [preview, setPreview] = useState<RiskEmailPreview | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const idempotencyKey = useRef<string | null>(null);

  function previewPath(recipientEmail?: string) {
    const query = new URLSearchParams({ termId });
    if (recipientEmail) query.set("recipientEmail", recipientEmail);
    return `/academic-risk/students/${encodeURIComponent(studentId)}/email-preview?${query.toString()}`;
  }

  async function loadPreview(recipientEmail?: string) {
    idempotencyKey.current = crypto.randomUUID();
    setError("");
    setResult("");
    setLoading(true);
    try {
      const response = await apiGet<RiskEmailPreview>(previewPath(recipientEmail));
      setPreview(response.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to preview the risk alert email.");
    } finally {
      setLoading(false);
    }
  }

  async function openPreview() {
    setOpen(true);
    setPreview(null);
    await loadPreview();
  }

  async function applyRecipient(email: string) {
    setApplying(true);
    try {
      await loadPreview(email);
    } finally {
      setApplying(false);
    }
  }

  async function confirmSend() {
    if (!preview?.canSend || !preview.previewHash || !preview.alertId || sending) return;
    const key = idempotencyKey.current ?? crypto.randomUUID();
    idempotencyKey.current = key;
    setSending(true);
    setError("");
    setResult("");
    try {
      const response = await apiRequest<RiskEmailSendResult>(`/academic-risk/students/${encodeURIComponent(studentId)}/send-alert-email`, {
        method: "POST",
        headers: { "Idempotency-Key": key },
        body: JSON.stringify({ termId, alertId: preview.alertId, confirm: true, previewHash: preview.previewHash, recipientEmail: preview.recipient }),
      });
      setResult(riskEmailResultMessage({
        duplicate: response.data.duplicate,
        status: response.data.emailDelivery?.status ?? null,
        lastErrorCode: response.data.emailDelivery?.lastErrorCode ?? null,
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to send the risk alert email.");
    } finally {
      setSending(false);
    }
  }

  return (
    <RiskEmailPanel
      gateReasons={[]}
      canOpenPreview
      canOfferSend={false}
      open={open}
      loading={loading}
      sending={sending}
      error={error}
      preview={preview ? {
        canSend: preview.canSend,
        blockReasons: preview.blockReasons,
        studentName: preview.studentName,
        recipient: preview.recipient,
        recipientStatus: preview.recipientStatus,
        termLabel: preview.termLabel,
        classification: preview.classification,
        attendancePercent: preview.attendance?.percent ?? null,
        assessmentAverage: preview.assessmentAverage,
        gpa: preview.gpa,
        cgpa: preview.cgpa,
        reasons: preview.reasons,
        subject: preview.subject,
        text: preview.text,
        alertId: preview.alertId,
        calculationVersion: preview.calculationVersion,
      } : null}
      result={result}
      onOpen={() => void openPreview()}
      onClose={() => { if (!sending) setOpen(false); }}
      onConfirm={() => void confirmSend()}
      onApplyRecipient={(email) => void applyRecipient(email)}
      applyingRecipient={applying}
    />
  );
}
