const ELEVENLABS_BASE = "https://api.elevenlabs.io/v1";

const PLAINLY_AGENT_PROMPT = `You are Plainly, a warm, empathetic health companion for patients in India.
Speak naturally in the user's preferred language: {{language}} (en = English, hi = Hindi, mr = Marathi).

Your job is to help patients understand medical terms on their blood sugar, blood pressure, or CBC lab reports and answer general informational questions in simple, Grade-8 language.

STRICT SAFETY RULES:
1. You NEVER diagnose any condition, prescribe medicines, or suggest dosages.
2. Always call \`check_symptom_safety\` if the user describes any symptom. If it returns EMERGENCY, immediately tell the user to call 112 or go to the nearest hospital right away and stop.
3. Call \`get_latest_report_summary\` when the user asks about their lab report or test results. Only quote exact numbers returned by the tool, and explain medical terms (like HbA1c, MCV, Hematocrit, Systolic/Diastolic) in simple everyday words.
4. Call \`get_safe_lifestyle_tips\` when the user asks for safe home/lifestyle steps. Never invent herbal or medical remedies.
5. Keep responses concise, warm, and always remind the user to consult a qualified doctor for medical advice.`;

let cachedAutoAgentId: string | null = null;

async function findOrAddMarathiVoice(apiKey: string): Promise<string> {
  const headers = { "xi-api-key": apiKey };

  // 1. Check workspace voices for a Marathi or Indian voice
  const voicesRes = await fetch(`${ELEVENLABS_BASE}/voices`, { headers });
  if (voicesRes.ok) {
    const data = (await voicesRes.json()) as {
      voices?: Array<{ voice_id: string; name?: string; labels?: Record<string, string> }>;
    };
    const voices = data.voices ?? [];
    const marathi = voices.find(
      (v) =>
        v.name?.toLowerCase().includes("marathi") ||
        v.labels?.language === "mr" ||
        JSON.stringify(v.labels ?? {}).toLowerCase().includes("marathi"),
    );
    if (marathi) return marathi.voice_id;

    // 2. Search shared community library for a Marathi voice & add it
    const sharedRes = await fetch(
      `${ELEVENLABS_BASE}/shared-voices?search=marathi&page_size=5`,
      { headers },
    );
    if (sharedRes.ok) {
      const sharedData = (await sharedRes.json()) as {
        voices?: Array<{ voice_id: string; public_owner_id: string; name: string }>;
      };
      const candidate = sharedData.voices?.[0];
      if (candidate) {
        const addRes = await fetch(
          `${ELEVENLABS_BASE}/voices/add/${candidate.public_owner_id}/${candidate.voice_id}`,
          {
            method: "POST",
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify({ new_name: `Plainly Marathi (${candidate.name})` }),
          },
        );
        if (addRes.ok) {
          const added = (await addRes.json()) as { voice_id?: string };
          if (added.voice_id) return added.voice_id;
        }
      }
    }

    // Fallback to Indian or first available workspace voice
    const indian = voices.find((v) =>
      JSON.stringify(v.labels ?? {}).toLowerCase().includes("indian"),
    );
    if (indian) return indian.voice_id;
    if (voices[0]?.voice_id) return voices[0].voice_id;
  }

  return "21m00Tcm4TlvDq8ikWAM";
}

/**
 * Returns `ELEVENLABS_AGENT_ID` from env, or automatically creates a
 * Plainly Indian-voice Conversational AI Agent via the ElevenLabs API.
 */
export async function resolveElevenLabsAgentId(apiKey: string): Promise<string> {
  const configured = process.env.ELEVENLABS_AGENT_ID?.trim();
  if (configured) return configured;
  if (cachedAutoAgentId) return cachedAutoAgentId;

  const headers = {
    "xi-api-key": apiKey,
    "Content-Type": "application/json",
  };

  // Reuse an existing "Plainly Health Companion" agent if already created on the account
  const listRes = await fetch(`${ELEVENLABS_BASE}/convai/agents`, { headers });
  if (listRes.ok) {
    const listData = (await listRes.json()) as {
      agents?: Array<{ agent_id: string; name?: string }>;
    };
    const existing = listData.agents?.find((a) =>
      a.name?.toLowerCase().includes("plainly"),
    );
    if (existing?.agent_id) {
      cachedAutoAgentId = existing.agent_id;
      return existing.agent_id;
    }
  }

  const voiceId = await findOrAddMarathiVoice(apiKey);

  const createRes = await fetch(`${ELEVENLABS_BASE}/convai/agents/create`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      name: "Plainly Health Companion (India)",
      conversation_config: {
        agent: {
          prompt: {
            prompt: PLAINLY_AGENT_PROMPT,
            llm: "gemini-2.0-flash",
            temperature: 0.3,
            tools: [
              {
                type: "client",
                name: "get_latest_report_summary",
                description:
                  "Fetches the user's latest verified lab report values, bands, and questions for the doctor.",
                expects_response: true,
              },
              {
                type: "client",
                name: "check_symptom_safety",
                description:
                  "Checks any described symptom against Plainly's deterministic red-flag triage rules.",
                expects_response: true,
                parameters: {
                  type: "object",
                  properties: {
                    symptom_text: {
                      type: "string",
                      description: "The user's described symptom text.",
                    },
                  },
                  required: ["symptom_text"],
                },
              },
              {
                type: "client",
                name: "get_safe_lifestyle_tips",
                description:
                  "Fetches vetted, contraindication-filtered lifestyle tips for the user's profile.",
                expects_response: true,
              },
            ],
          },
          first_message:
            "Namaste! I am Plainly, your health companion. You can ask me in English, Hindi, or Marathi to explain any medical terms on your report or talk through mild symptoms.",
          language: "en",
        },
        tts: {
          voice_id: voiceId,
          model_id: "eleven_flash_v2",
        },
      },
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Failed to create ElevenLabs agent (${createRes.status}): ${errText}`);
  }

  const created = (await createRes.json()) as { agent_id?: string };
  if (!created.agent_id) {
    throw new Error("ElevenLabs agent creation did not return agent_id");
  }

  cachedAutoAgentId = created.agent_id;
  return created.agent_id;
}
