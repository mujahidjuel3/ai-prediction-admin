"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { PageHeader } from "@/components/ui/page-header";
import { apiPost } from "@/lib/api";
import { CandidatePredictionPanel } from "@/components/predictions/candidate-prediction-panel";
import { MlStatusCard } from "@/components/predictions/ml-status-card";
import { useApiList } from "@/lib/use-api-list";

interface Prediction {
  id: string;
  riskLevel: string;
  probability: string | null;
  generatedAt: string;
  explanation?: { label?: string; isSynthetic?: boolean; contributingIndicators?: Record<string, number> } | null;
  featureSnapshot?: { isSynthetic?: boolean; demoLabel?: string } | null;
  student: { id: string; name: string; studentNumber: string };
  term: { label: string; code: string };
  modelVersion: { version: string; targetDefinition: string; metrics?: { isSynthetic?: boolean } | null };
  reviews: { id: string; outcome: string; rationale: string | null; createdAt: string; reviewer: { name: string; role: string } }[];
}

function isSyntheticPrediction(row: Prediction): boolean {
  const label = `${row.modelVersion.version} ${row.modelVersion.targetDefinition}`;
  return Boolean(
    row.explanation?.isSynthetic
    || row.featureSnapshot?.isSynthetic
    || row.modelVersion.metrics?.isSynthetic
    || row.explanation?.label?.includes("SYNTHETIC")
    || row.featureSnapshot?.demoLabel?.includes("SYNTHETIC")
    || /SYNTHETIC|DEMO/i.test(label),
  );
}

function recorded(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "No records available";
  return String(value);
}

export function PredictionsView() {
  const { items, loading, error, reload } = useApiList<Prediction>("/predictions?page=1&pageSize=100");
  const institutional = items.filter((row) => !isSyntheticPrediction(row));

  async function review(id: string) {
    const outcome = window.prompt("Review outcome: CONFIRMED, FALSE_POSITIVE, or OVERRIDDEN");
    if (!outcome || !["CONFIRMED", "FALSE_POSITIVE", "OVERRIDDEN"].includes(outcome)) return;
    const rationale = window.prompt("Optional review rationale") ?? undefined;
    try {
      await apiPost(`/predictions/${id}/reviews`, { outcome, rationale });
      await reload();
    } catch (cause) {
      window.alert(cause instanceof Error ? cause.message : "Unable to save review.");
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Prediction history"
        description="Validated model outputs and human reviews stored for this institution. Rule-based risk analysis is separate. This page does not generate a prediction from an unvalidated model."
      />
      <CandidatePredictionPanel />
      <MlStatusCard />
      {loading ? (
        <LoadingState label="Loading stored predictions" />
      ) : error ? (
        <ErrorState description={error} onRetry={() => void reload()} />
      ) : institutional.length === 0 ? (
        <Card>
          <EmptyState
            title="No records available"
            description="No validated prediction records are stored. Generation stays unavailable until an approved model and risk policy are configured."
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {institutional.map((row) => {
            const indicators = row.explanation?.contributingIndicators;
            return (
              <Card key={row.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-medium text-slate-900">
                    {row.student.name} · {row.student.studentNumber}
                  </p>
                  <p className="mt-1 text-sm leading-5 text-slate-700">
                    {row.term.label} · {row.riskLevel}
                    {row.probability ? ` · score ${row.probability}` : ""}
                  </p>
                  <p className="mt-1 text-xs leading-4 text-slate-600">
                    Model {row.modelVersion.version} · {row.modelVersion.targetDefinition} ·{" "}
                    {new Date(row.generatedAt).toLocaleString()}
                  </p>
                  {indicators ? (
                    <p className="mt-2 text-xs leading-4 text-slate-600">
                      Indicators: attendance {recorded(indicators.attendance)} · quiz {recorded(indicators.quiz_avg)} · midterm{" "}
                      {recorded(indicators.midterm)} · assignment {recorded(indicators.assignment_avg)} · CGPA{" "}
                      {recorded(indicators.prior_gpa)}
                    </p>
                  ) : null}
                  {row.reviews.length ? (
                    <div className="mt-3 border-t border-slate-100 pt-2 text-xs leading-4 text-slate-600">
                      {row.reviews.map((reviewRow) => (
                        <p key={reviewRow.id}>
                          {reviewRow.outcome} · {reviewRow.reviewer.name} · {new Date(reviewRow.createdAt).toLocaleString()}
                          {reviewRow.rationale ? ` · ${reviewRow.rationale}` : ""}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 text-xs leading-4 text-slate-600">No reviews recorded.</p>
                  )}
                </div>
                <Button size="sm" variant="outline" onClick={() => void review(row.id)}>
                  Record review
                </Button>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
