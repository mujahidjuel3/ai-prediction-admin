"use client";

import { CandidatePredictionPanel } from "@/components/predictions/candidate-prediction-panel";
import { PageHeader } from "@/components/ui/page-header";

export function PredictionsView() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="AI/ML Prediction"
        description="Review an experimental result for one student. The score stays pending validation and is not shown to students."
      />
      <CandidatePredictionPanel />
    </div>
  );
}
