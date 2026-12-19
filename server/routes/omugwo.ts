import crypto from "crypto";
import { Router, type Request, type Response } from "express";
import type {
  GenerationalCaptureEntry,
  NourishmentLogEntry,
  PostpartumRecipe,
  VettedCaregiver,
  WisdomJournalEntry,
} from "../../src/constants/omugwoData";
import { type AuthenticatedRequest, createRateLimiter, extractBearerToken, optionalAuth, requireAuth } from "../auth";
import { extractAndParseJson, generateContentWithFallback, getGenAI } from "../ai";
import { hydrateOmugwoLogsFromFirestore, liveStore, mirrorDocToFirestore, sanitizeExternalUrl, savePersistentStore } from "../store";

const omugwoRateLimiter = createRateLimiter({ maxRequests: 15, windowMs: 60_000, scope: "omugwo" });
const router = Router();

function parseVoiceTranscriptDeterministic(transcript: string, babyName: string, caregiverName: string) {
  const lower = transcript.toLowerCase();
  const ozMatch = /(\d{1,3}(?:\.\d{1,2})?)\s{0,4}(?:oz|ounce)/.exec(lower);
  const mlMatch = /(\d{1,4})\s{0,4}ml/.exec(lower);
  const minMatch = /(\d{1,3})\s{0,4}(?:min|minute)/.exec(lower);
  const hrMatch = /(\d{1,2}(?:\.\d{1,2})?)\s{0,4}(?:hr|hour)/.exec(lower);

  let amountOz = 3;
  if (ozMatch) {
    amountOz = Number.parseFloat(ozMatch[1]);
  } else if (mlMatch) {
    amountOz = Math.round(Number.parseInt(mlMatch[1], 10) / 30);
  }
  const amountMl = mlMatch ? Number.parseInt(mlMatch[1], 10) : Math.round(amountOz * 30);
  let durationMinutes = 45;
  if (minMatch) {
    durationMinutes = Number.parseInt(minMatch[1], 10);
  } else if (hrMatch) {
    durationMinutes = Math.round(Number.parseFloat(hrMatch[1]) * 60);
  }

  if (lower.includes("drank") || lower.includes("bottle") || lower.includes("oz") || lower.includes("ml") || lower.includes("milk") || lower.includes("fed")) {
    return {
      actionType: "feed_bottle" as const,
      title: `Bottle Feed (${amountOz} oz / ${amountMl} ml)`,
      amountMl,
      amountOz,
      durationMinutes: 15,
      diaperType: "wet" as const,
      summaryText: `${caregiverName} logged via voice: "${transcript}" (${amountOz} oz / ${amountMl} ml).`,
      spokenConfirmation: `Thank you ${caregiverName}! I logged that ${babyName} drank ${amountOz} ounces of milk.`,
    };
  }
  if (lower.includes("slept") || lower.includes("sleep") || lower.includes("nap") || lower.includes("asleep")) {
    return {
      actionType: "sleep" as const,
      title: `Baby Sleep / Nap (${durationMinutes} mins)`,
      amountMl: 0,
      amountOz: 0,
      durationMinutes,
      diaperType: "wet" as const,
      summaryText: `${caregiverName} logged via voice: "${transcript}" (${durationMinutes} mins sleep).`,
      spokenConfirmation: `Thank you ${caregiverName}! I recorded ${babyName}'s sleep session.`,
    };
  }
  if (lower.includes("diaper") || lower.includes("nappy") || lower.includes("wet") || lower.includes("poop") || lower.includes("stool")) {
    const diaperType = lower.includes("poop") || lower.includes("dirty") || lower.includes("stool") ? ("dirty" as const) : ("wet" as const);
    return {
      actionType: "diaper" as const,
      title: `Diaper Change (${diaperType.toUpperCase()})`,
      amountMl: 0,
      amountOz: 0,
      durationMinutes: 5,
      diaperType,
      summaryText: `${caregiverName} logged a ${diaperType} diaper change via voice: "${transcript}".`,
      spokenConfirmation: `Thank you ${caregiverName}! I logged a ${diaperType} diaper change for ${babyName}.`,
    };
  }
  if (lower.includes("bath") || lower.includes("massage") || lower.includes("stretch")) {
    return {
      actionType: "bath_massage" as const,
      title: "Traditional Warm Bath & Infant Massage",
      amountMl: 0,
      amountOz: 0,
      durationMinutes: 20,
      diaperType: "wet" as const,
      summaryText: `${caregiverName} completed warm bath & massage: "${transcript}".`,
      spokenConfirmation: `Well done ${caregiverName}! I logged ${babyName}'s bath and massage.`,
    };
  }

  return {
    actionType: "observation_note" as const,
    title: "Family Observation Note",
    amountMl: 0,
    amountOz: 0,
    durationMinutes: 0,
    diaperType: "wet" as const,
    summaryText: transcript,
    spokenConfirmation: `Thank you ${caregiverName}! I saved your note to ${babyName}'s journal.`,
  };
}

