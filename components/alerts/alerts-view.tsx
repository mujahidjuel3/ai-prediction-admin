"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { apiPatch, apiPost } from "@/lib/api";
import { useApiList } from "@/lib/use-api-list";
import { useState } from "react";

interface Alert { id:string; category:string; severity:string; reason:string; recommendation:string|null; status:string; createdAt:string; resolvedAt:string|null; student:{id:string;studentNumber:string;name:string}; term:{label:string}; }
interface Term { id: string; label: string; code: string; }
interface AnalysisResult {
  alertsCreated: number;
  notificationsCreated: number;
  alertsWouldCreate?: number;
  notificationsWouldCreate?: number;
  emailSent: boolean;
  thresholdApproval: string;
  persistence?: "dry_run" | "persisted";
  message?: string;
}

function classification(alert: Alert): string {
  if (!alert.recommendation) return alert.severity;
  try {
    const parsed = JSON.parse(alert.recommendation) as { classification?: string };
    return parsed.classification ?? alert.severity;
  } catch {
    return alert.severity;
  }
}

export function AlertsView() {
  const { items, loading, error, reload } = useApiList<Alert>("/alerts?page=1&pageSize=100");
  const { items: terms } = useApiList<Term>("/terms?page=1&pageSize=100");
  const [termId, setTermId] = useState("");
  const [busyId,setBusyId]=useState(""); const [feedback,setFeedback]=useState(""); const [actionError,setActionError]=useState("");
  async function setStatus(alert:Alert,status:"ACKNOWLEDGED"|"RESOLVED") { if(busyId)return; setBusyId(alert.id);setFeedback("");setActionError("");try { await apiPatch(`/alerts/${alert.id}`,{status}); const result=await reload();setFeedback(result.ok?`Alert ${status.toLowerCase()}. Resolved and acknowledged history is kept.`: `Alert ${status.toLowerCase()}, but the list could not refresh: ${result.error}`); } catch (cause) { setActionError(cause instanceof Error?cause.message:"Unable to update alert."); } finally { setBusyId(""); } }
  async function analyze() {
    if (busyId || !termId) return;
    setBusyId("analyze"); setFeedback(""); setActionError("");
    try {
      const result = await apiPost<AnalysisResult>("/academic-risk/analyze", { termId });
      const refreshed = await reload();
      const data = result.data;
      const dryRun = data.persistence === "dry_run" || data.thresholdApproval !== "approved";
      const summary = dryRun
        ? `Dry-run preview only (thresholds pending approval). Would create ${data.alertsWouldCreate ?? 0} alerts and ${data.notificationsWouldCreate ?? 0} inbox notices. Nothing was persisted.`
        : `${data.alertsCreated} new alerts, ${data.notificationsCreated} admin inbox notices persisted.`;
      setFeedback(`Rule-based analysis finished. ${summary} No email was sent. Thresholds are ${data.thresholdApproval.replaceAll("_", " ")}.${refreshed.ok ? "" : ` List refresh failed: ${refreshed.error}`}`);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Unable to analyze this term.");
    } finally {
      setBusyId("");
    }
  }
  return <div className="space-y-4">
    <PageHeader title="Rule-Based Academic Risk Analysis" description="Alerts come from stored academic records and proposed thresholds that are pending admin approval. This is not an ML prediction. Analysis does not email students." />
    <Card className="space-y-3 p-4">
      <h2 className="text-lg font-semibold leading-6 text-slate-900">Analyze a term</h2>
      <p className="text-[13px] leading-5 text-slate-600">Runs the rule engine for enrolled students in the selected term. While thresholds are pending approval, analysis is dry-run only and does not create alerts. After approval, open or acknowledged alerts for the same rule are not duplicated. Resolved alerts stay in history.</p>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <Select label="Academic term" value={termId} onChange={(event) => setTermId(event.target.value)} options={[{ label: "Select a term", value: "" }, ...terms.map((term) => ({ label: `${term.code} · ${term.label}`, value: term.id }))]} />
        <Button type="button" disabled={!termId || Boolean(busyId)} onClick={() => void analyze()}>{busyId === "analyze" ? "Analyzing…" : "Analyze term"}</Button>
      </div>
    </Card>
    {feedback?<p role="status" className="text-sm">{feedback}</p>:null}{actionError?<p role="alert" className="text-sm text-danger">{actionError}</p>:null}{loading?<LoadingState label="Loading alerts"/>:error?<ErrorState description={error} onRetry={()=>void reload()}/>:items.length===0?<Card><EmptyState title="No stored alerts" description="No rule-based alerts are stored yet. Analyze a term after attendance, assessment, or GPA records exist."/></Card>:<div className="space-y-3">{items.map((alert)=><Card key={alert.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"><div><p className="font-medium text-slate-900">{alert.student.name} · {alert.student.studentNumber}</p><p className="mt-1 text-sm leading-5 text-slate-700">{alert.reason}</p><p className="mt-2 text-xs leading-4 text-slate-600">{alert.term.label} · {classification(alert)} · {alert.category} · {alert.status} · {new Date(alert.createdAt).toLocaleString()}{alert.resolvedAt ? ` · resolved ${new Date(alert.resolvedAt).toLocaleString()}` : ""}</p></div><div className="flex shrink-0 gap-2">{alert.status==="OPEN"?<Button size="sm" variant="outline" disabled={Boolean(busyId)} onClick={()=>void setStatus(alert,"ACKNOWLEDGED")}>Acknowledge</Button>:null}{alert.status!=="RESOLVED"?<Button size="sm" disabled={Boolean(busyId)} onClick={()=>void setStatus(alert,"RESOLVED")}>{busyId===alert.id?"Saving…":"Resolve"}</Button>:null}</div></Card>)}</div>}</div>;
}
