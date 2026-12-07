import { describe, it, expect, vi } from "vitest";
import { ExtractionService, ExtractionValidationError, type VisionModelAdapter } from "../index";

describe("ExtractionService", () => {
  it("retries once on invalid JSON/schema and strips PII keys", async () => {
    const extractMock = vi
      .fn()
      .mockResolvedValueOnce("not valid json {{{")
      .mockResolvedValueOnce(
        JSON.stringify({
          patientName: "Rahul Sharma",
          phone: "+919876543210",
          labName: "Metro Diagnostics",
          values: [{ rawName: "FBS", value: 104, unit: "mg/dL" }],
        }),
      );

    const adapter: VisionModelAdapter = {
      providerName: "test-mock",
      modelVersion: "test-1.0",
      extractReportJson: extractMock,
    };

    const service = new ExtractionService(adapter);
    const result = await service.extract([
      { data: Buffer.from("fake-image"), mimeType: "image/png" },
    ]);

    expect(extractMock).toHaveBeenCalledTimes(2);
    expect(result.report.labName).toBe("Metro Diagnostics");
    expect(result.report.values).toHaveLength(1);
    expect((result.report as Record<string, unknown>).patientName).toBeUndefined();
    expect((result.report as Record<string, unknown>).phone).toBeUndefined();
  });

  it("throws ExtractionValidationError when both attempts fail schema validation", async () => {
    const adapter: VisionModelAdapter = {
      providerName: "test-mock",
      modelVersion: "test-1.0",
      extractReportJson: async () => JSON.stringify({ wrong: "shape" }),
    };

    const service = new ExtractionService(adapter);
    await expect(
      service.extract([{ data: Buffer.from("fake-image"), mimeType: "image/jpeg" }]),
    ).rejects.toThrow(ExtractionValidationError);
  });
});
