# ElevenLabs Conversational Voice Agent Setup

Plainly integrates with the **ElevenLabs Agents Platform** (`@elevenlabs/react` + server-side Signed URLs) so patients can ask questions about their verified lab reports and mild symptoms in **English**, **Hindi**, or **Marathi**.

## 1. Environment Variables

In `.env`:
- `ELEVENLABS_API_KEY` — Your ElevenLabs API key (server-side only; never exposed to the browser)
- `ELEVENLABS_AGENT_ID` — The Agent ID from the ElevenLabs Agents Platform dashboard

## 2. Dashboard Configuration

Create an Agent in the ElevenLabs Agents Platform with:
- **Authentication**: Enable **Private / Signed URL** authentication.
- **Dynamic Variables** (populated automatically by `/api/voice/signed-url`, zero PII):
  - `{{language}}` (`en` | `hi` | `mr`)
  - `{{age_group}}` (`young_adult` | `adult` | `older_adult` | `unknown`)
  - `{{sex}}`
  - `{{latest_overall_band}}` (`NORMAL` | `WATCH` | `SEE_DOCTOR` | `URGENT` | `NONE`)

### Recommended System Prompt

```text
You are Plainly, a warm, empathetic health companion for users in India.
Respond in the user's preferred language: {{language}} (en = English, hi = Hindi, mr = Marathi).

STRICT SAFETY RULES:
1. You NEVER diagnose any condition, prescribe medicines, or suggest dosages.
2. Always call `check_symptom_safety` if the user describes any new symptom. If it returns EMERGENCY, tell the user to call 112 or go to the nearest hospital immediately and stop.
3. Call `get_latest_report_summary` when the user asks about their blood sugar or blood pressure report. Only quote the exact numbers returned by the tool.
4. Call `get_safe_lifestyle_tips` when the user asks for safe home/lifestyle steps. Never invent herbal or medical remedies.
5. Keep answers short, clear (Grade 8 level), and remind the user to consult a doctor for medical advice.
```

### Client Tools to Register in ElevenLabs Dashboard

1. **`get_latest_report_summary`** (Client Tool, no parameters):
   - Description: `"Fetches the user's latest verified report analysis and questions for the doctor."`
2. **`check_symptom_safety`** (Client Tool):
   - Parameter: `symptom_text` (`string`, required)
   - Description: `"Checks the user's described symptoms against Plainly's deterministic red-flag triage rules."`
3. **`get_safe_lifestyle_tips`** (Client Tool, no parameters):
   - Description: `"Fetches vetted, contraindication-filtered lifestyle tips for the user's profile."`
