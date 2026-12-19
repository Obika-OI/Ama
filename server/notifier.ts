import { logger } from "./logger";
import { recordAdminAlert, type AdminAlertRecord } from "./store";

export interface EmailNotificationPayload {
  to: string | string[];
  subject: string;
  text: string;
}

export function isEmailConfigured(): boolean {
  return Boolean(
    String(process.env.RESEND_API_KEY || "").trim() &&
      String(process.env.EMAIL_FROM || "").trim()
  );
}

export async function sendTransactionalEmail(
  payload: EmailNotificationPayload
): Promise<{ sent: boolean; reason?: string }> {
  const apiKey = String(process.env.RESEND_API_KEY || "").trim();
  const from = String(process.env.EMAIL_FROM || "").trim();
  if (!apiKey || !from) {
    return { sent: false, reason: "email_not_configured" };
  }

  const recipients = (Array.isArray(payload.to) ? payload.to : [payload.to])
    .map((addr) => String(addr || "").trim())
    .filter((addr) => addr.includes("@"))
    .slice(0, 10);

  if (recipients.length === 0) {
    return { sent: false, reason: "no_valid_recipients" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: recipients,
        subject: String(payload.subject || "Ama Baby Notification").slice(0, 180),
        text: String(payload.text || "").slice(0, 4000),
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      logger.warn("notifier", "Transactional email provider returned non-2xx status", {
        status: res.status,
      });
      return { sent: false, reason: `http_${res.status}` };
    }
    return { sent: true };
  } catch (err) {
    logger.warn("notifier", "Failed to deliver transactional email", { error: err });
    return { sent: false, reason: "network_error" };
  } finally {
    clearTimeout(timer);
  }
}

export function notifyAdminEmailAsync(
  subject: string,
  text: string,
  options?: {
    category?: AdminAlertRecord["category"];
    severity?: AdminAlertRecord["severity"];
  }
): void {
  recordAdminAlert({
    category: options?.category || "support",
    severity: options?.severity || "info",
    title: subject.slice(0, 140),
    message: text.slice(0, 600),
  });

  const admins = String(process.env.SUPER_ADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.includes("@"));
  if (admins.length === 0 || !isEmailConfigured()) return;
  void sendTransactionalEmail({ to: admins, subject, text }).catch(() => {});
}
