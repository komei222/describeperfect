import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',
  serverExternalPackages: ['@google/genai', '@google/generative-ai', 'firebase-admin', 'stripe'],
};

export default nextConfig;
