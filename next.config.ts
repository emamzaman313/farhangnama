import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/assets/:path*",
          destination: "https://fable-cities.rawscollections.com/assets/:path*",
        },
      ],
    };
  },
};

export default nextConfig;
