import { describe, it, expect, vi } from "vitest";
import {
  SymptomComposerService,
  type SymptomComposerAdapter,
} from "../symptomComposer";

describe("SymptomComposerService", () => {
  it("composes approved lifestyle items via mocked LLM", async () => {
    const composeMock = vi.fn().mockResolvedValue(
      JSON.stringify({
        summary: "Your symptoms look mild. Try these gentle steps and see a doctor if needed.",
        remedies: [{ slug: "gentle-walk", text: "Take a gentle walk after meals." }],
        seeDoctorIf: ["Not better in 3 days.", "Gets worse."],
        disclaimer: "Informational only. Not a substitute for a doctor.",
      }),
    );

    const adapter: SymptomComposerAdapter = {
      providerName: "mock",
      modelVersion: "mock-1.0",
      composeJson: composeMock,
    };

    const service = new SymptomComposerService(adapter);
    const res = await service.compose({
      language: "en",
      urgency: "LOW",
      approvedItems: [{ slug: "gentle-walk", text: "Take a gentle walk." }],
    });

    expect(res.usedFallback).toBe(false);
    expect(res.output.remedies).toHaveLength(1);
    expect(composeMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to deterministic template if LLM outputs a forbidden drug name twice", async () => {
    const composeMock = vi.fn().mockResolvedValue(
      JSON.stringify({
        summary: "Take Paracetamol 500 mg and see a doctor.",
        remedies: [{ slug: "gentle-walk", text: "Walk." }],
        seeDoctorIf: ["Not better in 3 days.", "Gets worse."],
        disclaimer: "Informational only.",
      }),
    );

    const adapter: SymptomComposerAdapter = {
      providerName: "mock",
      modelVersion: "mock-1.0",
      composeJson: composeMock,
    };

    const service = new SymptomComposerService(adapter);
    const res = await service.compose({
      language: "en",
      urgency: "LOW",
      approvedItems: [{ slug: "gentle-walk", text: "Take a gentle walk." }],
    });

    expect(composeMock).toHaveBeenCalledTimes(2);
    expect(res.usedFallback).toBe(true);
    expect(res.output.remedies[0]?.text).toBe("Take a gentle walk.");
  });

  it("skips LLM and returns no remedies for MODERATE urgency", async () => {
    const composeMock = vi.fn();
    const adapter: SymptomComposerAdapter = {
      providerName: "mock",
      modelVersion: "mock-1.0",
      composeJson: composeMock,
    };

    const service = new SymptomComposerService(adapter);
    const res = await service.compose({
      language: "en",
      urgency: "MODERATE",
      approvedItems: [{ slug: "gentle-walk", text: "Take a gentle walk." }],
    });

    expect(composeMock).not.toHaveBeenCalled();
    expect(res.output.remedies).toEqual([]);
    expect(res.output.seeDoctorIf.length).toBeGreaterThanOrEqual(2);
  });
});
