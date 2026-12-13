import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  candidateStatusLabel,
  formatFeaturePercent,
  formatPredictedOutcome,
  formatProbabilityPercent,
} from "./candidate-prediction.ts";

describe("candidate prediction display", () => {
  it("formats a probability as a percentage without inventing a value", () => {
    assert.equal(formatProbabilityPercent(0.25), "25.00%");
    assert.equal(formatProbabilityPercent(0.000010203004283871284), "0.0010%");
    assert.equal(formatProbabilityPercent(null), "No records available");
  });

  it("formats attendance and assessment percentages from the API", () => {
    assert.equal(formatFeaturePercent(100), "100.00%");
    assert.equal(formatFeaturePercent(67.05), "67.05%");
    assert.equal(formatFeaturePercent(undefined), "No records available");
  });

  it("labels the retrospective class without calling the model validated", () => {
    assert.equal(formatPredictedOutcome("0"), "Not flagged for course failure");
    assert.equal(formatPredictedOutcome("1"), "Flagged for course failure");
    assert.equal(candidateStatusLabel("candidate_unvalidated", false), "Experimental model");
    assert.equal(candidateStatusLabel("candidate_unavailable", false), "Pending validation");
    assert.notEqual(candidateStatusLabel("candidate_unvalidated", false), "Validated");
  });
});
