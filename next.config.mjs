import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { wgslTurbopackRule } from "@vgpu/wgsl/next";

const questionContent = ["./content/questions/**/*", "./content/interview/**/*"];
const notesContent = ["./content/notes/**/*"];
const topicContent = [...notesContent, "./content/topic-notes/**/*"];

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    QURO_ENTRY_INTEGRITY: "sha256-" + createHash("sha256")
      .update(readFileSync(new URL("./public/quro-entry.js", import.meta.url)))
      .digest("base64"),
  },
  turbopack: { rules: { "*.wgsl": wgslTurbopackRule() } },
  webpack(config) {
    config.module.rules.push({ test: /\.wgsl$/, loader: "@vgpu/wgsl/loader-webpack" });
    return config;
  },
  compiler: {
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error"] } : false,
  },
  outputFileTracingIncludes: {
    "/": ["./datasets/*/schema.sql"],
    "/api/datasets": ["./datasets/*/schema.sql"],
    "/api/**/*": [...questionContent, ...notesContent],
    "/curriculum/**/*": ["./content/questions/**/*"],
    "/practice/**/*": [...questionContent, ...notesContent],
    "/dashboard": [...questionContent, ...notesContent],
    "/interview": [...questionContent, ...notesContent],
    "/notes": [...questionContent, ...topicContent],
    "/notes/**/*": [...questionContent, ...topicContent],
    "/playground": ["./content/questions/**/*"],
  },
  outputFileTracingExcludes: {
    "/**/*": ["./datasets/**/hidden*.sql", "./datasets/**/sample.sql"],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
          ...(process.env.NODE_ENV === "production"
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=63072000; includeSubDomains; preload",
                },
              ]
            : []),
        ],
      },
    ];
  },
};

export default nextConfig;
