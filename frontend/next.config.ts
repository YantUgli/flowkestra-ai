import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep repo clean from auto-generated AGENTS.md (blocked by repo CI/hooks).
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
};

export default nextConfig;
