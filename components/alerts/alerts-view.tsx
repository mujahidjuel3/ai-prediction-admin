"use client";

import { AlertEmailAction } from "@/components/alerts/alert-email-action";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { canPreviewRiskEmail } from "@/lib/alert-email-access";
import { useApiList } from "@/lib/use-api-list";
import { useEffect, useState } from "react";

interface Alert {
  id: string;
  category: string;
  severity: string;
  reason: string;
  recommendation: string | null;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
  student: { id: string; studentNumber: string; name: string };
  term: { id: string; label: string };
}
interface Term { id: string; label: string; code: string; }
interface AnalysisResult { alertsCreated: number; notificationsCreated: number; emailSent: boolean; thresholdApproval: string; }
interface RiskSummary { thresholdApproval: string; emailEnabled: boolean; }
interface SessionUser { role: "ADMIN" | "TEACHER" | "STUDENT"; }

function classification(alert: Alert): string {
  if (!alert.recommendation) return alert.severity;
  try {
    const parsed = JSON.parse(alert.recommendation) as { classification?: string };
    return parsed.classification ?? alert.severity;
  } catch {
    return alert.severity;
  }
}

export function AlertsView({ role: sessionRole }: { role: string | null }) {
  const { items, loading, error, reload } = useApiList<Alert>("/alerts?page=1&pageSize=100");
  const { items: terms } = useApiList<Term>("/terms?page=1&pageSize=100");
  const [termId, setTermId] = useState("");
  const [busyId, setBusyId] = useState("");
  const [feedback, setFeedback] = useState("");
  const [actionError, setActionError] = useState("");
  const [role, setRole] = useState<string | null>(sessionRole);
  const [thresholdApproval, setThresholdApproval] = useState<string | null>(null);
  const [emailEnabled, setEmailEnabled] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void apiGet<SessionUser>("/auth/me").then((result) => setRole(result.data.role)).catch(() => undefined);
      void apiGet<RiskSummary>("/academic-risk/summary").then((result) => {
        setThresholdApproval(result.data.thresholdApproval);
        setEmailEnabled(result.data.emailEnabled);
      }).catch(() => {
        setThresholdApproval(null);
        setEmailEnabled(false);
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function setStatus(alert: Alert, status: "ACKNOWLEDGED" | "RESOLVED") {
    if (busyId) return;
    setBusyId(alert.id);
    setFeedback("");
    setActionError("");
    try {
      await apiPatch(`/alerts/${alert.id}`, { status });
      const result = await reload();
      setFeedback(result.ok ? `Alert ${status.toLowerCase()}. Resolved and acknowledged history is kept.` : `Alert ${status.toLowerCase()}, but the list could not refresh: ${result.error}`);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Unable to update alert.");
    } finally {
      setBusyId("");
    }
  }

  async function analyze() {
    if (busyId || !termId) return;
    setBusyId("analyze");
    setFeedback("");
    setActionError("");
    try {
      const result = await apiPost<AnalysisResult>("/academic-risk/analyze", { termId });
      const refreshed = await reload();
      setThresholdApproval(result.data.thresholdApproval);
      setFeedback(`Rule-based analysis finished. ${result.data.alertsCreated} new alerts, ${result.data.notificationsCreated} admin inbox notices. No email was sent. Thresholds are ${result.data.thresholdApproval.replaceAll("_", " ")}.${refreshed.ok ? "" : ` List refresh failed: ${refreshed.error}`}`);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Unable to analyze this term.");
    } finally {
      setBusyId("");
    }
  }

  const policyApproved = thresholdApproval === "approved";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Early Warning Alerts"
        description="Alerts come from stored academic records. An administrator can preview a rule-based risk email for an open or acknowledged alert. Confirm and send appears only when institutional thresholds, email policy, recipient consent, and the preview hash all allow it. Analyzing a term does not send email."
      />
      <Card className="space-y-3 p-4">
        <h2 className="text-lg font-semibold leading-6 text-slate-900">Analyze a term</h2>
        <p className="text-[13px] leading-5 text-slate-600">Runs the rule engine for enrolled students in the selected term. An open or acknowledged alert for the same rule is not duplicated. Resolved alerts stay in history.</p>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
          <Select label="Academic term" value={termId} onChange={(event) => setTermId(event.target.value)} options={[{ label: "Select a term", value: "" }, ...terms.map((term) => ({ label: `${term.code} · ${term.label}`, value: term.id }))]} />
          <Button type="button" disabled={!termId || Boolean(busyId)} onClick={() => void analyze()}>{busyId === "analyze" ? "Analyzing…" : "Analyze term"}</Button>
        </div>
        <p className="text-[13px] leading-5 text-slate-600">{policyApproved
          ? emailEnabled
            ? "Email delivery is enabled. Confirm and send still requires a fresh preview, recipient consent, and an administrator session."
            : "Thresholds are approved. Confirm and send stays closed until email delivery policy is enabled."
          : "Institutional thresholds are still pending approval. Preview is available. Confirm and send stays closed."}</p>
      </Card>
      {feedback ? <p role="status" className="text-sm">{feedback}</p> : null}
      {actionError ? <p role="alert" className="text-sm text-danger">{actionError}</p> : null}
      {loading ? <LoadingState label="Loading alerts" /> : error ? <ErrorState description={error} onRetry={() => void reload()} /> : items.length === 0 ? (
        <Card><EmptyState title="No stored alerts" description="No rule-based alerts are stored yet. Analyze a term after attendance, assessment, or GPA records exist." /></Card>
      ) : (
        <div className="space-y-3">
          {items.map((alert) => {
            const level = classification(alert);
            const showEmail = canPreviewRiskEmail({
              role,
              status: alert.status,
              classification: level,
              termId: alert.term?.id,
            });
            return (
              <Card key={alert.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-medium text-slate-900">{alert.student.name} · {alert.student.studentNumber}</p>
                  <p className="mt-1 text-sm leading-5 text-slate-700">{alert.reason}</p>
                  <p className="mt-2 text-xs leading-4 text-slate-600">{alert.term.label} · {level} · {alert.category} · {alert.status} · {new Date(alert.createdAt).toLocaleString()}{alert.resolvedAt ? ` · resolved ${new Date(alert.resolvedAt).toLocaleString()}` : ""}</p>
                </div>
                <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                  <div className="flex gap-2">
                    {alert.status === "OPEN" ? <Button size="sm" variant="outline" disabled={Boolean(busyId)} onClick={() => void setStatus(alert, "ACKNOWLEDGED")}>Acknowledge</Button> : null}
                    {alert.status !== "RESOLVED" ? <Button size="sm" disabled={Boolean(busyId)} onClick={() => void setStatus(alert, "RESOLVED")}>{busyId === alert.id ? "Saving…" : "Resolve"}</Button> : null}
                  </div>
                  {showEmail ? <AlertEmailAction studentId={alert.student.id} termId={alert.term.id} /> : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
