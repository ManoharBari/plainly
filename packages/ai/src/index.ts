import type { Language } from "@plainly/shared";

/**
 * Provider-agnostic LLM wrapper interface.
 * Implementations are selected via `LLM_PROVIDER` env var.
 * No direct LLM SDK calls are permitted outside `@plainly/ai`.
 */
export interface PlainLanguageRewriteRequest {
  /** Structured, PII-stripped medical facts produced by `@plainly/rules`. */
  structuredFacts: Record<string, unknown>;
  language: Language;
  /** Must not contain names, phone numbers, or identifiers. */
  contextNote?: string;
}

export interface PlainLanguageRewriteResponse {
  text: string;
  modelVersion: string;
  provider: string;
}

export interface LlmClient {
  readonly providerName: string;
  readonly modelVersion: string;
  rewritePlainLanguage(request: PlainLanguageRewriteRequest): Promise<PlainLanguageRewriteResponse>;
}

export * from "./extraction";
export * from "./validator";
export * from "./fallbacks";
export * from "./explainer";
export * from "./symptomComposer";
