import { GoogleGenAI } from "@google/genai";

let aiClient: GoogleGenAI | null = null;

export function getGenAI(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

const MODEL_PENALTY_CACHE: Record<string, { consecutiveFailures: number; lastFailedTimestamp: number }> = {};

const MODEL_CASCADE = [
  "gemini-4-hydrogen",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.1-flash-lite",
  "gemini-3.7-flash",
  "gemini-3.6-flash",
  "gemini-3.8-flash",
  "gemini-flash-latest",
  "gemini-3.1-pro-preview",
  "gemini-flash-lite-latest",
  "gemini-3-flash-preview",
  "gemini-pro-latest",
];

function getPrioritizedModels(isSearchActive: boolean): string[] {
  const baseModels = isSearchActive
    ? ["gemini-3.5-flash", ...MODEL_CASCADE.filter((m) => m !== "gemini-3.5-flash")]
    : MODEL_CASCADE;

  const cutoff = Date.now() - 300_000;
  return [...baseModels].sort((a, b) => {
    const penaltyA = MODEL_PENALTY_CACHE[a] || { consecutiveFailures: 0, lastFailedTimestamp: 0 };
    const penaltyB = MODEL_PENALTY_CACHE[b] || { consecutiveFailures: 0, lastFailedTimestamp: 0 };
    const aPenalized = penaltyA.lastFailedTimestamp > cutoff;
    const bPenalized = penaltyB.lastFailedTimestamp > cutoff;

    if (aPenalized !== bPenalized) {
      return aPenalized ? 1 : -1;
    }
    return penaltyA.consecutiveFailures - penaltyB.consecutiveFailures;
  });
}

function buildModelConfig(model: string, config?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!config) return undefined;
  if (!model.startsWith("gemini-4-")) return config;
  const { temperature: _t, topP: _p, topK: _k, candidateCount: _c, ...cleanConfig } = config;
  return Object.keys(cleanConfig).length > 0 ? cleanConfig : undefined;
}

export async function generateContentWithFallback(
  ai: GoogleGenAI,
  options: {
    contents: any;
    config?: Record<string, any>;
  }
) {
  const isSearchActive = Boolean(options.config?.tools?.some((t: { googleSearch?: unknown }) => t.googleSearch));
  const models = getPrioritizedModels(isSearchActive);
  let lastError: unknown = null;

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: options.contents,
        config: buildModelConfig(model, options.config),
      });
      if (MODEL_PENALTY_CACHE[model]) {
        MODEL_PENALTY_CACHE[model].consecutiveFailures = 0;
      }
      return response;
    } catch (err: any) {
      lastError = err;
      const status = err?.status || err?.code || "";
      const msg = err?.message || String(err);
      const entry = MODEL_PENALTY_CACHE[model] || { consecutiveFailures: 0, lastFailedTimestamp: 0 };
      entry.consecutiveFailures += 1;
      entry.lastFailedTimestamp = Date.now();
      MODEL_PENALTY_CACHE[model] = entry;

      if (status === "RESOURCE_EXHAUSTED" || status === 429 || status === 503 || msg.includes("429") || msg.includes("503")) {
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    }
  }

  if (options.config?.tools) {
    const hadMapsTool = Boolean(options.config.tools.some((t: { googleMaps?: unknown }) => t.googleMaps));
    const simplifiedConfig: Record<string, any> = { ...options.config };
    delete simplifiedConfig.tools;
    delete simplifiedConfig.toolConfig;
    if (!hadMapsTool) {
      simplifiedConfig.responseMimeType = "application/json";
    }

    for (const model of models) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: options.contents,
          config: buildModelConfig(model, simplifiedConfig),
        });
        if (MODEL_PENALTY_CACHE[model]) {
          MODEL_PENALTY_CACHE[model].consecutiveFailures = 0;
        }
        return response;
      } catch (err) {
        lastError = err;
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("All Gemini models failed to generate content.");
}

function stripTrailingJsonCommas(input: string): string {
  let out = "";
  let i = 0;
  while (i < input.length) {
    if (input[i] === ",") {
      let j = i + 1;
      while (j < input.length && (input[j] === " " || input[j] === "\t" || input[j] === "\n" || input[j] === "\r")) {
        j++;
      }
      if (j < input.length && (input[j] === "}" || input[j] === "]")) {
        i++;
        continue;
      }
    }
    out += input[i];
    i++;
  }
  return out;
}

function stripCodeFences(raw: string): string {
  let cleaned = raw.trim();
  if (cleaned.startsWith("```")) {
    const firstNewline = cleaned.indexOf("\n");
    cleaned = firstNewline !== -1 ? cleaned.slice(firstNewline + 1) : cleaned.slice(3);
  }
  if (cleaned.endsWith("```")) {
    cleaned = cleaned.slice(0, -3);
  }
  return cleaned.trim();
}

export function extractAndParseJson<T = any>(rawText: string, fallback: T | null = null): T | null {
  if (!rawText || typeof rawText !== "string") return fallback;
  const cleaned = stripCodeFences(rawText);

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const firstBracket = cleaned.indexOf("[");

    let start = -1;
    let end = -1;
    if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
      start = firstBrace;
      end = cleaned.lastIndexOf("}");
    } else if (firstBracket !== -1) {
      start = firstBracket;
      end = cleaned.lastIndexOf("]");
    }

    if (start !== -1 && end > start) {
      const candidate = cleaned.slice(start, end + 1);
      try {
        return JSON.parse(candidate) as T;
      } catch {
        try {
          return JSON.parse(stripTrailingJsonCommas(candidate)) as T;
        } catch {
          return fallback;
        }
      }
    }
  }

  return fallback;
}
