import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  sendPasswordResetEmail,
  getLastSentEmail,
  clearSentEmails,
} from "@/server/email";
import * as envModule from "@/server/env";

describe("Email Service Unit Tests (Section 3 & 6)", () => {
  beforeEach(() => {
    clearSentEmails();
  });

  afterEach(() => {
    clearSentEmails();
  });

  it("writes email to .mail/ folder in file mode and records correct code", async () => {
    const originalProvider = envModule.env.EMAIL_PROVIDER;
    (envModule.env as { EMAIL_PROVIDER: string }).EMAIL_PROVIDER = "file";

    try {
      await sendPasswordResetEmail({
        to: "learner@example.com",
        code: "847291",
      });

      const email = getLastSentEmail();
      expect(email).not.toBeNull();
      expect(email?.to).toBe("learner@example.com");
      expect(email?.code).toBe("847291");
      expect(email?.text).toContain("847291");
    } finally {
      (envModule.env as { EMAIL_PROVIDER: string }).EMAIL_PROVIDER = originalProvider;
    }
  });
});
