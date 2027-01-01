import path from "node:path";
import type { NextConfig } from "next";

const compatDir = path.resolve(process.cwd(), "src/compat");
const convexSharedDir = path.resolve(process.cwd(), "src/convex-shared");

const nextConfig: NextConfig = {
  agentRules: false,
  images: { unoptimized: true },
  typescript: {
    // Allow rapid 1:1 port while Fase 4-5 backend endpoints use typed compat adapters
    ignoreBuildErrors: true,
  },
  experimental: {
    agentUpgrade: false,
  },
  turbopack: {
    resolveAlias: {
      "convex/react": "./src/compat/convex-react.tsx",
      "@convex-dev/auth/react": "./src/compat/convex-auth-react.tsx",
      "convex/server": "./src/compat/convex-server.ts",
      "convex/values": "./src/compat/convex-values.ts",
      "@/convex/_generated/api": "./src/compat/convex-api.ts",
      "@/convex/_generated/api.js": "./src/compat/convex-api.ts",
      "@/convex/_generated/dataModel": "./src/compat/convex-dataModel.ts",
      "@/convex/_generated/dataModel.d.ts": "./src/compat/convex-dataModel.ts",
    },
  },
  webpack: (config) => {
    config.resolve = config.resolve || {};
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      "convex/react": path.join(compatDir, "convex-react.tsx"),
      "@convex-dev/auth/react": path.join(compatDir, "convex-auth-react.tsx"),
      "convex/server": path.join(compatDir, "convex-server.ts"),
      "convex/values": path.join(compatDir, "convex-values.ts"),
      "@/convex/_generated/api.js": path.join(compatDir, "convex-api.ts"),
      "@/convex/_generated/api": path.join(compatDir, "convex-api.ts"),
      "@/convex/_generated/dataModel.d.ts": path.join(compatDir, "convex-dataModel.ts"),
      "@/convex/_generated/dataModel": path.join(compatDir, "convex-dataModel.ts"),
      "@/convex": convexSharedDir,
    };
    return config;
  },
};

export default nextConfig;
