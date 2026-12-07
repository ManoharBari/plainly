import { z } from "zod";

// --- Localization & Identity Enums ---

export const LanguageSchema = z.enum(["en", "hi", "mr"]);
export type Language = z.infer<typeof LanguageSchema>;

export const SexSchema = z.enum(["male", "female", "other", "prefer_not_to_say"]);
export type Sex = z.infer<typeof SexSchema>;

export const ConsentPurposeSchema = z.enum([
  "process_reports",
  "symptom_assistant",
  "share_with_llm_provider",
]);
export type ConsentPurpose = z.infer<typeof ConsentPurposeSchema>;

// --- Medical Report & Classification Schemas ---

export const TestCodeSchema = z.enum([
  "FASTING_GLUCOSE",
  "POSTPRANDIAL_GLUCOSE",
  "RANDOM_GLUCOSE",
  "HBA1C",
  "BP_SYSTOLIC",
  "BP_DIASTOLIC",
  "HEMOGLOBIN",
  "WBC_COUNT",
  "PLATELET_COUNT",
  "RBC_COUNT",
  "HEMATOCRIT",
  "MCV",
]);
export type TestCode = z.infer<typeof TestCodeSchema>;

export const ReportValueSchema = z.object({
  testCode: TestCodeSchema,
  value: z.number().finite(),
  unit: z.string().min(1),
  measuredAt: z.string().datetime().optional(),
});
export type ReportValue = z.infer<typeof ReportValueSchema>;

export const ClassificationBandSchema = z.enum(["normal", "watch", "see_doctor"]);
export type ClassificationBand = z.infer<typeof ClassificationBandSchema>;

export const ClassificationSchema = z.object({
  band: ClassificationBandSchema,
  label: z.string().min(1),
  ruleId: z.string().min(1),
  ruleSetVersion: z.string().min(1),
});
export type Classification = z.infer<typeof ClassificationSchema>;

export const RemedySuggestionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  category: z.enum(["home", "ayurvedic", "lifestyle"]),
  caution: z.string().optional(),
  source: z.string().min(1),
  reviewStatus: z.enum(["pending_review", "reviewed"]),
});
export type RemedySuggestion = z.infer<typeof RemedySuggestionSchema>;

export const TriageUrgencySchema = z.enum(["emergency", "urgent", "routine", "self_care"]);
export type TriageUrgency = z.infer<typeof TriageUrgencySchema>;

export const TriageResultSchema = z.object({
  isRedFlag: z.boolean(),
  urgency: TriageUrgencySchema,
  matchedRules: z.array(z.string()),
  guidance: z.string().min(1),
  emergencyNumbers: z.array(z.string()).default(["108", "112"]),
  ruleSetVersion: z.string().min(1),
});
export type TriageResult = z.infer<typeof TriageResultSchema>;

export const AnalysisResultSchema = z.object({
  reportId: z.string().min(1),
  values: z.array(
    z.object({
      input: ReportValueSchema,
      classification: ClassificationSchema,
    }),
  ),
  overallBand: ClassificationBandSchema,
  plainLanguageSummary: z.string().min(1),
  seeDoctorGuidance: z.string().min(1),
  ruleSetVersion: z.string().min(1),
  modelVersion: z.string().min(1),
  createdAt: z.string().datetime(),
});
export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;

// --- Auth, Consent & Profile Schemas ---

export const EmailPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});
export type EmailPasswordInput = z.infer<typeof EmailPasswordSchema>;

export const OAuthSessionSchema = z.object({
  accessToken: z.string().min(10),
});
export type OAuthSessionInput = z.infer<typeof OAuthSessionSchema>;

export const ConsentUpdateSchema = z.object({
  purpose: ConsentPurposeSchema,
  granted: z.boolean(),
});
export type ConsentUpdateInput = z.infer<typeof ConsentUpdateSchema>;

export const HealthProfileInputSchema = z.object({
  dob: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
    .nullable()
    .optional(),
  sex: SexSchema.nullable().optional(),
  language: LanguageSchema.optional(),
  conditions: z.array(z.string().trim().min(1).max(120)).max(30).default([]),
  medications: z.array(z.string().trim().min(1).max(120)).max(50).default([]),
  allergies: z.array(z.string().trim().min(1).max(120)).max(30).default([]),
});
export type HealthProfileInput = z.infer<typeof HealthProfileInputSchema>;

