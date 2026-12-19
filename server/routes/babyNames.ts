import crypto from "crypto";
import { Router, type Request, type Response } from "express";
import type { BabyNameEntry } from "../../src/constants/babyNamesData";
import { createRateLimiter, extractBearerToken, requireAuth } from "../auth";
import { extractAndParseJson, generateContentWithFallback, getGenAI } from "../ai";
import { firestoreRestDeleteDoc, firestoreRestPatchDoc } from "../firestoreRest";
import { liveStore, savePersistentStore } from "../store";

const nameRateLimiter = createRateLimiter({ maxRequests: 15, windowMs: 60_000, scope: "baby-names" });
const router = Router();

router.get("/api/baby-names", (_req: Request, res: Response) => {
  res.json({ names: liveStore.babyNames });
});

const VALID_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

router.post("/api/baby-names", requireAuth, nameRateLimiter, (req: Request, res: Response) => {
  try {
    const {
      id: requestedId,
      name,
      meaning,
      significance = "",
      gender = "Unisex",
      origin = "Global",
      language = "Universal",
      pronunciation = "",
      contributedBy = "Parent",
    } = req.body || {};

    if (!name || !String(name).trim() || !meaning || !String(meaning).trim()) {
      return res.status(400).json({ error: "Both Baby Name and its Meaning/Significance are required." });
    }

    const safeId =
      typeof requestedId === "string" && VALID_ID_PATTERN.test(requestedId.trim())
        ? requestedId.trim()
        : `bn-user-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`;

    const existingById = liveStore.babyNames.find((n) => n.id === safeId);
    if (existingById) {
      return res.json({ entry: existingById, names: liveStore.babyNames });
    }

    const cleanName = String(name).trim();
    const formattedName = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
    const existing = liveStore.babyNames.find(
      (n) => n.name.toLowerCase() === formattedName.toLowerCase() && n.language.toLowerCase() === String(language).trim().toLowerCase()
    );
    if (existing) {
      return res.status(409).json({
        error: `${formattedName} (${language}) is already in the Global Baby Name Database.`,
        entry: existing,
      });
    }

    const validGender: "Male" | "Female" | "Unisex" =
      gender === "Male" || gender === "Female" || gender === "Unisex" ? gender : "Unisex";

    const authReq = req as Request & { authUid?: string };
    const newEntry: BabyNameEntry & { authorId?: string } = {
      id: safeId,
      name: formattedName.slice(0, 80),
      meaning: String(meaning).trim().slice(0, 300),
      significance: String(significance || meaning).trim().slice(0, 600),
      gender: validGender,
      origin: String(origin || "Global").trim().slice(0, 80),
      language: String(language || "Universal").trim().slice(0, 80),
      pronunciation: String(pronunciation).trim().slice(0, 80),
      contributedBy: String(contributedBy || "Community Parent").trim().slice(0, 80),
      ...(authReq.authUid ? { authorId: authReq.authUid } : {}),
      createdAt: new Date().toISOString(),
    };

    liveStore.babyNames.unshift(newEntry);
    savePersistentStore(liveStore);

    const token = extractBearerToken(req);
    if (token && !token.startsWith("adm.") && authReq.authUid) {
      void firestoreRestPatchDoc(
        `baby_names/${encodeURIComponent(newEntry.id)}`,
        { ...newEntry, authorId: authReq.authUid, isPublic: true },
        token
      ).catch(() => {});
    }

    return res.json({ entry: newEntry, names: liveStore.babyNames });
  } catch {
    return res.status(500).json({ error: "Failed to add baby name." });
  }
});

router.put("/api/baby-names/:id", requireAuth, nameRateLimiter, (req: Request, res: Response) => {
  try {
    const id = String(req.params.id || "").trim();
    if (!VALID_ID_PATTERN.test(id)) {
      return res.status(400).json({ error: "Invalid baby name ID." });
    }
    const idx = liveStore.babyNames.findIndex((n) => n.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: "Baby name entry not found." });
    }
    const authReq = req as Request & { authUid?: string; isSuperAdmin?: boolean };
    const target = liveStore.babyNames[idx] as BabyNameEntry & { authorId?: string };
    if ((!target.authorId || target.authorId !== authReq.authUid) && !authReq.isSuperAdmin) {
      return res.status(403).json({ error: "Only the author or Super Admin can edit this name." });
    }

    const { meaning, significance, gender, origin, language, pronunciation, contributedBy } = req.body || {};
    if (typeof meaning === "string" && !meaning.trim()) {
      return res.status(400).json({ error: "Meaning cannot be empty." });
    }
    const validGender: "Male" | "Female" | "Unisex" =
      gender === "Male" || gender === "Female" || gender === "Unisex" ? gender : target.gender;

    const updated: BabyNameEntry & { authorId?: string } = {
      ...target,
      meaning: typeof meaning === "string" ? meaning.trim().slice(0, 300) : target.meaning,
      significance: typeof significance === "string" ? significance.trim().slice(0, 600) : target.significance,
      gender: validGender,
      origin: typeof origin === "string" && origin.trim() ? origin.trim().slice(0, 80) : target.origin,
      language: typeof language === "string" && language.trim() ? language.trim().slice(0, 80) : target.language,
      pronunciation: typeof pronunciation === "string" ? pronunciation.trim().slice(0, 80) : target.pronunciation,
      contributedBy:
        typeof contributedBy === "string" && contributedBy.trim()
          ? contributedBy.trim().slice(0, 80)
          : target.contributedBy,
    };

    liveStore.babyNames[idx] = updated;
    savePersistentStore(liveStore);

    const token = extractBearerToken(req);
    if (token && !token.startsWith("adm.") && updated.authorId) {
      void firestoreRestPatchDoc(
        `baby_names/${encodeURIComponent(updated.id)}`,
        { ...updated, isPublic: true },
        token
      ).catch(() => {});
    }

    return res.json({ entry: updated, names: liveStore.babyNames });
  } catch {
    return res.status(500).json({ error: "Failed to update baby name." });
  }
});

