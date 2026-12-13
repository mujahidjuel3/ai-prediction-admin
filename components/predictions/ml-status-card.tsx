"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { apiGet, apiPost } from "@/lib/api";
import { friendlyPredictionTarget } from "@/lib/candidate-prediction";
import { useEffect, useState } from "react";

const MESSAGE = "AI/ML model is not available yet. Validated historical academic data is required before predictions can be generated.";

interface TargetReadiness { predictionTarget: string; modelStatus: string; missing?: string[] }
interface Readiness {
  modelStatus: string;
  sources: { rosterRows: number; markRows: number; laterFailureLabels: number; laterGpaLabels: number; dropoutLabels: number; syntheticRowsExcluded: number; citedExtractPresent: boolean };
  targets: TargetReadiness[];
  governance: { modelVersion: string | null; predictionsEnabled: boolean; modelActivated: boolean; trainingCompleted: boolean; validationCompleted: boolean; lastTrainingAt: string | null; metrics: unknown; reason: string };
  disclaimer: string;
}

export function MlStatusCard() {
  const [report, setReport] = useState<Readiness | null>(null);
  const [error, setError] = useState("");
  const [trainingMessage, setTrainingMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void apiGet<Readiness>("/academic-predictions/readiness")
        .then((response) => setReport(response.data))
        .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Unable to load model readiness."));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function checkTraining() {
    setBusy(true);
    setTrainingMessage("");
    try {
      await apiPost("/academic-predictions/train", {});
      setTrainingMessage("Training returned without an error. No model was activated.");
    } catch (cause) {
      setTrainingMessage(cause instanceof Error ? cause.message : "Training was not started.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-3 p-4">
      <h2 className="text-lg font-semibold leading-6 text-slate-900">Model readiness</h2>
      <p className="text-sm leading-5 text-slate-700">{report?.disclaimer ?? MESSAGE}</p>
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      {report ? (
        <div className="space-y-2 text-sm leading-5 text-slate-700">
          <p>Model status: {report.modelStatus}</p>
          <p>Model version: {report.governance.modelVersion ?? "No validated model"}</p>
          <p>Training completed: {report.governance.trainingCompleted ? "yes" : "no"} · Validation completed: {report.governance.validationCompleted ? "yes" : "no"}</p>
          <p>Last training: {report.governance.lastTrainingAt ?? "No records available"}</p>
          <p>Activation: {report.governance.modelActivated ? "active" : "not approved"} · Predictions enabled: {report.governance.predictionsEnabled ? "yes" : "no"}</p>
          <p>Evaluation metrics: {report.governance.metrics == null ? "No validated evaluation is available" : "Review required before display"}</p>
          <p>Dataset: roster rows {report.sources.rosterRows} · stored mark rows {report.sources.markRows} · later failure labels {report.sources.laterFailureLabels} · later GPA labels {report.sources.laterGpaLabels} · dropout labels {report.sources.dropoutLabels}</p>
          <p>Synthetic rows excluded: {report.sources.syntheticRowsExcluded}. Cited historical extract present: {report.sources.citedExtractPresent ? "yes" : "no"}.</p>
          <ul className="list-disc space-y-1 pl-5">
            {report.targets.map((target) => <li key={target.predictionTarget}>{target.predictionTarget}: {target.modelStatus}{target.missing?.length ? ` · missing ${target.missing.join(", ")}` : ""}</li>)}
          </ul>
          <p className="text-[13px] leading-5 text-slate-600">{report.governance.reason}</p>
        </div>
      ) : error ? null : <p className="text-sm text-slate-600">Loading model readiness…</p>}
      <Button type="button" variant="outline" disabled={busy} onClick={() => void checkTraining()}>{busy ? "Checking…" : "Check training readiness"}</Button>
      {trainingMessage ? <p role="status">{trainingMessage}</p> : null}
    </Card>
  );
}

export function MlStudentSection({ studentId }: { studentId: string }) {
  const [rows, setRows] = useState<Array<{ predictionTarget: string; modelStatus: string; probability: number | null; confidence: number | null; predictedOutcome: string | null; modelVersion: string | null; generatedAt: string | null; topFactors: string[]; explanation: string[]; dataQuality: { missingFeatures: string[] } }> | null>(null);
  const [disclaimer, setDisclaimer] = useState(MESSAGE);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void apiGet<{ disclaimer: string; predictions: NonNullable<typeof rows> }>(`/academic-predictions/students/${encodeURIComponent(studentId)}`)
        .then((response) => {
          setDisclaimer(response.data.disclaimer || MESSAGE);
          setRows(response.data.predictions);
        })
        .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "The prediction status could not be loaded."));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [studentId]);

  return (
    <div className="space-y-2 text-sm leading-5 text-slate-700">
      <p>{disclaimer}</p>
      {error ? <p role="alert" className="text-danger">{error}</p> : null}
      {rows?.map((row) => {
        const approved = row.modelStatus === "validated" && typeof row.probability === "number";
        const probability = typeof row.probability === "number" ? `${(row.probability * 100).toFixed(2)}%` : "Not available";
        return (
          <div key={row.predictionTarget} className="rounded-md border border-slate-200 px-3 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium text-slate-900">{friendlyPredictionTarget(row.predictionTarget)}</p>
              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${approved ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-slate-100 text-slate-700 ring-slate-200"}`}>
                {approved ? "Validated" : "Pending validation"}
              </span>
            </div>
            {approved ? (
              <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div><dt className="text-xs text-slate-500">Probability</dt><dd className="font-semibold text-slate-900">{probability}</dd></div>
                <div><dt className="text-xs text-slate-500">Outcome</dt><dd className="font-semibold text-slate-900">{row.predictedOutcome ?? "Not available"}</dd></div>
                <div><dt className="text-xs text-slate-500">Model version</dt><dd className="break-all font-semibold text-slate-900">{row.modelVersion ?? "Not assigned"}</dd></div>
              </dl>
            ) : (
              <p className="mt-2 text-slate-600">A score will appear here after this question is approved.</p>
            )}
          </div>
        );
      })}
    </div>
  );
}
