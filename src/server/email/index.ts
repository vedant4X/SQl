import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { env } from "@/server/env";

export interface SentEmailRecord {
  id: string;
  to: string;
  from: string;
  subject: string;
  text: string;
  html: string;
  code: string;
  createdAt: string;
}

const mailDir = path.join(process.cwd(), ".mail");

/**
 * Sends a password reset email using the configured EMAIL_PROVIDER.
 * Section 3: EMAIL_PROVIDER=console in dev, file in test, resend in prod.
 * Mail and OTP codes are never printed in production.
 */
export async function sendPasswordResetEmail({
  to,
  code,
}: {
  to: string;
  code: string;
}): Promise<void> {
  const provider = env.EMAIL_PROVIDER;
  const from = env.EMAIL_FROM;
  const subject = "Your Quro Password Reset Code";
  const text = `Your Quro password reset code is: ${code}\n\nThis code will expire in 10 minutes. If you did not request a password reset, you can safely ignore this email.`;
  const html = `
    <div style="font-family: sans-serif; background-color: #1C1020; color: #F2F4F1; padding: 24px; border-radius: 8px;">
      <h2 style="color: #FFC928;">Quro Password Reset</h2>
      <p>Use the following 6-digit verification code to reset your password:</p>
      <div style="font-size: 28px; font-weight: bold; letter-spacing: 6px; padding: 12px; background: rgba(255, 201, 40, 0.1); border: 1px solid #FFC928; border-radius: 6px; text-align: center; color: #FFC928; width: fit-content;">
        ${code}
      </div>
      <p style="margin-top: 16px; font-size: 14px; opacity: 0.8;">
        This code is valid for 10 minutes and allows 5 attempts. If you did not request this, please disregard.
      </p>
    </div>
  `;

  if (provider === "console") {
    if (env.NODE_ENV !== "production") {
      console.log(`[EMAIL:CONSOLE] To: ${to} | Subject: ${subject} | Code: ${code}`);
    }
    return;
  }

  if (provider === "file") {
    if (!fs.existsSync(mailDir)) {
      fs.mkdirSync(mailDir, { recursive: true });
    }
    const record: SentEmailRecord = {
      id: crypto.randomUUID(),
      to,
      from,
      subject,
      text,
      html,
      code,
      createdAt: new Date().toISOString(),
    };
    const fileName = `${Date.now()}-${record.id}.json`;
    fs.writeFileSync(path.join(mailDir, fileName), JSON.stringify(record, null, 2), "utf8");
    return;
  }

  if (provider === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.EMAIL_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to,
        subject,
        text,
        html,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Resend API error (${res.status}): ${err}`);
    }
  }
}

/**
 * Test helper: retrieves the most recently saved email from .mail/
 */
export function getLastSentEmail(): SentEmailRecord | null {
  if (!fs.existsSync(mailDir)) return null;
  const files = fs.readdirSync(mailDir).filter((f) => f.endsWith(".json"));
  if (files.length === 0) return null;
  files.sort();
  const latestFile = files[files.length - 1];
  const content = fs.readFileSync(path.join(mailDir, latestFile), "utf8");
  return JSON.parse(content) as SentEmailRecord;
}

/**
 * Test helper: clears all emails in .mail/
 */
export function clearSentEmails(): void {
  if (!fs.existsSync(mailDir)) return;
  const files = fs.readdirSync(mailDir).filter((f) => f.endsWith(".json"));
  for (const f of files) {
    fs.unlinkSync(path.join(mailDir, f));
  }
}
