"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { apiGet } from "@/lib/api";
import { BookOpen, Building2, GraduationCap, Users, BellRing, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

interface Summary {
  students: number;
  departments: number;
  teachers: number;
  courses: number;
  offerings: number;
  openAlerts: number;
  academicSummaries: number;
}
interface RiskSummary {
  engine: string;
  thresholdApproval: string;
  emailEnabled: boolean;
  openAlerts: number;
}
interface Analytics {
  studentCount: number;
  predictionCount: number;
  alertsBySeverityAndStatus: { severity: string; status: string; _count: number }[];
}

export function DashboardView() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [risk, setRisk] = useState<RiskSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [s, a] = await Promise.all([
        apiGet<Summary>("/dashboard/summary"),
        apiGet<Analytics>("/analytics/summary"),
      ]);
      setSummary(s.data);
      setAnalytics(a.data);
      try {
        setRisk((await apiGet<RiskSummary>("/academic-risk/summary")).data);
      } catch {
        setRisk(null);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Administration overview"
        description="Live counts from the Academic Sentinel database."
      />
      {loading ? (
        <LoadingState label="Loading database summary" />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void load()} />
      ) : summary && analytics ? (
        <>
          <section className="grid grid-cols-1 gap-4 xs:grid-cols-2 xl:grid-cols-3">
            <StatCard label="Students" value={summary.students} icon={Users} href="/students" />
            <StatCard label="Teachers" value={summary.teachers} icon={GraduationCap} href="/teachers" />
            <StatCard label="Departments" value={summary.departments} icon={Building2} href="/departments" />
            <StatCard label="Courses" value={summary.courses} icon={BookOpen} href="/courses" />
            <StatCard label="Offerings" value={summary.offerings} icon={BookOpen} href="/courses" />
            <StatCard label="Open alerts" value={summary.openAlerts} icon={BellRing} href="/alerts" />
            <StatCard label="Academic summaries" value={summary.academicSummaries} icon={BookOpen} href="/students" />
          </section>
          {summary.academicSummaries === 0 ? (
            <Card>
              <CardContent className="pt-6">
                <EmptyState title="No academic summaries stored" description="GPA, CGPA, attendance, and assessment summaries appear here only after they are calculated and saved. Demo calculation versions are excluded." />
              </CardContent>
            </Card>
          ) : (
            <p className="text-sm leading-5 text-slate-600">{summary.academicSummaries} stored institutional academic summaries. Demo calculation versions are excluded.</p>
          )}
          <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Prediction status</CardTitle>
                <CardDescription>Stored model results only. Production generation remains gated.</CardDescription>
              </CardHeader>
              <CardContent>
                {analytics.predictionCount === 0 ? (
                  <EmptyState
                    title="No records available"
                    description="No validated prediction records are stored for this institution."
                  />
                ) : (
                  <p className="text-2xl font-semibold">{analytics.predictionCount} stored predictions</p>
                )}
                <Link className="mt-3 inline-flex text-sm font-medium text-primary" href="/predictions">
                  Open predictions
                </Link>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Alerts by stored severity and status</CardTitle>
                <CardDescription>Database alert records; no risk labels are inferred here.</CardDescription>
              </CardHeader>
              <CardContent>
                {analytics.alertsBySeverityAndStatus.length === 0 ? (
                  <EmptyState title="No alert aggregates" description="There are no stored alerts for the current scope." />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {analytics.alertsBySeverityAndStatus.map((row) => (
                      <li key={`${row.severity}-${row.status}`} className="flex justify-between py-2 text-sm">
                        <span className="capitalize">
                          {row.severity.toLowerCase()} · {row.status.toLowerCase()}
                        </span>
                        <strong>{row._count}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </section>
          <Card>
            <CardHeader>
              <CardTitle>
                <span className="inline-flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4" />
                  Rule-Based Academic Risk Analysis
                </span>
              </CardTitle>
              <CardDescription>Stored rule alerts only. This is not an ML prediction, and analysis does not send email.</CardDescription>
            </CardHeader>
            <CardContent>
              {risk ? (
                <p className="text-sm leading-5 text-slate-700">{risk.openAlerts} open or acknowledged rule alerts. Thresholds are {risk.thresholdApproval.replaceAll("_", " ")}. {risk.emailEnabled ? "Manual risk email can be sent after preview and confirmation." : "Email delivery is turned off."}</p>
              ) : (
                <EmptyState title="No risk summary available" description="Rule-alert counts could not be loaded. Institutional risk is not inferred on this page." />
              )}
              <Link className="mt-3 inline-flex text-sm font-medium text-primary" href="/alerts">Open alerts</Link>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>
                <span className="inline-flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4" />
                  Model risk distribution
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-5 text-slate-600">
                ML risk distribution stays unavailable until an approved model exists. The rule engine above is separate and does not create predictions.
              </p>
              <Link className="mt-3 inline-flex text-sm font-medium text-primary" href="/analytics">
                Open analytics
              </Link>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
