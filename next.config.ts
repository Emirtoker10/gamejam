import type { NextConfig } from "next";

const https = process.env.APP_URL?.startsWith("https://");
const common = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ...(https ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];
const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Test derlemesi geliştirme sunucusunun çıktısını ezmesin
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["@node-rs/argon2", "sharp", "pg", "exceljs", "nodemailer", "@pdf-lib/fontkit"],
  outputFileTracingIncludes: { "/api/**": ["./node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf", "./node_modules/dejavu-fonts-ttf/ttf/DejaVuSerif-Bold.ttf"] },
  async headers() {
    return [
      { source: "/:path*", headers: common },
      // Oyun dosyaları kendi CSP'sini taşır; X-Frame-Options ve izin politikası yalnızca uygulama sayfalarında; dosyalar çerçeve kuralını kendi belirler.
      { source: "/((?!play/|api/files/).*)", headers: [
        { key: "X-Frame-Options", value: "DENY" }, { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
      ] },
    ];
  },
};
export default config;
