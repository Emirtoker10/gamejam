import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Toaster } from "@/components/client/form";
import "./globals.css";

export const metadata: Metadata = { title: { default: "Kırk Sekiz | BAÜN Oyun Kampı ve Game Jam", template: "%s | Kırk Sekiz" }, description: "Balıkesir Üniversitesi oyun geliştirme kampları ve Game Jam yarışmaları." };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("tema")?.value;
  return <html lang="tr" data-theme={theme === "dark" || theme === "light" ? theme : undefined} suppressHydrationWarning><body>{children}<Toaster /></body></html>;
}
