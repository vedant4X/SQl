/** @type {import('next').NextConfig} */
const nextConfig = {
  compiler: {
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error"] } : false,
  },
  outputFileTracingIncludes: {
    "/": ["./datasets/*/schema.sql"],
    "/api/datasets": ["./datasets/*/schema.sql"],
    "/api/**/*": ["./content/questions/**/*"],
    "/curriculum/**/*": ["./content/questions/**/*"],
    "/practice/**/*": ["./content/questions/**/*"],
    "/dashboard": ["./content/questions/**/*"],
    "/playground": ["./content/questions/**/*"],
  },
  outputFileTracingExcludes: {
    "/**/*": ["./datasets/**/hidden*.sql", "./datasets/**/sample.sql"],
  },
};

export default nextConfig;
