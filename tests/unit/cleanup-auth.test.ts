import { describe, it, expect } from "vitest";
import { env } from "@/server/env";
import { isAuthorizedCronRequest, parseCleanupQueryParams } from "@/server/cleanup";

describe("Cleanup Auth & Query Param Unit Tests", () => {
  it("accepts exact Bearer CRON_SECRET and rejects empty, short, wrong, or malformed headers", () => {
    expect(
      isAuthorizedCronRequest(
        new Request("http://localhost:3000/api/cron/cleanup", {
          headers: { authorization: `Bearer ${env.CRON_SECRET}` },
        })
      )
    ).toBe(true);

    expect(
      isAuthorizedCronRequest(new Request("http://localhost:3000/api/cron/cleanup"))
    ).toBe(false);

    expect(
      isAuthorizedCronRequest(
        new Request("http://localhost:3000/api/cron/cleanup", {
          headers: { authorization: env.CRON_SECRET },
        })
      )
    ).toBe(false);

    expect(
      isAuthorizedCronRequest(
        new Request("http://localhost:3000/api/cron/cleanup", {
          headers: { authorization: "Bearer short" },
        })
      )
    ).toBe(false);

    const flipped =
      env.CRON_SECRET.slice(0, -1) + (env.CRON_SECRET.endsWith("x") ? "y" : "x");
    expect(
      isAuthorizedCronRequest(
        new Request("http://localhost:3000/api/cron/cleanup", {
          headers: { authorization: `Bearer ${flipped}` },
        })
      )
    ).toBe(false);
  });

  it("clamps batchSize and maxBatches and parses dryRun flags safely", () => {
    expect(parseCleanupQueryParams("http://localhost:3000/api/cron/cleanup")).toEqual({
      dryRun: false,
      batchSize: 100,
      maxBatches: 10,
    });

    expect(
      parseCleanupQueryParams(
        "http://localhost:3000/api/cron/cleanup?dryRun=true&batchSize=9999&maxBatches=500"
      )
    ).toEqual({
      dryRun: true,
      batchSize: 500,
      maxBatches: 100,
    });

    expect(
      parseCleanupQueryParams(
        "http://localhost:3000/api/cron/cleanup?dryRun=1&batchSize=-5&maxBatches=0"
      )
    ).toEqual({
      dryRun: true,
      batchSize: 100,
      maxBatches: 10,
    });
  });
});
