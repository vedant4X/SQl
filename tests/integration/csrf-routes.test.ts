import { describe, it, expect } from "vitest";
import type { NextRequest } from "next/server";
import { env } from "@/server/env";
import { POST as registerHandler } from "@/app/api/auth/register/route";
import { POST as loginHandler } from "@/app/api/auth/login/route";
import { POST as logoutHandler } from "@/app/api/auth/logout/route";
import { POST as forgotHandler } from "@/app/api/auth/forgot/route";
import { POST as resetHandler } from "@/app/api/auth/reset/route";
import { POST as mergeGuestHandler } from "@/app/api/auth/merge-guest/route";
import { POST as runHandler } from "@/app/api/questions/[slug]/run/route";
import { POST as submitHandler } from "@/app/api/questions/[slug]/submit/route";
import { PUT as draftPutHandler } from "@/app/api/questions/[slug]/draft/route";
import { POST as hintHandler } from "@/app/api/questions/[slug]/hints/[n]/route";
import { POST as solutionHandler } from "@/app/api/questions/[slug]/solution/route";
import { POST as savePostHandler, DELETE as saveDeleteHandler } from "@/app/api/questions/[slug]/save/route";
import { POST as previewHandler } from "@/app/api/questions/[slug]/preview/route";
import { PATCH as settingsPatchHandler } from "@/app/api/settings/route";
import { POST as pgProvisionHandler } from "@/app/api/playground/provision/route";
import { POST as pgRunHandler } from "@/app/api/playground/run/route";
import { POST as pgResetHandler } from "@/app/api/playground/reset/route";
import { PUT as pgDraftPutHandler } from "@/app/api/playground/draft/route";
import { DELETE as adminPgDeleteHandler } from "@/app/api/admin/playgrounds/[id]/route";

function asNext(req: Request): NextRequest {
  return req as unknown as NextRequest;
}

describe("CSRF Enforcement Across All State-Changing Routes", () => {
  const slugParams = { params: Promise.resolve({ slug: "select-all-departments" }) };
  const hintParams = { params: Promise.resolve({ slug: "select-all-departments", n: "1" }) };
  const adminPgParams = { params: Promise.resolve({ id: "00000000-0000-0000-0000-000000000001" }) };

  const routes: Array<{ name: string; invoke: (req: Request) => Promise<Response>; method?: string }> = [
    { name: "POST /api/auth/register", invoke: (r) => registerHandler(r) },
    { name: "POST /api/auth/login", invoke: (r) => loginHandler(r) },
    { name: "POST /api/auth/logout", invoke: (r) => logoutHandler(r) },
    { name: "POST /api/auth/forgot", invoke: (r) => forgotHandler(r) },
    { name: "POST /api/auth/reset", invoke: (r) => resetHandler(r) },
    { name: "POST /api/auth/merge-guest", invoke: (r) => mergeGuestHandler(r) },
    { name: "POST /api/questions/[slug]/run", invoke: (r) => runHandler(r, slugParams) },
    { name: "POST /api/questions/[slug]/submit", invoke: (r) => submitHandler(r, slugParams) },
    { name: "PUT /api/questions/[slug]/draft", invoke: (r) => draftPutHandler(r, slugParams), method: "PUT" },
    { name: "POST /api/questions/[slug]/hints/[n]", invoke: (r) => hintHandler(r, hintParams) },
    { name: "POST /api/questions/[slug]/solution", invoke: (r) => solutionHandler(r, slugParams) },
    { name: "POST /api/questions/[slug]/save", invoke: (r) => savePostHandler(r, slugParams) },
    { name: "DELETE /api/questions/[slug]/save", invoke: (r) => saveDeleteHandler(r, slugParams), method: "DELETE" },
    { name: "POST /api/questions/[slug]/preview", invoke: (r) => previewHandler(asNext(r), slugParams) },
    { name: "PATCH /api/settings", invoke: (r) => settingsPatchHandler(r), method: "PATCH" },
    { name: "POST /api/playground/provision", invoke: (r) => pgProvisionHandler(r) },
    { name: "POST /api/playground/run", invoke: (r) => pgRunHandler(r) },
    { name: "POST /api/playground/reset", invoke: (r) => pgResetHandler(r) },
    { name: "PUT /api/playground/draft", invoke: (r) => pgDraftPutHandler(r), method: "PUT" },
    { name: "DELETE /api/admin/playgrounds/[id]", invoke: (r) => adminPgDeleteHandler(r, adminPgParams), method: "DELETE" },
  ];

  it("rejects mismatched Origin with 403 on every state-changing route", async () => {
    for (const route of routes) {
      const req = new Request(`${env.APP_BASE_URL}/api/test`, {
        method: route.method || "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://evil.example.com",
        },
        body: JSON.stringify({}),
      });
      const res = await route.invoke(req);
      expect(res.status, `${route.name} should reject evil origin`).toBe(403);
    }
  });

  it("rejects missing Origin and Referer with 403 on every state-changing route", async () => {
    for (const route of routes) {
      const req = new Request(`${env.APP_BASE_URL}/api/test`, {
        method: route.method || "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({}),
      });
      const res = await route.invoke(req);
      expect(res.status, `${route.name} should reject missing origin/referer`).toBe(403);
    }
  });

  it("rejects non-JSON Content-Type with 403 on every state-changing route", async () => {
    for (const route of routes) {
      const req = new Request(`${env.APP_BASE_URL}/api/test`, {
        method: route.method || "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          origin: env.APP_BASE_URL,
        },
        body: "a=1",
      });
      const res = await route.invoke(req);
      expect(res.status, `${route.name} should reject form content-type`).toBe(403);
    }
  });
});
