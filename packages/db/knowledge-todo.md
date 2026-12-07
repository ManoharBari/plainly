# TODO: Clinician & Ayurvedic Reviewer Knowledge Base Guide

All `KnowledgeItem` rows seeded in `packages/db/prisma/seed.ts` are **low-risk lifestyle placeholders** marked `reviewStatus: "pending_review"`.

## Rules for Adding Clinical or Ayurvedic Content
1. **No unreviewed items in production**: Items with `reviewStatus: "pending_review"` are NEVER served when `DEMO_MODE` is not `"true"`.
2. **No dosages or metal/mineral preparations**: Do not add bhasmas, rasayanas, or drug/herb dosages.
3. **Herbal Safety Default**: Any item with `isHerbal: true` (or `"herbal"` tag) is **automatically excluded** by `@plainly/rules` if:
   - The user's `medications` list is empty or unknown, OR
   - The user takes diabetes or blood pressure medications or has diabetes/hypertension.
4. **Required Fields per Item**:
   - `slug`, `tags[]`, `isHerbal` (`boolean`)
   - `remedyText` (`{ en, hi, mr }`)
   - `contraindications` (`{ conditions: string[], medicationClasses: string[], excludeIfPregnant: boolean }`)
   - `source` (guideline or classical text citation)
   - `reviewer` & `reviewStatus: "approved"` (set via `/admin/review` console after sign-off)
