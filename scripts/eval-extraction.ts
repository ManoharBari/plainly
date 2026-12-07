import { readdir, readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ExtractionService } from "../packages/ai/src/index.ts";
import { normalizeExtractedValues } from "../packages/normalizer/src/index.ts";
import type { TestCode } from "../packages/shared/src/index.ts";

interface EvalLabel {
  imageFile: string;
  expected: {
    labName?: string;
    reportDate?: string;
    values: Array<{ testCode: TestCode; value: number; unit: string }>;
  };
}

async function main(): Promise<void> {
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const evalDir = resolve(scriptDir, "../eval/reports");
  const files = await readdir(evalDir);
  const labelFiles = files.filter((f) => f.endsWith(".json") && f !== "schema.json").sort();

  const service = new ExtractionService();
  let totalExpectedFields = 0;
  let matchedFields = 0;

  for (const labelFile of labelFiles) {
    const label = JSON.parse(await readFile(join(evalDir, labelFile), "utf8")) as EvalLabel;
    const imagePath = join(evalDir, label.imageFile);
    const imageBytes = await readFile(imagePath);

    const mimeType = label.imageFile.endsWith(".png")
      ? "image/png"
      : label.imageFile.endsWith(".pdf")
        ? "application/pdf"
        : "image/jpeg";

    const extracted = await service.extract([{ data: imageBytes, mimeType }]);
    const normalized = normalizeExtractedValues(extracted.report.values);

    const byCode = new Map(normalized.map((v) => [v.testCode, v]));

    let caseMatches = 0;
    for (const exp of label.expected.values) {
      totalExpectedFields += 1;
      const got = byCode.get(exp.testCode);
      if (got && Math.abs(got.value - exp.value) < 0.2 && got.unit === exp.unit) {
        matchedFields += 1;
        caseMatches += 1;
      }
    }

    console.info(
      `[eval] ${labelFile}: ${caseMatches}/${label.expected.values.length} fields matched`,
    );
  }

  const accuracy =
    totalExpectedFields === 0 ? 0 : ((matchedFields / totalExpectedFields) * 100).toFixed(1);
  console.info(
    `\nField-level accuracy: ${matchedFields}/${totalExpectedFields} (${accuracy}%)`,
  );
}

main().catch((err: unknown) => {
  console.error("Evaluation failed:", err);
  process.exit(1);
});
