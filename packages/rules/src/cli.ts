import { classify, loadDefaultRuleSet, overallUrgency } from "./index";

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

const DEFAULT_UNITS: Record<string, string> = {
  FASTING_GLUCOSE: "mg/dL",
  POSTPRANDIAL_GLUCOSE: "mg/dL",
  RANDOM_GLUCOSE: "mg/dL",
  HBA1C: "%",
  BP_SYSTOLIC: "mmHg",
  BP_DIASTOLIC: "mmHg",
};

const testCode = getArg("--test");
const rawValue = getArg("--value");
const unitArg = getArg("--unit");

if (!testCode || rawValue === undefined || Number.isNaN(Number(rawValue))) {
  console.error("Usage: pnpm rules:classify --test FASTING_GLUCOSE --value 126 [--unit mg/dL]");
  process.exit(1);
}

const unit = unitArg ?? DEFAULT_UNITS[testCode] ?? "mg/dL";
const ruleSet = loadDefaultRuleSet();
const classifications = classify([{ testCode, value: Number(rawValue), unit }], {}, ruleSet);
const urgency = overallUrgency(classifications);

console.log(
  JSON.stringify(
    {
      ruleSetVersion: ruleSet.version,
      reviewStatus: ruleSet.reviewStatus,
      overallUrgency: urgency,
      classifications,
    },
    null,
    2,
  ),
);