function parseDataUrlImage(dataUrl: string): { mimeType: string; base64Data: string } | null {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1 || !dataUrl.startsWith("data:image/")) return null;
  const header = dataUrl.slice(0, commaIdx);
  const semiIdx = header.indexOf(";");
  const mimeType = semiIdx > 5 ? header.slice(5, semiIdx) : "image/jpeg";
  return { mimeType, base64Data: dataUrl.slice(commaIdx + 1) };
}

function filterOwnedItems<T>(items: T[], ownerUid?: string): T[] {
  if (!ownerUid) return [];
  return items.filter((item) => (item as { ownerUid?: string }).ownerUid === ownerUid);
}

router.get("/api/omugwo/state", optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (req.authUid) {
    await hydrateOmugwoLogsFromFirestore(req.authUid, extractBearerToken(req));
  }
  res.json({
    nourishmentLogs: filterOwnedItems(liveStore.omugwo.nourishmentLogs, req.authUid),
    wisdomEntries: filterOwnedItems(liveStore.omugwo.wisdomEntries, req.authUid),
    generationalCaptures: filterOwnedItems(liveStore.omugwo.generationalCaptures, req.authUid),
    caregivers: liveStore.omugwo.caregivers,
    customRecipes: liveStore.omugwo.customRecipes,
  });
});

router.post("/api/omugwo/voice-log", requireAuth, omugwoRateLimiter, async (req: Request, res: Response) => {
  try {
    const { transcript, babyName = "Baby", caregiverName = "Caregiver" } = req.body || {};
    if (!transcript || !String(transcript).trim()) {
      return res.status(400).json({ error: "Please speak or enter a voice command to log." });
    }

    const cleanTranscript = String(transcript).trim().slice(0, 600);
    const cleanBabyName = String(babyName).slice(0, 60);
    const cleanCaregiver = String(caregiverName).slice(0, 60);
    const ai = getGenAI();

    let parsedResult: Record<string, unknown> | null = null;
    if (ai) {
      const prompt =
        `Parse this care voice log from ${cleanCaregiver} for ${cleanBabyName}: "${cleanTranscript}". ` +
        `Return ONLY valid JSON with actionType ("feed_bottle"|"feed_breast"|"sleep"|"diaper"|"bath_massage"|"observation_note"|"maternal_meal"), ` +
        `title, amountMl, amountOz, durationMinutes, diaperType ("wet"|"dirty"|"both"), summaryText, spokenConfirmation.`;

      try {
        const response = await generateContentWithFallback(ai, {
          contents: prompt,
          config: { responseMimeType: "application/json" },
        });
        parsedResult = extractAndParseJson(response?.text || "", null);
      } catch {
        // Fallback parser below
      }
    }

    if (!parsedResult) {
      parsedResult = parseVoiceTranscriptDeterministic(cleanTranscript, cleanBabyName, cleanCaregiver);
    }

    return res.json({ parsed: parsedResult });
  } catch {
    return res.status(500).json({ error: "Failed to process voice log." });
  }
});

