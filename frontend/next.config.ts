import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    const cacheHeaders = [
      {
        key: "Cache-Control",
        value: "public, max-age=31536000, immutable",
      },
    ];
    return [
      { source: "/hairstyles/:path*", headers: cacheHeaders },
      { source: "/beards/:path*", headers: cacheHeaders },
    ];
  },
};

export default nextConfig;
