"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api";
import { useEffect, useState } from "react";

interface RiskSummary { engine: string; thresholdApproval: string; emailEnabled: boolean; openAlerts: number; bySeverityAndStatus: { severity: string; status: string; _count: number }[]; }
interface Analytics {
  studentCount: number;
  predictionCount: number;
  alertsBySeverityAndStatus: { severity: string; status: string; _count: number }[];
}

export function AnalyticsView() {
  const [data, setData] = useState<Analytics | null>(null);
  const [risk, setRisk] = useState<RiskSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      setData((await apiGet<Analytics>("/analytics/summary")).data);
      try { setRisk((await apiGet<RiskSummary>("/academic-risk/summary")).data); } catch { setRisk(null); }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load analytics.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="space-y-4">
      <PageHeader title="Analytics" description="Rule-based academic risk uses stored records and proposed thresholds pending approval. It is not an ML prediction." />
      {loading ? <LoadingState label="Loading analytics" /> : error ? <ErrorState description={error} onRetry={() => void load()} /> : data ? (
        <>
          <section className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Active students in scope</CardTitle></CardHeader>
              <CardContent className="text-2xl font-semibold leading-tight text-slate-900">{data.studentCount}</CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Stored predictions</CardTitle></CardHeader>
              <CardContent className="text-2xl font-semibold leading-tight text-slate-900">{data.predictionCount}</CardContent>
            </Card>
          </section>
          <Card>
            <CardHeader>
              <CardTitle>Stored alerts</CardTitle>
              <CardDescription>Grouped by persisted severity and status.</CardDescription>
            </CardHeader>
            <CardContent>
              {data.alertsBySeverityAndStatus.length ? (
                <ul className="divide-y divide-slate-100">
                  {data.alertsBySeverityAndStatus.map((row) => (
                    <li key={`${row.severity}-${row.status}`} className="flex justify-between py-2 text-sm leading-5">
                      <span>{row.severity} · {row.status}</span>
                      <strong>{row._count}</strong>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No records available" description="No alert rows are available for this account's scope." />}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Rule-Based Academic Risk Analysis</CardTitle>
              <CardDescription>Open and acknowledged rule alerts. Thresholds are pending admin approval. No email is sent.</CardDescription>
            </CardHeader>
            <CardContent>
              {!risk ? <EmptyState title="No risk summary available" description="Stored rule-alert counts could not be loaded." /> : risk.bySeverityAndStatus.length ? (
                <ul className="divide-y divide-slate-100">
                  {risk.bySeverityAndStatus.map((row) => (
                    <li key={`${row.severity}-${row.status}`} className="flex justify-between py-2 text-sm leading-5">
                      <span>{row.severity} · {row.status}</span>
                      <strong>{row._count}</strong>
                    </li>
                  ))}
                </ul>
              ) : <EmptyState title="No rule alerts" description={`${risk.openAlerts} open rule alerts. Analyze a term from the alerts page after academic records exist.`} />}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Unavailable measures</CardTitle>
              <CardDescription>These aggregates are not calculated on this page.</CardDescription>
            </CardHeader>
            <CardContent className="text-sm leading-5 text-slate-600">
              GPA trends and attendance distributions are not charted here. Student profiles show the stored values used by the rule engine. Predictions are not generated from these thresholds.
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
