import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Keep admin build scoped to admin/ (don't pick parent lockfile/tailwind)
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
