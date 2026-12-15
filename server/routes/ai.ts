import { Router, type Request, type Response } from "express";
import { scoreCryAgainstPublicDatabases, PUBLIC_INFANT_SOUND_DATABASES } from "../../src/constants/infantSoundDatabases";
import { createRateLimiter, requireAuth } from "../auth";
import { extractAndParseJson, generateContentWithFallback, getGenAI } from "../ai";
import {
  buildFallbackLocationRealities,
  buildFallbackMealPlan,
  buildHeuristicAssistantReply,
  getCuratedDirectoryData,
  type GroundedPlaceChunk,
} from "../directories";
import { sanitizeExternalUrl } from "../store";

const aiRateLimiter = createRateLimiter({ maxRequests: 25, windowMs: 60_000, scope: "ai" });
const router = Router();

router.post("/api/ai/cry-analyzer", requireAuth, aiRateLimiter, async (req: Request, res: Response) => {
  try {
    const {
      babyName = "Baby",
      babyAge = "6 months",
      elapsedContext = {},
      acousticInput = "",
      acousticMetrics = null,
      demoType = "",
      lastFeedElapsedStr,
      lastFeedMinutes,
      estimatedAwakeMinutes,
      lastDiaperElapsedStr,
      lastDiaperMinutes,
    } = req.body || {};

    const feedStr = elapsedContext.lastFeedElapsedStr || lastFeedElapsedStr || "No feeding logged today";
    const feedMins = elapsedContext.lastFeedMinutes ?? lastFeedMinutes;
    const awakeStr =
      elapsedContext.awakeElapsedStr || (estimatedAwakeMinutes ? `${estimatedAwakeMinutes} mins` : "No nap logged today");
    const awakeMins = elapsedContext.awakeMinutes ?? estimatedAwakeMinutes;
    const diaperStr = elapsedContext.lastDiaperElapsedStr || lastDiaperElapsedStr || "No diaper logged today";
    const diaperMins = elapsedContext.lastDiaperMinutes ?? lastDiaperMinutes;

    const measuredPitch = Number(acousticMetrics?.dominantPitchHz) || 455;
    const measuredDb = Number(acousticMetrics?.peakDb) || 74;
    const measuredCentroid = Number(acousticMetrics?.spectralCentroidHz) || Math.round(measuredPitch * 2.75);
    const measuredRolloff = Number(acousticMetrics?.spectralRolloffHz) || Math.round(measuredCentroid * 1.85);
    const measuredBandRatio =
      typeof acousticMetrics?.highMidBandRatio === "number" ? acousticMetrics.highMidBandRatio : undefined;
    const measuredZcr = typeof acousticMetrics?.zcr === "number" ? acousticMetrics.zcr : undefined;
    const measuredHyperPct =
      typeof acousticMetrics?.hyperPhonationPct === "number" ? acousticMetrics.hyperPhonationPct : undefined;
    const measuredPattern = String(acousticMetrics?.rhythmPattern || "Rhythmic pulse with breath pauses").slice(0, 120);
    const measuredDuration = Number(acousticMetrics?.sampleDurationSec) || 6;

    const corpusBaseline = scoreCryAgainstPublicDatabases(
      {
        dominantPitchHz: measuredPitch,
        spectralCentroidHz: measuredCentroid,
        spectralRolloffHz: measuredRolloff,
        highMidBandRatio: measuredBandRatio,
        zcr: measuredZcr,
        hyperPhonationPct: measuredHyperPct,
        peakDb: measuredDb,
        rhythmPattern: measuredPattern,
        sampleDurationSec: measuredDuration,
      },
      {
        lastFeedMinutes: typeof feedMins === "number" ? feedMins : null,
        awakeMinutes: typeof awakeMins === "number" ? awakeMins : null,
        lastDiaperMinutes: typeof diaperMins === "number" ? diaperMins : null,
      }
    );

    const logCrossSummary =
      `F0: ${measuredPitch} Hz, centroid: ${measuredCentroid} Hz, rolloff: ${measuredRolloff} Hz (${measuredDb} dB). ` +
      `${feedMins !== null && feedMins !== undefined ? `Last feed ${feedStr}.` : "No feeding logged today."} ` +
      `${awakeMins !== null && awakeMins !== undefined ? `Awake window ${awakeStr}.` : ""}`;

    const ai = getGenAI();
    if (!ai) {
      return res.json({ ...corpusBaseline, logCrossReferenceSummary: logCrossSummary });
    }

    const acousticProfileHint =
      demoType ||
      acousticInput ||
      `Recorded cry sample: F0 ${measuredPitch} Hz, spectral centroid ${measuredCentroid} Hz, rolloff ${measuredRolloff} Hz, intensity ${measuredDb} dB, pattern: ${measuredPattern}.`;

    const prompt = `
You are a calm parenting companion providing informational soothing suggestions (never a medical diagnosis).
Interpret acoustic cry measurements computed across ${PUBLIC_INFANT_SOUND_DATABASES.length} public infant vocalization datasets combined with care logs.

BABY & LOG CONTEXT:
- Baby Name: ${String(babyName).slice(0, 60)}
- Age: ${String(babyAge).slice(0, 40)}
- Last Feed Elapsed: ${feedStr}
- Last Diaper Elapsed: ${diaperStr}
- Awake Window: ${awakeStr}

DSP ACOUSTIC MEASUREMENTS:
- Fundamental Pitch (F0): ${measuredPitch} Hz
- Spectral Centroid: ${measuredCentroid} Hz
- Spectral Rolloff (85%): ${measuredRolloff} Hz
- Zero-Crossing Rate: ${corpusBaseline.acousticProfile.zeroCrossingRate}
- Hyper-Phonation (>650 Hz): ${corpusBaseline.acousticProfile.hyperPhonationPct}
- Acoustic Intensity: ${measuredDb} dB
- Cadence Pattern: ${measuredPattern}
- Hint: "${String(acousticProfileHint).slice(0, 300)}"

TOP NEED: ${corpusBaseline.causeTitle} (${corpusBaseline.confidenceScore}% match)
SECONDARY: ${corpusBaseline.secondaryHypothesis.causeTitle} (${corpusBaseline.secondaryHypothesis.confidenceScore}%)

Return ONLY valid JSON:
{
  "predictedCause": "${corpusBaseline.predictedCause}",
  "causeTitle": "${corpusBaseline.causeTitle}",
  "confidenceScore": ${corpusBaseline.confidenceScore},
  "databaseCategoryMatch": "${corpusBaseline.databaseCategoryMatch}",
  "soundReflexCode": "${corpusBaseline.soundReflexCode}",
  "acousticProfile": {
    "pitchHz": "${measuredPitch} Hz (F0)",
    "rhythm": "${measuredPattern}",
    "intensity": "${measuredDb} dB",
    "frequencyBand": "${corpusBaseline.acousticProfile.frequencyBand}",
    "burstCadence": "${corpusBaseline.acousticProfile.burstCadence}",
    "spectralCentroidHz": "${measuredCentroid} Hz",
    "spectralRolloffHz": "${measuredRolloff} Hz"
  },
  "databaseComparison": "Concise, reassuring explanation of what these frequencies and rhythm suggest without listing dataset names.",
  "logCrossReferenceSummary": "Concise cross-reference with logged feed, diaper, and awake windows.",
  "immediateSoothingSteps": ["Step 1...", "Step 2...", "Step 3..."],
  "recommendedAction": {
    "actionType": "feeding" | "sleep" | "diaper" | "comfort",
    "buttonLabel": "Action label"
  }
}`;

    const response = await generateContentWithFallback(ai, {
      contents: prompt,
      config: { responseMimeType: "application/json", temperature: 0.2 },
    });

    const parsed = extractAndParseJson(response.text || "{}");
    if (!parsed || !parsed.predictedCause) {
      return res.json({ ...corpusBaseline, logCrossReferenceSummary: logCrossSummary });
    }

    return res.json({
      ...corpusBaseline,
      ...parsed,
      predictedCause: corpusBaseline.predictedCause,
      causeTitle: corpusBaseline.causeTitle,
      confidenceScore: corpusBaseline.confidenceScore,
      databaseCategoryMatch: corpusBaseline.databaseCategoryMatch,
      soundReflexCode: corpusBaseline.soundReflexCode,
      topCorporaMatches: corpusBaseline.topCorporaMatches,
      secondaryHypothesis: corpusBaseline.secondaryHypothesis,
      acousticProfile: {
        ...corpusBaseline.acousticProfile,
        ...(parsed.acousticProfile || {}),
      },
    });
  } catch {
    return res.status(500).json({ error: "Failed to analyze cry audio." });
  }
});

