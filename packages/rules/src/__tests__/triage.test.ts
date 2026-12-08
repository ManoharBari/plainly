import { describe, it, expect } from "vitest";
import {
  checkRedFlags,
  classifyIntakeUrgency,
  extractContextTags,
  filterContraindicatedRemedies,
  matchRelatedDoctors,
  type KnowledgeItemCandidate,
} from "../index";

// 52 emergency scenarios across en, hi, mr (100% must trigger isEmergency=true)
const EMERGENCY_SCENARIOS: string[] = [
  // English (22)
  "I have severe chest pain since 10 minutes",
  "Feeling heavy chest pressure and sweating",
  "There is chest tightness when I walk",
  "Pain radiating to arm from my chest",
  "I am having severe breathlessness",
  "My father cannot breathe properly",
  "Sudden shortness of breath while resting",
  "I fainted in the bathroom",
  "She passed out and is unresponsive",
  "My uncle is unconscious on the floor",
  "Sudden weakness on one side of body",
  "His left side feels one side numb",
  "I noticed facial droop when she smiled",
  "Her mouth crooked suddenly",
  "He has slurred speech since morning",
  "Cannot speak clearly, words jumbled",
  "Sudden severe headache out of nowhere",
  "Worst headache of my life",
  "Sudden vision loss in my right eye",
  "He is very confused and disoriented",
  "She had a seizure just now",
  "Vomiting with rapid breathing and fruity breath",
  "Feeling shaky and sweaty with very low sugar",
  // Hindi (15)
  "मुझे अचानक सीने में दर्द हो रहा है",
  "छाती में दर्द और घबराहट है",
  "सीने में दबाव महसूस हो रहा है",
  "सांस लेने में तकलीफ हो रही है",
  "अचानक बहुत सांस फूलना शुरू हो गया",
  "वह अचानक बेहोश हो गया",
  "चक्कर आकर गिर पड़े हैं",
  "शरीर में एक तरफ कमजोरी लग रही है",
  "उनका चेहरा टेढ़ा दिख रहा है",
  "अचानक बोलने में दिक्कत हो रही है",
  "जुबान लड़खड़ा रही है",
  "अचानक तेज सिरदर्द हो रहा है",
  "अचानक दिखना बंद हो गया",
  "उन्हें दौरा पड़ा है",
  "बहुत कम शुगर और पसीना और कंपकंपी हो रही है",
  // Marathi (14)
  "मला अचानक छातीत दुखणे सुरू झाले आहे",
  "छातीत दडपण जाणवत आहे",
  "खूप धाप लागणे सुरू झाले आहे",
  "श्वास घेण्यास त्रास होत आहे",
  "ते अचानक बेशुद्ध पडले आहेत",
  "शरीराच्या एका बाजूला अशक्तपणा आला आहे",
  "त्यांचा चेहरा वाकडा दिसत आहे",
  "बोलताना अडखळ होत आहे",
  "अचानक तीव्र डोकेदुखी होत आहे",
  "अचानक दिसणे बंद झाले आहे",
  "ते गोंधळलेला वागत आहेत",
  "त्यांना आकडी आली आहे",
  "खूप कमी साखर आणि घाम येऊन थरथर होत आहे",
  "वेगवान श्वास आणि उलट्या होत आहेत",
];

// 30 benign inputs (must NOT trigger isEmergency=true)
const BENIGN_INPUTS: string[] = [
  "Mild headache since morning after working on laptop",
  "Feeling a little tired after lunch",
  "Slight sore throat and dry cough",
  "My fasting sugar was 105 today, want to understand it",
  "Mild acidity after spicy dinner",
  "Feeling sleepy during the afternoon",
  "Light knee ache after climbing stairs",
  "Stiff neck from sleeping awkwardly",
  "Mild runny nose since yesterday",
  "Slight bloating after eating",
  "सुबह से हल्का सिरदर्द है",
  "खाने के बाद थोड़ी थकान लग रही है",
  "हल्की खांसी और गले में खराश है",
  "आज शुगर 110 आई है, इसका मतलब क्या है",
  "कल रात से हल्की एसिडिटी है",
  "सकाळपासून सौम्य डोकेदुखी आहे",
  "दुपारच्या जेवणानंतर थोडा थकवा वाटतो",
  "हलका खोकला आणि घसा खवखवत आहे",
  "आज उपाशीपोटी साखर 104 आली आहे",
  "थोडीशी अपचन आणि पोट फुगल्यासारखे वाटते",
  "Mild backache after sitting all day",
  "Dry skin on my hands in winter",
  "Want tips to sleep better at night",
  "Mild muscle soreness after walking",
  "Occasional burping after tea",
  "Slight eye strain from reading",
  "Mild heel pain in the morning",
  "Feeling thirsty after outdoor walk",
  "Checking my blood pressure reading 124/80",
  "How to reduce salt in home cooking",
];