router.post("/api/omugwo/nourishment", requireAuth, omugwoRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      id: requestedId,
      mode = "log",
      recipeId = "",
      title = "",
      category = "Healing Soup",
      benefits = "",
      notes = "",
      availableIngredients = "",
      recoveryGoal = "Uterine healing & breast milk boost",
    } = req.body || {};

    if (mode === "generate_recipe") {
      const ai = getGenAI();
      if (!ai) {
        return res.status(503).json({ error: "AI nutritionist service is currently unavailable." });
      }

      const prompt =
        `Create 1 traditional African postpartum healing recipe using "${String(availableIngredients || "Yam, Catfish, Uziza").slice(0, 200)}" ` +
        `for goal "${String(recoveryGoal).slice(0, 120)}". ` +
        `Return ONLY valid JSON with title, traditionalName, category, prepTime, keyHerbs, healingBenefits, ingredients, instructions, recommendedTiming.`;

      const response = await generateContentWithFallback(ai, {
        contents: prompt,
        config: { responseMimeType: "application/json" },
      });

      const parsed = extractAndParseJson<Record<string, any>>(response?.text || "", null);
      if (!parsed?.title) {
        return res.status(500).json({ error: "Could not generate custom postpartum recipe." });
      }

      const newRecipe: PostpartumRecipe = {
        id: `omugwo-rec-${Date.now()}`,
        title: String(parsed.title).trim().slice(0, 120),
        traditionalName: String(parsed.traditionalName || parsed.title).trim().slice(0, 120),
        category: parsed.category || "Healing Soup",
        prepTime: String(parsed.prepTime || "25 mins").slice(0, 40),
        keyHerbs: Array.isArray(parsed.keyHerbs) ? parsed.keyHerbs.map(String) : ["Uziza", "Uda"],
        healingBenefits: String(parsed.healingBenefits || "").slice(0, 600),
        ingredients: Array.isArray(parsed.ingredients) ? parsed.ingredients.map(String) : [],
        instructions: Array.isArray(parsed.instructions) ? parsed.instructions.map(String) : [],
        recommendedTiming: String(parsed.recommendedTiming || "Serve warm").slice(0, 120),
      };

      liveStore.omugwo.customRecipes.unshift(newRecipe);
      savePersistentStore(liveStore);
      return res.json({ recipe: newRecipe, customRecipes: liveStore.omugwo.customRecipes });
    }

    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: "Recipe or nourishment title is required." });
    }

    const safeLogId =
      typeof requestedId === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(requestedId.trim())
        ? requestedId.trim()
        : `nourish-${Date.now()}`;
    const existingLog = liveStore.omugwo.nourishmentLogs.find(
      (l) => l.id === safeLogId && (l as { ownerUid?: string }).ownerUid === req.authUid
    );
    if (existingLog) {
      return res.json({
        entry: existingLog,
        nourishmentLogs: filterOwnedItems(liveStore.omugwo.nourishmentLogs, req.authUid),
      });
    }

    const entry: NourishmentLogEntry & { ownerUid?: string } = {
      id: safeLogId,
      ownerUid: req.authUid,
      recipeId: String(recipeId || `rec-${Date.now()}`).slice(0, 100),
      title: String(title).trim().slice(0, 160),
      category: String(category).trim().slice(0, 80),
      benefits: String(benefits).trim().slice(0, 400),
      loggedAt: new Date().toISOString(),
      notes: String(notes).trim().slice(0, 600),
    };

    liveStore.omugwo.nourishmentLogs.unshift(entry);
    savePersistentStore(liveStore);
    if (req.authUid) {
      mirrorDocToFirestore(
        `users/${encodeURIComponent(req.authUid)}/omugwo_logs`,
        entry.id,
        {
          id: entry.id,
          userId: req.authUid,
          title: entry.title,
          category: entry.category,
          benefits: entry.benefits,
          loggedAt: entry.loggedAt,
          notes: entry.notes,
        },
        extractBearerToken(req)
      );
    }
    return res.json({
      entry,
      nourishmentLogs: filterOwnedItems(liveStore.omugwo.nourishmentLogs, req.authUid),
    });
  } catch {
    return res.status(500).json({ error: "Failed to log maternal nourishment." });
  }
});