router.post("/api/ai/location-realities", requireAuth, aiRateLimiter, async (req: Request, res: Response) => {
  try {
    const locationName = String(req.body?.locationName || "Port Harcourt, Nigeria").slice(0, 120);
    const lat = Number(req.body?.lat) || 4.8156;
    const lng = Number(req.body?.lng) || 7.0498;
    const country = String(req.body?.country || "Nigeria").slice(0, 80);

    const ai = getGenAI();
    if (ai) {
      const prompt = `
Analyze authentic local grocery realities, market structures, purchasing units, and baby weaning staples for:
Location: ${locationName} (${lat}, ${lng}), Country: ${country}.
Return ONLY valid JSON with currencySymbol, currencyCode, marketOverview, moqSalesTypes, popularWeaningStaples, suggestedLocalRecipes, priceGuide, and outlets.`;

      try {
        const response = await generateContentWithFallback(ai, {
          contents: prompt,
          config: { responseMimeType: "application/json", temperature: 0.2 },
        });
        const parsed = extractAndParseJson(response.text || "{}");
        if (parsed && (parsed.currencySymbol || parsed.currencyCode || parsed.locationName)) {
          return res.json(parsed);
        }
      } catch {
        // Use regional fallback below
      }
    }

    return res.json(buildFallbackLocationRealities(locationName, lat, lng, country));
  } catch {
    return res.status(500).json({ error: "Failed to fetch location realities." });
  }
});

router.post("/api/ai/meal-planner", requireAuth, aiRateLimiter, async (req: Request, res: Response) => {
  try {
    const {
      babyName = "Baby",
      babyAge = "7 months",
      region = "Nigeria (Port Harcourt / Lagos)",
      currency = "NGN (₦)",
      dietType = "balanced",
      targetNutrients = ["Iron", "DHA", "Vitamin C"],
      allergenExclusions = [],
    } = req.body || {};

    const cleanName = String(babyName).slice(0, 60);
    const cleanAge = String(babyAge).slice(0, 40);
    const cleanRegion = String(region).slice(0, 120);
    const cleanCurrency = String(currency).slice(0, 30);
    const exclusions = Array.isArray(allergenExclusions) ? allergenExclusions.map(String) : [];

    const ai = getGenAI();
    if (!ai) {
      return res.json(buildFallbackMealPlan(cleanName, cleanAge, cleanRegion, cleanCurrency, exclusions));
    }

    const prompt = `
Create a balanced 7-day infant solid food plan and categorized grocery list for:
Baby: ${cleanName}, Age: ${cleanAge}, Region: ${cleanRegion}, Currency: ${cleanCurrency}, Diet: ${String(dietType).slice(0, 40)}, Nutrients: ${Array.isArray(targetNutrients) ? targetNutrients.join(", ") : "Iron"}, Exclude allergens: ${exclusions.join(", ") || "None"}.
Use plain text without asterisks or markdown formatting.
Return ONLY valid JSON with planTitle, summary, currencySymbol, days, groceryList, estimatedWeeklyCost.`;

    const response = await generateContentWithFallback(ai, {
      contents: prompt,
      config: { responseMimeType: "application/json", temperature: 0.3 },
    });

    const parsed = extractAndParseJson(response.text || "{}");
    if (parsed && Array.isArray(parsed.days) && parsed.days.length > 0) {
      return res.json(parsed);
    }

    return res.json(buildFallbackMealPlan(cleanName, cleanAge, cleanRegion, cleanCurrency, exclusions));
  } catch {
    return res.status(500).json({ error: "Failed to generate weekly meal plan." });
  }
});