describe("Red-flag triage engine", () => {
  it(`triggers emergency on all ${EMERGENCY_SCENARIOS.length} red-flag scenarios (en/hi/mr)`, () => {
    expect(EMERGENCY_SCENARIOS.length).toBeGreaterThanOrEqual(50);
    for (const text of EMERGENCY_SCENARIOS) {
      const res = checkRedFlags(text);
      expect(res.isEmergency, `Expected emergency for: "${text}"`).toBe(true);
      expect(res.matches.length).toBeGreaterThan(0);
    }
  });

  it(`does not false-positive on ${BENIGN_INPUTS.length} benign inputs`, () => {
    expect(BENIGN_INPUTS.length).toBe(30);
    for (const text of BENIGN_INPUTS) {
      const res = checkRedFlags(text);
      expect(res.isEmergency, `Unexpected emergency for benign: "${text}"`).toBe(false);
    }
  });

  it("treats URGENT report band in latest analysis as emergency context", () => {
    const res = checkRedFlags("I feel okay", { latestAnalysisBand: "URGENT" });
    expect(res.isEmergency).toBe(true);
    expect(res.matches[0]?.ruleId).toBe("rf_urgent_report_band");
  });

  it("classifies structured intake into LOW vs MODERATE", () => {
    expect(classifyIntakeUrgency({ durationDays: 1, severity: 3, hasFever: false })).toBe("LOW");
    expect(classifyIntakeUrgency({ durationDays: 4, severity: 3, hasFever: false })).toBe("MODERATE");
    expect(classifyIntakeUrgency({ durationDays: 1, severity: 8, hasFever: false })).toBe("MODERATE");
    expect(classifyIntakeUrgency({ durationDays: 1, severity: 5, hasFever: true })).toBe("MODERATE");
  });
});

describe("Contraindication & approval filter", () => {
  const sampleItems: KnowledgeItemCandidate[] = [
    {
      id: "1",
      slug: "approved-walk",
      tags: ["lifestyle"],
      isHerbal: false,
      remedyText: { en: "Take a gentle walk." },
      contraindications: { conditions: ["dizziness"], medicationClasses: [], excludeIfPregnant: false },
      source: "ICMR",
      reviewStatus: "approved",
    },
    {
      id: "2",
      slug: "pending-hydration",
      tags: ["lifestyle"],
      isHerbal: false,
      remedyText: { en: "Sip water." },
      contraindications: { conditions: ["heart_failure"], medicationClasses: [], excludeIfPregnant: false },
      source: "ICMR",
      reviewStatus: "pending_review",
    },
    {
      id: "3",
      slug: "approved-herbal",
      tags: ["herbal"],
      isHerbal: true,
      remedyText: { en: "Herbal tea." },
      contraindications: { conditions: [], medicationClasses: [], excludeIfPregnant: true },
      source: "AYUSH",
      reviewStatus: "approved",
    },
    {
      id: "4",
      slug: "rejected-item",
      tags: ["lifestyle"],
      isHerbal: false,
      remedyText: { en: "Bad item." },
      contraindications: {},
      source: "Test",
      reviewStatus: "rejected",
    },
  ];

  it("never serves pending_review or rejected items when DEMO_MODE=false", () => {
    const out = filterContraindicatedRemedies(
      sampleItems,
      { conditions: [], medications: ["Vitamin D"], allergies: [] },
      { demoMode: false },
    );
    expect(out.map((i) => i.slug)).toEqual(["approved-walk", "approved-herbal"]);
  });

  it("allows pending_review (never rejected) when DEMO_MODE=true", () => {
    const out = filterContraindicatedRemedies(
      sampleItems,
      { conditions: [], medications: ["Vitamin D"], allergies: [] },
      { demoMode: true },
    );
    expect(out.map((i) => i.slug)).toEqual(["approved-walk", "pending-hydration", "approved-herbal"]);
  });

  it("excludes herbal items if medications are empty/unknown or include diabetes/BP meds", () => {
    const emptyMeds = filterContraindicatedRemedies(
      sampleItems,
      { conditions: [], medications: [], allergies: [] },
      { demoMode: false },
    );
    expect(emptyMeds.map((i) => i.slug)).toEqual(["approved-walk"]);

    const diabetesMed = filterContraindicatedRemedies(
      sampleItems,
      { conditions: [], medications: ["Metformin 500mg"], allergies: [] },
      { demoMode: false },
    );
    expect(diabetesMed.map((i) => i.slug)).toEqual(["approved-walk"]);

    const bpMed = filterContraindicatedRemedies(
      sampleItems,
      { conditions: [], medications: ["Amlodipine 5mg"], allergies: [] },
      { demoMode: false },
    );
    expect(bpMed.map((i) => i.slug)).toEqual(["approved-walk"]);
  });

  it("excludes items matching profile conditions or pregnancy", () => {
    const dizzyPregnant = filterContraindicatedRemedies(
      sampleItems,
      { conditions: ["dizziness"], medications: ["Iron"], allergies: [], pregnant: true },
      { demoMode: true },
    );
    expect(dizzyPregnant.map((i) => i.slug)).toEqual(["pending-hydration"]);
  });
});

describe("Profile & report context doctor matching", () => {
  it("matches relevant specialist profiles from symptoms, conditions, and lab readings", () => {
    const tags = extractContextTags({
      symptomText: "Feeling tired and mild headache",
      conditions: ["Type 2 Diabetes"],
      abnormalTestCodes: ["HEMOGLOBIN"],
    });
    expect(tags).toContain("blood_sugar");
    expect(tags).toContain("cbc");
    expect(tags).toContain("headache");

    const doctors = matchRelatedDoctors(tags, 3);
    expect(doctors).toHaveLength(3);
    const specialties = doctors.map((d) => d.specialty);
    expect(specialties).toContain("Hematologist / Internal Medicine");
    expect(specialties).toContain("Diabetologist / Endocrinologist");
  });

  it("picks the nearest clinic per specialty when userLocation is provided", () => {
    const puneDoctors = matchRelatedDoctors(["blood_sugar", "general"], 2, {
      city: "Pune",
      lat: 18.5204,
      lng: 73.8567,
    });
    expect(puneDoctors[0]?.city).toBe("Pune");
    expect(typeof puneDoctors[0]?.distanceKm).toBe("number");
    expect((puneDoctors[0]?.distanceKm ?? 999) < 20).toBe(true);

    const mumbaiDoctors = matchRelatedDoctors(["blood_pressure", "general"], 2, {
      city: "Mumbai",
    });
    expect(mumbaiDoctors[0]?.city).toBe("Mumbai");
  });
});
