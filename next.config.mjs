/** @type {import('next').NextConfig} */
const nextConfig = {
  compiler: {
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error"] } : false,
  },
  outputFileTracingIncludes: {
    "/api/**/*": ["./content/**/*"],
    "/**/*": ["./content/**/*"],
  },
};

export default nextConfig;
