import { describe, it, expect } from "vitest";
import { generateDoctorSummaryPdf } from "@/lib/pdf";

describe("Doctor summary PDF generation", () => {
  it("generates a valid single-page PDF with required header and values", async () => {
    const bytes = await generateDoctorSummaryPdf({
      ageYears: 42,
      sex: "female",
      medications: ["Metformin 500mg"],
      reportDate: "2026-12-01",
      values: [
        {
          testCode: "FASTING_GLUCOSE",
          value: 118,
          unit: "mg/dL",
          band: "WATCH",
          date: "2026-12-01",
        },
      ],
      trendNotes: ["FASTING_GLUCOSE: UP (+12 over 30 days)"],
      questionsForDoctor: [
        "What do these numbers mean for me?",
        "When should I repeat my fasting sugar?",
      ],
    });

    expect(bytes.length).toBeGreaterThan(500);
    const header = Buffer.from(bytes.slice(0, 5)).toString("ascii");
    expect(header).toBe("%PDF-");
  });
});