router.delete("/api/baby-names/:id", requireAuth, (req: Request, res: Response) => {
  const id = String(req.params.id || "").trim();
  if (!VALID_ID_PATTERN.test(id)) {
    return res.status(400).json({ error: "Invalid baby name ID." });
  }
  const idx = liveStore.babyNames.findIndex((n) => n.id === id);
  if (idx === -1) {
    return res.json({ success: true, names: liveStore.babyNames });
  }
  const authReq = req as Request & { authUid?: string; isSuperAdmin?: boolean };
  const target = liveStore.babyNames[idx] as BabyNameEntry & { authorId?: string };
  if ((!target.authorId || target.authorId !== authReq.authUid) && !authReq.isSuperAdmin) {
    return res.status(403).json({ error: "Only the author or Super Admin can delete this name." });
  }
  liveStore.babyNames.splice(idx, 1);
  savePersistentStore(liveStore);

  const token = extractBearerToken(req);
  if (token && !token.startsWith("adm.")) {
    void firestoreRestDeleteDoc(`baby_names/${encodeURIComponent(id)}`, token).catch(() => {});
  }

  return res.json({ success: true, names: liveStore.babyNames });
});

router.post("/api/baby-names/enrich", requireAuth, nameRateLimiter, async (req: Request, res: Response) => {
  try {
    const { name, origin = "", language = "" } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: "Please enter a name to look up its etymology." });
    }

    const ai = getGenAI();
    if (!ai) {
      return res.status(503).json({ error: "AI etymology lookup is unavailable." });
    }

    const prompt =
      `Provide authentic linguistic etymology, meaning, cultural significance, gender usage, origin region, primary language, ` +
      `and phonetic pronunciation for the baby name "${String(name).trim().slice(0, 60)}"` +
      `${origin ? ` (Origin: ${String(origin).slice(0, 60)})` : ""}` +
      `${language ? ` (Language: ${String(language).slice(0, 60)})` : ""}. ` +
      `Return ONLY valid JSON with keys name, meaning, significance, gender, origin, language, pronunciation.`;

    const response = await generateContentWithFallback(ai, {
      contents: prompt,
      config: { responseMimeType: "application/json" },
    });

    const parsed = extractAndParseJson(response?.text || "");
    if (!parsed || !parsed.meaning) {
      return res.status(500).json({ error: "Could not parse etymology details." });
    }

    return res.json({ enriched: parsed });
  } catch {
    return res.status(500).json({ error: "Failed to enrich baby name." });
  }
});

router.post("/api/baby-names/discover", requireAuth, nameRateLimiter, async (req: Request, res: Response) => {
  try {
    const { query = "", meaning = "", gender = "All", origin = "All", language = "All", startsWith = "", endsWith = "" } =
      req.body || {};

    const ai = getGenAI();
    if (!ai) {
      return res.status(503).json({ error: "AI discovery service unavailable." });
    }

    const criteriaParts: string[] = [];
    if (query) criteriaParts.push(`Keyword: "${String(query).slice(0, 80)}"`);
    if (meaning) criteriaParts.push(`Meaning: "${String(meaning).slice(0, 80)}"`);
    if (gender && gender !== "All") criteriaParts.push(`Gender: ${String(gender).slice(0, 20)}`);
    if (origin && origin !== "All") criteriaParts.push(`Origin: ${String(origin).slice(0, 60)}`);
    if (language && language !== "All") criteriaParts.push(`Language: ${String(language).slice(0, 60)}`);
    if (startsWith) criteriaParts.push(`Starts with: "${String(startsWith).slice(0, 20)}"`);
    if (endsWith) criteriaParts.push(`Ends with: "${String(endsWith).slice(0, 20)}"`);

    const prompt =
      `Find 6 authentic baby names matching: ${criteriaParts.length ? criteriaParts.join("; ") : "Diverse global baby names"}. ` +
      `Return ONLY a JSON array of objects with keys name, meaning, significance, gender, origin, language, pronunciation.`;

    const response = await generateContentWithFallback(ai, {
      contents: prompt,
      config: { responseMimeType: "application/json" },
    });

    const parsed = extractAndParseJson<any[]>(response?.text || "", []);
    const discovered: BabyNameEntry[] = [];

    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (!item?.name || !item?.meaning) continue;
        const cleanName = String(item.name).trim().slice(0, 80);
        const exists = liveStore.babyNames.find((n) => n.name.toLowerCase() === cleanName.toLowerCase());
        if (!exists) {
          const entry: BabyNameEntry = {
            id: `bn-disc-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`,
            name: cleanName,
            meaning: String(item.meaning).trim().slice(0, 300),
            significance: String(item.significance || item.meaning).trim().slice(0, 600),
            gender: item.gender === "Male" || item.gender === "Female" ? item.gender : "Unisex",
            origin: String(item.origin || "Global").trim().slice(0, 80),
            language: String(item.language || "Universal").trim().slice(0, 80),
            pronunciation: String(item.pronunciation || "").trim().slice(0, 80),
            createdAt: new Date().toISOString(),
          };
          liveStore.babyNames.push(entry);
          discovered.push(entry);
        } else {
          discovered.push(exists);
        }
      }
      if (discovered.length > 0) {
        savePersistentStore(liveStore);
      }
    }

    return res.json({ discovered, names: liveStore.babyNames });
  } catch {
    return res.status(500).json({ error: "Failed to discover baby names." });
  }
});

export default router;