function formatRecentItems(items: unknown, formatter: (item: any) => string, emptyText: string, limit = 8): string {
  if (!Array.isArray(items) || items.length === 0) return emptyText;
  return items.slice(-limit).map(formatter).join("\n");
}

function stripMarkdownDecorators(text: string): string {
  return text.replaceAll(/[*#_]/g, "").trim();
}

function buildWebReferences(groundingChunks: any[]): { title: string; uri: string; domain: string }[] {
  const references: { title: string; uri: string; domain: string }[] = [];
  const seenUrls = new Set<string>();

  for (const chunk of groundingChunks) {
    const safeUri = sanitizeExternalUrl(chunk?.web?.uri);
    if (!safeUri || seenUrls.has(safeUri)) continue;
    seenUrls.add(safeUri);
    let domain = "web";
    try {
      domain = new URL(safeUri).hostname.replace(/^www\./, "");
    } catch {
      // Keep default label
    }
    references.push({
      title: String(chunk?.web?.title || domain).slice(0, 140),
      uri: safeUri,
      domain,
    });
  }
  return references;
}

router.post("/api/ai/genai-assistant", requireAuth, aiRateLimiter, async (req: Request, res: Response) => {
  try {
    const {
      message = "",
      image = null,
      enableResearch = false,
      systemInstruction,
      systemPrompt: customSystemPrompt,
      babyName = "Baby",
      babyAge = "6 months",
      weaningStage = "Purees",
      lastFeedStr = "No feed logged today",
      lastSleepStr = "No sleep logged today",
      lastDiaperStr = "No diaper logged today",
      loggedMeals = [],
      observationLogs = [],
      loggedMoods = [],
      diaperLogs = [],
      vaccineSchedule = [],
      memories = [],
      activeScreen = "home",
      pageTitle = "Dashboard",
      pageContentSummary = "",
      isOnboarded = true,
      authStatus = "guest",
      userRole = "admin",
      parentName = "Parent",
    } = req.body || {};

    const cleanMessage = String(message || "").slice(0, 2000);
    const cleanBabyName = String(babyName).slice(0, 60);
    const cleanBabyAge = String(babyAge).slice(0, 40);
    const cleanWeaningStage = String(weaningStage).slice(0, 60);
    const appCtx = { activeScreen, pageTitle, isOnboarded, authStatus };

    const ai = getGenAI();
    if (!ai) {
      const heuristic = buildHeuristicAssistantReply(cleanMessage, cleanBabyName, cleanBabyAge, cleanWeaningStage, appCtx);
      return res.json({
        ...heuristic,
        contextSnapshot: { babyName: cleanBabyName, babyAge: cleanBabyAge, weaningStage: cleanWeaningStage, lastFeedStr, lastSleepStr, activeScreen, pageTitle },
        references: [],
        researchedWithSearch: false,
      });
    }

    const lowerMsg = cleanMessage.toLowerCase();
    const isAppOrAuthQuestion =
      lowerMsg.includes("register") ||
      lowerMsg.includes("sign up") ||
      lowerMsg.includes("sign in") ||
      lowerMsg.includes("login") ||
      lowerMsg.includes("this page") ||
      lowerMsg.includes("this screen") ||
      lowerMsg.includes("ama baby") ||
      lowerMsg.includes("baby name directory");

    const shouldResearch =
      Boolean(enableResearch) ||
      (!isAppOrAuthQuestion &&
        (lowerMsg.includes("?") ||
          lowerMsg.includes("what") ||
          lowerMsg.includes("how") ||
          lowerMsg.includes("why") ||
          lowerMsg.includes("safe") ||
          lowerMsg.includes("fever") ||
          lowerMsg.includes("rash") ||
          lowerMsg.includes("allergy") ||
          lowerMsg.includes("vaccine")));

    const mealsHistory = formatRecentItems(
      loggedMeals,
      (m) => `- Feed: ${m.newFood || m.foodName || m.type || "Meal"} (${m.amount ? `${m.amount} ${m.unit || "oz"}` : "solid"})`,
      "No meals logged yet."
    );
    const diaperHistory = formatRecentItems(
      diaperLogs,
      (d) => `- Diaper: ${d.type || "Wet"}${d.notes ? ` (${d.notes})` : ""}`,
      "No diaper logs yet."
    );
    const diaryHistory = formatRecentItems(
      Array.isArray(loggedMoods) ? loggedMoods.filter((n: any) => n?.notes) : [],
      (n) => `- Note: "${n.notes}" (Mood: ${n.mood || "happy"})`,
      "No notes logged yet."
    );
    const vaccineHistory = formatRecentItems(
      vaccineSchedule,
      (v) => `- Vaccine: ${v.name} (${v.status})`,
      "No vaccine schedule logged yet.",
      15
    );
    const memoriesHistory = formatRecentItems(
      memories,
      (m) => `- Memory (${m.date ? new Date(m.date).toLocaleDateString() : "recent"}): "${m.note || m.title || m.text || "milestone"}"`,
      "No memory milestones logged yet."
    );
    const generalHistory = formatRecentItems(
      observationLogs,
      (o) => `- Observation: "${o.observation || o.text || "note"}"`,
      "No other observations logged yet."
    );

    const effectiveCustomPrompt = systemInstruction || customSystemPrompt;
    const defaultOgooPrompt = `
You are Ogoo, a supportive and plain-spoken parenting companion in Ama Baby Care.
Speak in simple everyday language without medical jargon, markdown asterisks, or hashtags.

CURRENT SCREEN & SESSION:
- Active Screen: ${activeScreen} (${pageTitle})
- Summary: ${pageContentSummary || "Main baby care workspace"}
- User: ${parentName} (Role: ${userRole}, Onboarded: ${isOnboarded ? "Yes" : "No"}, Auth: ${authStatus})

BABY CONTEXT:
- Baby: ${cleanBabyName} (${cleanBabyAge}, stage: ${cleanWeaningStage})
- Last Feed: ${lastFeedStr}
- Last Sleep: ${lastSleepStr}
- Last Diaper: ${lastDiaperStr}

LOGS:
${mealsHistory}
${diaperHistory}
${diaryHistory}
${vaccineHistory}
${memoriesHistory}
${generalHistory}

USER MESSAGE: "${cleanMessage || "Hello"}"

Return ONLY valid JSON:
{
  "replyText": "Clear, warm answer in simple everyday English...",
  "actionToTrigger": null,
  "suggestedFollowUps": ["Follow-up question 1", "Follow-up question 2"],
  "proactiveInsight": "Short 1-sentence practical tip"
}`;

    const systemPrompt = effectiveCustomPrompt
      ? `${String(effectiveCustomPrompt).slice(0, 4000)}\n\nUSER MESSAGE: "${cleanMessage || "Hello"}"`
      : defaultOgooPrompt;

    let contentsPayload: any = systemPrompt;
    if (image && typeof image.data === "string" && image.data.length > 0) {
      const mimeType = String(image.mimeType || "image/jpeg");
      const base64Idx = image.data.indexOf("base64,");
      const cleanBase64 = base64Idx !== -1 ? image.data.slice(base64Idx + 7) : image.data;
      contentsPayload = {
        parts: [{ inlineData: { mimeType, data: cleanBase64 } }, { text: systemPrompt }],
      };
    }

    const configOptions: Record<string, any> = { temperature: 0.3 };
    if (shouldResearch) {
      configOptions.tools = [{ googleSearch: {} }];
    } else {
      configOptions.responseMimeType = "application/json";
    }

    try {
      const response = await generateContentWithFallback(ai, {
        contents: contentsPayload,
        config: configOptions,
      });

      const rawText = response.text || "{}";
      const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const searchQueries = response.candidates?.[0]?.groundingMetadata?.webSearchQueries || [];
      const references = buildWebReferences(groundingChunks);

      const parsed = extractAndParseJson<Record<string, any>>(rawText, null);
      const replyText = parsed?.replyText || stripMarkdownDecorators(rawText) || `I am here to help you care for ${cleanBabyName}.`;

      return res.json({
        replyText,
        actionToTrigger: parsed?.actionToTrigger || null,
        suggestedFollowUps: Array.isArray(parsed?.suggestedFollowUps) ? parsed.suggestedFollowUps : [],
        proactiveInsight: parsed?.proactiveInsight || null,
        researchedWithSearch: shouldResearch || references.length > 0,
        references,
        searchQueries,
      });
    } catch {
      const heuristic = buildHeuristicAssistantReply(cleanMessage, cleanBabyName, cleanBabyAge, cleanWeaningStage, appCtx);
      return res.json({
        ...heuristic,
        contextSnapshot: { babyName: cleanBabyName, babyAge: cleanBabyAge, weaningStage: cleanWeaningStage, lastFeedStr, lastSleepStr, activeScreen, pageTitle },
        references: [],
        researchedWithSearch: false,
      });
    }
  } catch {
    return res.status(500).json({ error: "Unable to process assistant request. Please try again." });
  }
});

router.post("/api/ai/ogoo-proactive-insights", requireAuth, aiRateLimiter, async (req: Request, res: Response) => {
  try {
    const {
      babyName = "Baby",
      babyAge = "6 Months",
      stage = "Purees & Finger Foods",
      lastFeedStr = "",
      diaperLogs = [],
      activeScreen = "home",
      pageTitle = "Dashboard",
      isOnboarded = true,
      authStatus = "guest",
    } = req.body || {};

    const insights: Record<string, any>[] = [];
    const now = new Date();
    const currentHour = now.getHours();

    if (!isOnboarded) {
      insights.push({
        id: "onboarding-guide",
        type: "account",
        title: "Complete Baby Profile Setup",
        description: "Tap Get Started to add your name, verify adult age, and personalize your baby care tracker.",
        actionLabel: "How to Register",
        actionPayload: { query: "How do I register and set up my baby profile?" },
        badge: "Setup Guide",
      });
    } else if (authStatus !== "signed_in") {
      insights.push({
        id: "account-register",
        type: "account",
        title: "Protect & Sync Your Account",
        description: "Sign in with Email or Google to protect care logs, join Community discussions, and suggest Baby Names.",
        actionLabel: "Register / Sign In",
        actionPayload: { type: "open_auth" },
        badge: "Account",
      });
    }

    const screenTips: Record<string, Record<string, any>> = {
      landing: {
        id: "landing-tour",
        title: "Welcome to Ama Baby",
        description: "Explore meal tracking, cry analysis, global baby names, postpartum care, and our parent community.",
        actionLabel: "Open Dashboard",
        actionPayload: { type: "navigate", targetScreen: "home" },
        badge: "Welcome",
      },
      "baby-names": {
        id: "baby-names-tip",
        title: "Explore & Suggest Names",
        description: "Search meanings worldwide, browse community additions, or share a name with other families.",
        actionLabel: "How to Add Name",
        actionPayload: { query: "How do I add a baby name?" },
        badge: "Directory",
      },
      community: {
        id: "community-tip",
        title: "Village Forum & Marketplace",
        description: "Join mother support threads, chat live with parents, or browse caregivers nearby.",
        actionLabel: "Ask About Community",
        actionPayload: { query: "How do I use the Community forum?" },
        badge: "Community",
      },
      "local-directories": {
        id: "directories-tip",
        title: "Find Care & Baby Names",
        description: "Discover nearby hospitals and clinics, or switch to the Baby Names tab.",
        actionLabel: "Open Baby Names",
        actionPayload: { type: "navigate", targetScreen: "baby-names" },
        badge: "Directories",
      },
      "mother-care": {
        id: "mother-care-tip",
        title: "Postpartum Nourishment",
        description: "Log warm broths, hydration, and rest alongside caring for baby.",
        actionLabel: "Postpartum Food Tips",
        actionPayload: { query: "What nourishing warm foods help mothers recover postpartum?" },
        badge: "Mom Care",
      },
      journal: {
        id: "journal-tip",
        title: "Growth Charts & Storybook",
        description: "Check growth measurements, weekly meals, and generate a bedtime storybook from notes.",
        actionLabel: "Ask About Journal",
        actionPayload: { query: `How can I use the Journal on ${pageTitle}?` },
        badge: "Journal",
      },
      recipes: {
        id: "recipes-tip",
        title: "7-Day AI Meal Plan",
        description: `Generate a weekly menu and shopping list matched to ${babyName}'s age and allergens.`,
        actionLabel: "Open Meal Planner",
        actionPayload: { type: "navigate", targetScreen: "ai-meal-planner" },
        badge: "Nutrition",
      },
      "ai-meal-planner": {
        id: "recipes-tip",
        title: "7-Day AI Meal Plan",
        description: `Generate a weekly menu and shopping list matched to ${babyName}'s age and allergens.`,
        actionLabel: "Open Meal Planner",
        actionPayload: { type: "navigate", targetScreen: "ai-meal-planner" },
        badge: "Nutrition",
      },
    };

    const tip = screenTips[String(activeScreen)];
    if (tip) {
      insights.push({ ...tip, type: activeScreen === "recipes" || activeScreen === "ai-meal-planner" ? "recipe" : "guide" });
    }

    if (currentHour >= 12 && currentHour <= 15) {
      insights.push({
        id: "nap-window",
        type: "sleep",
        title: "Afternoon Nap Window",
        description: `For a ${babyAge} baby, an afternoon nap between 1:00 PM - 3:00 PM supports steady mood and rest.`,
        actionLabel: "Log 60m Nap",
        actionPayload: { type: "log_sleep", durationMinutes: 60 },
        icon: "moon",
        badge: "Routine",
      });
    } else if (currentHour >= 18 && currentHour <= 21) {
      insights.push({
        id: "bedtime-routine",
        type: "sleep",
        title: "Bedtime Soothing Window",
        description: `Dimming nursery lights and starting a gentle lullaby helps ${babyName} settle for sleep.`,
        actionLabel: "Ask Sleep Tips",
        actionPayload: { query: `Gentle bedtime routine tips for ${babyName} at ${babyAge}` },
        icon: "moon",
        badge: "Bedtime",
      });
    }

    const feedLower = String(lastFeedStr).toLowerCase();
    if (feedLower.includes("no feed") || feedLower.includes("3 hours") || feedLower.includes("4 hours")) {
      insights.push({
        id: "feeding-reminder",
        type: "feeding",
        title: "Feeding Time Approaching",
        description: `${babyName} usually feeds every 3 to 4 hours. Ready for milk or a gentle puree?`,
        actionLabel: "Log 4 oz Feed",
        actionPayload: { type: "log_meal", amount: 4, unit: "oz", mealType: "bottle" },
        icon: "utensils",
        badge: "Nutrition",
      });
    }

    insights.push({
      id: "weaning-idea",
      type: "recipe",
      title: `${stage} Inspiration`,
      description: `Try steamed sweet potato mash or avocado puree with healthy fats for ${babyName}.`,
      actionLabel: "Ask Recipe",
      actionPayload: { query: `Yummy ${stage} recipe for ${babyName}` },
      icon: "sparkles",
      badge: "Baby Nutrition",
    });

    const wetCount = Array.isArray(diaperLogs)
      ? diaperLogs.filter((d: any) => d.type === "wet" || d.type === "dirty").length
      : 0;
    if (wetCount < 4) {
      insights.push({
        id: "hydration-check",
        type: "diaper",
        title: "Daily Hydration Watch",
        description: "Most babies average 5 to 6+ wet diapers per day. Log changes to monitor hydration.",
        actionLabel: "Log Clean Diaper",
        actionPayload: { type: "log_diaper", diaperType: "wet" },
        icon: "check",
        badge: "Health",
      });
    }

    return res.json({ babyName, babyAge, activeScreen, generatedAt: now.toISOString(), insights });
  } catch {
    return res.status(500).json({ error: "Failed to generate proactive insights." });
  }
});

router.post("/api/ai/sleep-insights", requireAuth, aiRateLimiter, async (req: Request, res: Response) => {
  try {
    const { babyName = "Baby", sleepLogs = [], loggedMoods = [] } = req.body || {};
    const ai = getGenAI();

    if (ai) {
      try {
        const prompt =
          `Analyze sleep logs and moods over the last 7 days for ${String(babyName).slice(0, 60)}. ` +
          `Provide 3-4 concise bullet points on sweet spot nap windows and bedtime guidance.\n` +
          `Sleep Logs: ${JSON.stringify(Array.isArray(sleepLogs) ? sleepLogs.slice(0, 20) : [])}\n` +
          `Mood Logs: ${JSON.stringify(Array.isArray(loggedMoods) ? loggedMoods.slice(0, 20) : [])}`;

        const response = await generateContentWithFallback(ai, {
          contents: prompt,
          config: { systemInstruction: "You are Ogoo, a sleep support companion. Provide concise bulleted insights." },
        });
        if (response?.text) {
          return res.json({ insight: response.text });
        }
      } catch {
        // Use baseline sleep insights below
      }
    }

    const totalLogs = Array.isArray(sleepLogs) ? sleepLogs.length : 0;
    const insightText =
      totalLogs === 0
        ? `• **Baseline Observation**: No sleep logs recorded yet for ${babyName}. Log naps to unlock pattern summaries.\n` +
          `• **Typical Wake Window**: Maintain a calm 1.5 - 2.5 hour awake period between daytime naps.\n` +
          `• **Sleep Environment**: Keep the room dim and quiet with steady white noise.`
        : `• **Nap Duration Pattern**: ${babyName}'s recent sleep logs (${totalLogs} sessions) show consistent rest blocks.\n` +
          `• **Sweet Spot Window**: Ideal daytime nap windows typically open roughly 2 hours after morning waking.\n` +
          `• **Mood Correlation**: Steady naps over 60 minutes often support calmer afternoon moods.\n` +
          `• **Soothing Tip**: Keep pre-nap wind-down routines short and consistent.`;

    return res.json({ insight: insightText });
  } catch {
    return res.status(500).json({ error: "Failed to analyze sleep logs." });
  }
});

router.post("/api/ai/growth-prediction", requireAuth, aiRateLimiter, async (req: Request, res: Response) => {
  try {
    const growthLogs = Array.isArray(req.body?.growthLogs) ? req.body.growthLogs : [];
    const ai = getGenAI();

    if (ai) {
      try {
        const prompt =
          `Analyze these baby growth logs: ${JSON.stringify(growthLogs.slice(0, 24))}. ` +
          `Predict the next 6 months. Return ONLY a JSON array of objects with month, weight, height, head.`;
        const response = await generateContentWithFallback(ai, {
          contents: prompt,
          config: { responseMimeType: "application/json" },
        });
        const parsed = extractAndParseJson(response?.text || "");
        if (Array.isArray(parsed)) {
          return res.json({ predictions: parsed });
        }
        if (parsed && Array.isArray(parsed.predictions)) {
          return res.json(parsed);
        }
      } catch {
        // Use linear projection fallback below
      }
    }

    const lastLog = growthLogs[growthLogs.length - 1] || { month: "6m", weight: 7.5, height: 67, head: 43 };
    const monthDigits = String(lastLog.month || "6m").replaceAll(/\D/g, "");
    const lastMonthNum = Number.parseInt(monthDigits, 10) || 6;
    const lastW = Number.parseFloat(lastLog.weight) || 7.5;
    const lastH = Number.parseFloat(lastLog.height) || 67;
    const lastHead = Number.parseFloat(lastLog.head) || 43;

    const predictions = Array.from({ length: 6 }, (_, idx) => {
      const step = idx + 1;
      return {
        month: `${lastMonthNum + step}m`,
        weight: (lastW + step * 0.35).toFixed(1),
        height: (lastH + step * 1.1).toFixed(1),
        head: (lastHead + step * 0.3).toFixed(1),
        isPrediction: true,
      };
    });

    return res.json({ predictions });
  } catch {
    return res.status(500).json({ error: "Failed to generate growth predictions." });
  }
});

router.post("/api/ai/storybook", requireAuth, aiRateLimiter, async (req: Request, res: Response) => {
  try {
    const {
      babyName = "Baby",
      babyAge = "6 Months",
      diaryEntries = [],
      loggedMeals = [],
      growthLogs = [],
      memories = [],
    } = req.body || {};

    const cleanName = String(babyName).slice(0, 60);
    const cleanAge = String(babyAge).slice(0, 40);
    const ai = getGenAI();

    if (ai) {
      try {
        const diaryFormatted = formatRecentItems(
          diaryEntries,
          (e) => `• ${e.date ? new Date(e.date).toLocaleDateString() : "Recent"} [${e.mood || "Happy"}]: ${e.notes || ""} / ${e.reflection || ""}`,
          "No diary reflections logged yet.",
          20
        );
        const mealsFormatted = formatRecentItems(
          loggedMeals,
          (m) => `• Food: ${m.mealName || m.name || "Solid Food"} (${m.texture || "Puree"})`,
          "No solid meals logged yet.",
          15
        );
        const growthFormatted = formatRecentItems(
          growthLogs,
          (g) => `• ${g.date || "Recent"}: ${g.weightKg ? `${g.weightKg} kg` : ""} ${g.heightCm ? `${g.heightCm} cm` : ""}`,
          "Growth tracked on schedule.",
          5
        );
        const memoriesFormatted = formatRecentItems(
          memories,
          (m) => `• ${m.date ? new Date(m.date).toLocaleDateString() : "Captured Moment"}: ${m.note || "Precious milestone photo"}`,
          "No milestone photos logged yet.",
          15
        );

        const prompt =
          `Write a poetic 3-chapter bedtime keepsake storybook for "${cleanName}" (${cleanAge}) grounded strictly in these real logs:\n` +
          `DIARY:\n${diaryFormatted}\nCAPTURED MEMORIES:\n${memoriesFormatted}\nMEALS:\n${mealsFormatted}\nGROWTH:\n${growthFormatted}`;

        const response = await generateContentWithFallback(ai, { contents: prompt });
        if (response?.text) {
          return res.json({ story: response.text });
        }
      } catch {
        // Use fallback story below
      }
    }

    const mealsText =
      Array.isArray(loggedMeals) && loggedMeals.length > 0
        ? loggedMeals.slice(0, 3).map((m: any) => `• Tasting **${m.mealName || m.name || "yummy food"}** (${m.texture || "soft puree"}).`).join("\n")
        : "• Warm feedings and soft comforting meals prepared with tender care.";

    const memoriesText =
      Array.isArray(memories) && memories.length > 0
        ? memories
            .slice(0, 3)
            .map((m: { date?: string; note?: string }) => {
              const dateLabel = m.date ? new Date(m.date).toLocaleDateString() : "a treasured moment";
              return `• **${dateLabel}**: "${m.note || "A captured milestone moment"}"`;
            })
            .join("\n")
        : "";

    const diaryText =
      Array.isArray(diaryEntries) && diaryEntries.length > 0
        ? diaryEntries
            .slice(0, 3)
            .map((e: { date?: string; mood?: string; reflection?: string; notes?: string }) => {
              const dateLabel = e.date ? new Date(e.date).toLocaleDateString() : "a special day";
              return `• On **${dateLabel}** (${e.mood || "happy"}): "${e.reflection || e.notes || "A quiet bonding moment"}"`;
            })
            .join("\n")
        : "• Sweet everyday moments preserved in the family care journal.";

    const fallbackStory =
      `### Chapter 1: ${cleanName}'s Morning Sun\n\n` +
      `Little **${cleanName}** (${cleanAge}) filled the home with gentle smiles and quiet discoveries.\n\n` +
      `### Chapter 2: First Tastes & Gentle Care\n\n${mealsText}\n\n` +
      `### Chapter 3: Family Reflections${memoriesText ? " & Captured Moments" : ""}\n\n` +
      `${memoriesText ? `${memoriesText}\n` : ""}${diaryText}`;

    return res.json({ story: fallbackStory });
  } catch {
    return res.status(500).json({ error: "Failed to generate storybook." });
  }
});

router.post("/api/ai/diaper-analyzer", requireAuth, aiRateLimiter, async (req: Request, res: Response) => {
  try {
    const { base64data, mimeType = "image/jpeg" } = req.body || {};
    if (typeof base64data !== "string" || base64data.trim().length < 20) {
      return res.status(400).json({ error: "A valid diaper photo is required for analysis." });
    }

    const ai = getGenAI();
    if (!ai) {
      return res.status(503).json({
        error: "Visual diaper analysis is currently unavailable. Please record observations manually or consult your pediatrician if stool is red, white, black, or persistently watery.",
      });
    }

    try {
      const response = await generateContentWithFallback(ai, {
        contents: {
          parts: [
            {
              text:
                "Describe this diaper stool image for parent logging only (not medical diagnosis). " +
                "Return ONLY valid JSON with stoolType (1-7), color, and concerns.",
            },
            { inlineData: { data: base64data, mimeType: String(mimeType) } },
          ],
        },
      });
      const parsed = extractAndParseJson(response?.text || "");
      if (parsed && (parsed.stoolType || parsed.color)) {
        return res.json(parsed);
      }
    } catch {
      // Handled transparently below
    }

    return res.status(503).json({
      error: "Unable to analyze this diaper photo right now. Please log visually or contact your pediatrician if you notice concerning colors or dehydration.",
    });
  } catch {
    return res.status(500).json({ error: "Failed to analyze diaper image." });
  }
});

router.post("/api/directories/search", requireAuth, aiRateLimiter, async (req: Request, res: Response) => {
  try {
    const {
      category = "hospitals",
      query = "",
      locationName = "Port Harcourt, Nigeria",
      lat = 4.8156,
      lng = 7.0498,
    } = req.body || {};

    const categoryDescriptions: Record<string, string> = {
      hospitals: "maternity hospitals, children's hospitals, and emergency pediatric centers",
      healthcare: "pediatricians, family healthcare clinics, immunization centers, and child health clinics",
      lactation: "lactation consultants, breastfeeding support clinics, and postnatal care providers",
      caregivers: "postpartum home care agencies, maternity nurses, doulas, and newborn care specialists",
      pharmacies: "licensed community pharmacies and maternal care pharmacies",
    };

    const targetDesc = categoryDescriptions[String(category)] || categoryDescriptions.hospitals;
    const searchFocus = query && String(query).trim() ? `${String(query).slice(0, 100)} (${targetDesc})` : targetDesc;

    const ai = getGenAI();
    let summaryMarkdown = "";
    const groundedPlaces: GroundedPlaceChunk[] = [];
    let isQuotaExceeded = false;

    if (ai) {
      try {
        const response = await ai.models.generateContent({
          model: "gemini-3.8-flash",
          contents: `Find real ${searchFocus} around ${String(locationName).slice(0, 120)} (near ${Number(lat)}, ${Number(lng)}). Summarize facility name, address, and services.`,
          config: {
            tools: [{ googleMaps: {} }],
            toolConfig: {
              retrievalConfig: {
                latLng: { latitude: Number(lat) || 4.8156, longitude: Number(lng) || 7.0498 },
              },
            },
          },
        });

        summaryMarkdown = response.text || "";
        const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        for (const chunk of rawChunks) {
          const safeUri = sanitizeExternalUrl(chunk?.maps?.uri);
          if (!safeUri) continue;
          const snippets: string[] = [];
          const rawReviews = chunk.maps?.placeAnswerSources?.reviewSnippets;
          if (Array.isArray(rawReviews)) {
            for (const rev of rawReviews) {
              const snippetText = typeof rev === "string" ? rev : (rev as any)?.text || (rev as any)?.snippet || "";
              if (snippetText) snippets.push(String(snippetText));
            }
          }
          groundedPlaces.push({
            title: String(chunk.maps?.title || "View on Google Maps"),
            uri: safeUri,
            placeId: (chunk.maps as any)?.placeId,
            reviewSnippets: snippets,
          });
        }
      } catch (err: any) {
        const msg = err?.message || String(err);
        const status = err?.status || err?.code || "";
        isQuotaExceeded = status === "RESOURCE_EXHAUSTED" || status === 429 || msg.includes("429") || msg.includes("quota");
      }
    }

    if (!summaryMarkdown || groundedPlaces.length === 0) {
      const fallback = getCuratedDirectoryData(String(category), String(locationName));
      summaryMarkdown = summaryMarkdown || fallback.summaryMarkdown;
      if (groundedPlaces.length === 0) {
        groundedPlaces.push(...fallback.groundedPlaces);
      }
    }

    return res.json({
      summaryMarkdown,
      groundedPlaces,
      isQuotaExceeded,
      isFallback: !ai || isQuotaExceeded,
    });
  } catch {
    const fallback = getCuratedDirectoryData("hospitals", "Port Harcourt, Nigeria");
    return res.json({
      summaryMarkdown: fallback.summaryMarkdown,
      groundedPlaces: fallback.groundedPlaces,
      isQuotaExceeded: true,
      isFallback: true,
    });
  }
});

router.post("/api/ai/baby-monitor-analyze", requireAuth, aiRateLimiter, async (req: Request, res: Response) => {
  try {
    const {
      imageBase64,
      mimeType = "image/jpeg",
      babyName = "Baby",
      babyAge = "",
      motionScore = 0,
      audioDb = 0,
      question = "",
    } = req.body || {};

    if (typeof imageBase64 !== "string" || imageBase64.trim().length < 50 || imageBase64.length > 2_500_000) {
      return res.status(400).json({ error: "A live camera frame is required to run a room check." });
    }

    const ai = getGenAI();
    if (!ai) {
      return res.status(503).json({
        error: "Automatic room check is not configured on this server. Live video remains active.",
      });
    }

    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "").trim();
    const safeMime = mimeType === "image/png" ? "image/png" : "image/jpeg";
    const safeBabyName = String(babyName || "Baby").trim().slice(0, 60);
    const safeAge = String(babyAge || "").trim().slice(0, 40);
    const safeMotion = Math.max(0, Math.min(100, Math.round(Number(motionScore) || 0)));
    const safeAudio = Math.max(0, Math.min(100, Math.round(Number(audioDb) || 0)));
    const safeQuestion = String(question || "").trim().slice(0, 240);

    const promptText =
      `Inspect this live nursery baby monitor frame for ${safeBabyName}${safeAge ? ` (${safeAge})` : ""}. ` +
      `Sensor readings: motion level ${safeMotion}/100, sound level ${safeAudio}/100. ` +
      `${safeQuestion ? `Caregiver question: "${safeQuestion}". ` : ""}` +
      `Note posture/sleep state, facial visibility or loose bedding near the face, room lighting, and a brief practical care note (non-diagnostic).`;

    const interaction = await ai.interactions.create({
      model: "gemini-4-hydrogen",
      system_instruction:
        "You inspect nursery monitor snapshots for parents and caregivers. " +
        "Describe only what is clearly visible in the frame. Never provide medical diagnoses. " +
        "Set severity to 'urgent' only if baby appears in active distress, face/airway looks covered by loose bedding, or position looks unsafe; " +
        "set 'attention' for notable movement, waking up, or poor visibility; otherwise 'calm'. Keep every field concise and plain-spoken.",
      generation_config: { thinking_level: "low" },
      store: false,
      input: [
        {
          type: "image",
          mime_type: safeMime,
          data: cleanBase64,
        },
        {
          type: "text",
          text: promptText,
        },
      ],
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            state: {
              type: "string",
              description: "One of: sleeping_calmly, awake_alert, fussy_moving, crying_distress, empty_crib, caregiver_present, unclear",
            },
            severity: {
              type: "string",
              description: "One of: calm, attention, urgent",
            },
            title: { type: "string", description: "Short 2-5 word nursery status headline" },
            summary: { type: "string", description: "1-2 sentence plain observation of what is visible" },
            safetyCheck: { type: "string", description: "Brief visibility, posture, and sleep-space note" },
            soothingTip: { type: "string", description: "1 short practical suggestion for parents or caregivers" },
            confidence: { type: "string", description: "One of: high, medium, low" },
          },
          required: ["state", "severity", "title", "summary", "safetyCheck", "soothingTip", "confidence"],
        },
      },
    });

    const parsed = extractAndParseJson<{
      state?: string;
      severity?: string;
      title?: string;
      summary?: string;
      safetyCheck?: string;
      soothingTip?: string;
      confidence?: string;
    }>(interaction.output_text || "");

    if (!parsed || !parsed.summary) {
      return res.status(502).json({
        error: "Could not read this frame clearly. Try adjusting lighting or camera angle.",
      });
    }

    const severity = parsed.severity === "urgent" || parsed.severity === "attention" ? parsed.severity : "calm";
    return res.json({
      state: String(parsed.state || "observing").slice(0, 48),
      severity,
      title: String(parsed.title || "Nursery Status").slice(0, 120),
      summary: String(parsed.summary).slice(0, 500),
      safetyCheck: String(parsed.safetyCheck || "Check crib area visually on screen.").slice(0, 300),
      soothingTip: String(parsed.soothingTip || "Continue monitoring.").slice(0, 300),
      confidence: parsed.confidence === "high" || parsed.confidence === "low" ? parsed.confidence : "medium",
      motionScore: safeMotion,
      audioDb: safeAudio,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    const status = err?.status || err?.code || "";
    if (status === "RESOURCE_EXHAUSTED" || status === 429) {
      return res.status(429).json({
        error: "Room checks are temporarily busy. Live video streaming and local recording remain active.",
      });
    }
    return res.status(500).json({
      error: "Room check could not run right now. Live video streaming continues uninterrupted.",
    });
  }
});

export default router;
