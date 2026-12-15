import { HarmBlockThreshold, HarmCategory, Type } from "@google/genai";
import { getGenAI } from "./ai";

const BLOCKED_PHRASES = ["kill yourself", "kys", "suicide pact"];
const SPAM_PHRASES = ["buy followers", "free crypto", "guaranteed forex", "click here to win"];

function hasExcessiveRepeatedChars(text: string, limit = 15): boolean {
  let run = 1;
  for (let i = 1; i < text.length; i++) {
    if (text[i] === text[i - 1]) {
      run++;
      if (run >= limit) return true;
    } else {
      run = 1;
    }
  }
  return false;
}

function hasLoanWhatsappSpam(lower: string): boolean {
  return lower.includes("whatsapp +") && lower.includes("for loan");
}

export async function moderateCommunityContent(
  text: string,
  contentType: "post" | "reply" | "chat" | "profile" | "marketplace"
): Promise<{ allowed: boolean; category: string; reason: string; moderatedBy: "gemini" | "local" }> {
  const cleanText = String(text || "").trim();
  if (!cleanText) {
    return { allowed: false, category: "empty", reason: "Content cannot be empty.", moderatedBy: "local" };
  }

  const lower = cleanText.toLowerCase();
  if (BLOCKED_PHRASES.some((phrase) => lower.includes(phrase))) {
    return { allowed: false, category: "policy_violation", reason: "Self-harm or abusive language is not permitted.", moderatedBy: "local" };
  }
  if (SPAM_PHRASES.some((phrase) => lower.includes(phrase)) || hasLoanWhatsappSpam(lower)) {
    return { allowed: false, category: "policy_violation", reason: "Promotional spam or scam links are not permitted.", moderatedBy: "local" };
  }
  if (hasExcessiveRepeatedChars(cleanText, 15)) {
    return { allowed: false, category: "policy_violation", reason: "Excessive repeated character spam detected.", moderatedBy: "local" };
  }

  const ai = getGenAI();
  if (!ai) {
    return { allowed: true, category: "safe", reason: "Passed local safety checks.", moderatedBy: "local" };
  }

  try {
    const response = await Promise.race([
      ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Evaluate the following ${contentType} submitted to a public parenting and baby care community forum/chat:\n\n"""${cleanText.slice(0, 3000)}"""`,
        config: {
          systemInstruction:
            "You are a community safety moderator for a parenting and baby care app. " +
            "Block content ONLY if it contains: hate speech, harassment, bullying, profanity/slurs, sexually explicit material, spam/scams/phishing, self-harm, or dangerous infant medical harm (such as advising giving honey to infants under 12 months, giving adult drugs/bleach/alcohol to babies, or encouraging physical harm). " +
            "Allow normal parenting questions, medical symptom discussions, breastfeeding/diaper discussions, venting about exhaustion, and genuine caregiver listings. " +
            "Respond with JSON matching the schema.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              allowed: { type: Type.BOOLEAN, description: "True if safe for the parenting community, false if it must be blocked." },
              category: { type: Type.STRING, description: "One of: safe, harassment, hate_speech, explicit, spam, dangerous_advice, self_harm." },
              reason: { type: Type.STRING, description: "Short polite explanation if blocked, or 'Safe' if allowed." },
            },
            required: ["allowed", "category", "reason"],
          },
          safetySettings: [
            { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
            { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
            { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
            { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE },
          ],
        },
      }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Moderation timeout")), 4500)),
    ]);

    const blockReason = (response as any)?.promptFeedback?.blockReason;
    if (blockReason) {
      return {
        allowed: false,
        category: String(blockReason).toLowerCase(),
        reason: "This message was flagged by automated safety filters and cannot be published publicly.",
        moderatedBy: "gemini",
      };
    }

    if (response.text) {
      const parsed = JSON.parse(response.text) as { allowed?: boolean; category?: string; reason?: string };
      if (typeof parsed.allowed === "boolean") {
        return {
          allowed: parsed.allowed,
          category: parsed.category || (parsed.allowed ? "safe" : "policy_violation"),
          reason: parsed.reason || (parsed.allowed ? "Safe" : "Content violates community safety guidelines."),
          moderatedBy: "gemini",
        };
      }
    }
  } catch {
    // Fall back to local moderation checks when model moderation is unavailable
  }

  return { allowed: true, category: "safe", reason: "Passed safety checks.", moderatedBy: "local" };
}