router.post("/api/omugwo/wisdom", requireAuth, omugwoRateLimiter, (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      authorName = "Family Member",
      authorRelation = "Family",
      category = "Blessing / Prayer",
      title,
      content,
      language = "English",
      audioDataUrl = "",
      durationSec = 0,
    } = req.body || {};

    if (!title || !String(title).trim() || !content || !String(content).trim()) {
      return res.status(400).json({ error: "Both a title and story text are required." });
    }

    const safeAudio = audioDataUrl && String(audioDataUrl).startsWith("data:audio/") ? String(audioDataUrl) : undefined;
    const entry: WisdomJournalEntry & { ownerUid?: string } = {
      id: `wisdom-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
      ownerUid: req.authUid,
      authorName: String(authorName).trim().slice(0, 80),
      authorRelation: String(authorRelation).trim().slice(0, 80),
      category,
      title: String(title).trim().slice(0, 160),
      content: String(content).trim().slice(0, 3000),
      language: String(language).trim().slice(0, 80),
      audioDataUrl: safeAudio,
      durationSec: Number(durationSec) || 0,
      createdAt: new Date().toISOString(),
    };

    liveStore.omugwo.wisdomEntries.unshift(entry);
    savePersistentStore(liveStore);
    return res.json({
      entry,
      wisdomEntries: filterOwnedItems(liveStore.omugwo.wisdomEntries, req.authUid),
    });
  } catch {
    return res.status(500).json({ error: "Failed to save Wisdom Journal entry." });
  }
});

router.post("/api/omugwo/capture", requireAuth, omugwoRateLimiter, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { imageDataUrl, caregiverName = "Caregiver", babyName = "Baby", customCaption = "" } = req.body || {};
    const parsedImage = typeof imageDataUrl === "string" ? parseDataUrlImage(imageDataUrl) : null;
    if (!parsedImage) {
      return res.status(400).json({ error: "A valid camera frame or photo is required." });
    }

    let caption = customCaption ? String(customCaption).trim().slice(0, 300) : "";
    let detectedMoment = `Candid bonding moment with ${caregiverName} & ${babyName}`;
    let aiConfidence = 94;

    const ai = getGenAI();
    if (ai) {
      try {
        const prompt =
          `Identify the bonding posture between ${String(caregiverName).slice(0, 60)} and ${String(babyName).slice(0, 60)} ` +
          `and write a warm 1-2 sentence keepsake caption. Return ONLY valid JSON with detectedMoment, caption, aiConfidence.`;

        const response = await generateContentWithFallback(ai, {
          contents: [
            {
              role: "user",
              parts: [{ inlineData: { mimeType: parsedImage.mimeType, data: parsedImage.base64Data } }, { text: prompt }],
            },
          ],
          config: { responseMimeType: "application/json" },
        });

        const parsed = extractAndParseJson<Record<string, any>>(response?.text || "", null);
        if (parsed) {
          if (parsed.detectedMoment) detectedMoment = String(parsed.detectedMoment).slice(0, 120);
          if (!caption && parsed.caption) caption = String(parsed.caption).slice(0, 300);
          if (parsed.aiConfidence) aiConfidence = Number(parsed.aiConfidence) || 95;
        }
      } catch {
        // Fallback caption below
      }
    }

    if (!caption) {
      caption = `Precious memory: ${caregiverName} gently soothing and watching over ${babyName}.`;
    }

    const safeImageUrl = sanitizeExternalUrl(imageDataUrl, true) || String(imageDataUrl);
    const capture: GenerationalCaptureEntry & { ownerUid?: string } = {
      id: `cap-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
      ownerUid: req.authUid,
      imageUrl: safeImageUrl,
      caption,
      detectedMoment,
      caregiverName: String(caregiverName).slice(0, 80),
      aiConfidence,
      createdAt: new Date().toISOString(),
    };

    liveStore.omugwo.generationalCaptures.unshift(capture);
    if (liveStore.omugwo.generationalCaptures.length > 200) {
      liveStore.omugwo.generationalCaptures = liveStore.omugwo.generationalCaptures.slice(0, 200);
    }
    savePersistentStore(liveStore);

    return res.json({
      capture,
      generationalCaptures: filterOwnedItems(liveStore.omugwo.generationalCaptures, req.authUid),
    });
  } catch {
    return res.status(500).json({ error: "Failed to save capture." });
  }
});

router.post("/api/omugwo/caregivers", requireAuth, omugwoRateLimiter, (req: Request, res: Response) => {
  try {
    const {
      name,
      title,
      ageGroup = "45 yrs",
      location,
      languages = ["English"],
      experienceYears = 5,
      availability = ["Daily", "Weekend"],
      dailyRateNGN = 15000,
      coreServices = [],
      certifications = [],
      bio = "",
    } = req.body || {};

    if (!name || !String(name).trim() || !location || !String(location).trim()) {
      return res.status(400).json({ error: "Caregiver full name and location are required." });
    }

    const newCaregiver: VettedCaregiver = {
      id: `cg-user-${Date.now()}`,
      name: String(name).trim().slice(0, 80),
      title: String(title || "Postpartum Caregiver").trim().slice(0, 120),
      ageGroup: String(ageGroup).trim().slice(0, 30),
      location: String(location).trim().slice(0, 100),
      languages: Array.isArray(languages)
        ? languages.map(String)
        : String(languages)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
      experienceYears: Number(experienceYears) || 5,
      rating: 5.0,
      reviewCount: 1,
      availability: Array.isArray(availability) && availability.length > 0 ? availability : ["Daily", "Weekend"],
      dailyRateNGN: Number(dailyRateNGN) || 15000,
      coreServices:
        Array.isArray(coreServices) && coreServices.length > 0
          ? coreServices.map(String)
          : ["Traditional Postpartum Recovery Meals", "Newborn Bathing & Soothing", "Rest Relief Support for Mom"],
      vettingStatus: {
        identityVerified: false,
        backgroundCheckCleared: false,
        healthVetting: {
          verifiedHealthStatus: false,
          lastScreenedDate: new Date().toISOString().split("T")[0],
        },
        certifications:
          Array.isArray(certifications) && certifications.length > 0
            ? certifications.map(String)
            : ["Self-Registered Caregiver Profile", "Postpartum Care Focus"],
      },
      bio: String(bio || "Postpartum caregiver supporting new mothers and infants with warm traditional care.").trim().slice(0, 600),
    };

    liveStore.omugwo.caregivers.unshift(newCaregiver);
    savePersistentStore(liveStore);
    return res.json({ caregiver: newCaregiver, caregivers: liveStore.omugwo.caregivers });
  } catch {
    return res.status(500).json({ error: "Failed to register caregiver profile." });
  }
});

export default router;
