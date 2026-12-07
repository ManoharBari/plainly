import { z } from "zod";
import defaultRulesJson from "../config/rules.v1.json" with { type: "json" };

export const RuleBandSchema = z.enum([
  "NORMAL",
  "WATCH",
  "SEE_DOCTOR",
  "URGENT",
  "UNSUPPORTED",
]);
export type RuleBand = z.infer<typeof RuleBandSchema>;

export const RuleConditionSchema = z
  .object({
    min: z.number().finite().optional(),
    minInclusive: z.boolean().default(true),
    max: z.number().finite().optional(),
    maxInclusive: z.boolean().default(false),
  })
  .refine((c) => c.min !== undefined || c.max !== undefined, {
    message: "Rule condition must define at least one of min or max",
  });
export type RuleCondition = z.infer<typeof RuleConditionSchema>;

export const RuleDefinitionSchema = z.object({
  id: z.string().min(1),
  testCode: z.string().min(1),
  unit: z.string().min(1),
  condition: RuleConditionSchema,
  band: RuleBandSchema.exclude(["UNSUPPORTED"]),
  label: z.string().min(1),
  source: z.string().min(1),
  notes: z.string().optional(),
});
export type RuleDefinition = z.infer<typeof RuleDefinitionSchema>;

export const RuleSetConfigSchema = z.object({
  version: z.string().min(1),
  reviewStatus: z.enum(["pending_review", "reviewed"]),
  disclaimer: z.string().min(1),
  sources: z.array(z.string().min(1)).min(1),
  rules: z.array(RuleDefinitionSchema).min(1),
});
export type RuleSetConfig = z.infer<typeof RuleSetConfigSchema>;

/**
 * Validates any raw JSON rule set against `RuleSetConfigSchema`.
 * Fails fast if the config is malformed.
 */
export function parseRuleSet(raw: unknown): RuleSetConfig {
  return RuleSetConfigSchema.parse(raw);
}

/**
 * Loads and validates the bundled `rules.v1.json` config (zero I/O).
 */
export function loadDefaultRuleSet(): RuleSetConfig {
  return parseRuleSet(defaultRulesJson);
}