// --- Module 2: Report Ingestion, Extraction & Confirmation Schemas ---

export const ReportStatusSchema = z.enum([
  "UPLOADED",
  "EXTRACTING",
  "NEEDS_CONFIRMATION",
  "CONFIRMED",
  "ANALYSED",
  "FAILED",
]);
export type ReportStatus = z.infer<typeof ReportStatusSchema>;

// --- Module 4: Plain-Language Explanation Schemas ---

export const ExplanationTrendSchema = z.object({
  direction: z.enum(["UP", "DOWN", "STABLE", "INSUFFICIENT_DATA"]),
  delta: z.number().finite(),
  windowDays: z.number().nonnegative(),
});

export const ExplanationTestItemSchema = z.object({
  testCode: z.string().min(1),
  value: z.number().finite(),
  unit: z.string().min(1),
  band: z.enum(["NORMAL", "WATCH", "SEE_DOCTOR", "URGENT", "UNSUPPORTED"]),
  label: z.string().min(1),
  ruleId: z.string().min(1),
  trend: ExplanationTrendSchema,
});

export const ExplanationInputSchema = z.object({
  tests: z.array(ExplanationTestItemSchema).min(1),
  overallBand: z.enum(["NORMAL", "WATCH", "SEE_DOCTOR", "URGENT", "UNSUPPORTED"]),
  language: LanguageSchema,
  ageGroup: z.enum(["adult", "older_adult", "young_adult", "unknown"]),
  sex: SexSchema.nullable().optional(),
});
export type ExplanationInput = z.infer<typeof ExplanationInputSchema>;

export const ExplanationPerTestOutputSchema = z.object({
  testCode: z.string().min(1),
  plainMeaning: z.string().min(1),
  whatToDo: z.string().min(1),
});

export const ExplanationOutputSchema = z.object({
  summary: z.string().min(1),
  perTest: z.array(ExplanationPerTestOutputSchema).min(1),
  questionsForDoctor: z.array(z.string().min(1)).min(2).max(5),
  disclaimer: z.string().min(1),
});
export type ExplanationOutput = z.infer<typeof ExplanationOutputSchema>;

export const ExtractedValueItemSchema = z.object({
  rawName: z.string().trim().min(1),
  value: z.union([z.number().finite(), z.string().trim().min(1)]),
  unit: z
    .string()
    .trim()
    .nullish()
    .transform((v) => v ?? ""),
  referenceRange: z
    .string()
    .trim()
    .nullish()
    .transform((v) => v ?? undefined),
});
export type ExtractedValueItem = z.infer<typeof ExtractedValueItemSchema>;

export const ExtractedReportSchema = z.object({
  labName: z
    .string()
    .trim()
    .nullish()
    .transform((v) => v ?? undefined),
  reportDate: z
    .string()
    .trim()
    .nullish()
    .transform((v) => v ?? undefined),
  values: z.array(ExtractedValueItemSchema),
});
export type ExtractedReport = z.infer<typeof ExtractedReportSchema>;

export const ConfirmReportValueSchema = z.object({
  testCode: TestCodeSchema,
  rawName: z.string().trim().min(1).max(120).optional(),
  value: z.number().finite().positive(),
  unit: z.string().trim().min(1).max(32),
  referenceRange: z.string().trim().max(120).optional(),
});
export type ConfirmReportValueInput = z.infer<typeof ConfirmReportValueSchema>;

export const ConfirmReportInputSchema = z.object({
  values: z.array(ConfirmReportValueSchema).min(1).max(50),
});
export type ConfirmReportInput = z.infer<typeof ConfirmReportInputSchema>;

export const ManualReportInputSchema = z.object({
  reportDate: z.string().trim().max(40).optional(),
  values: z.array(ConfirmReportValueSchema).min(1).max(20),
});
export type ManualReportInput = z.infer<typeof ManualReportInputSchema>;

export * from "./crypto";
export * from "./fileSecurity";
