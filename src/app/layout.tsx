import type { Metadata, Viewport } from "next";
import { Onest, Pixelify_Sans } from "next/font/google";
import { profile } from "@/data/portfolio";
import "./globals.css";

const pixel = Pixelify_Sans({ variable: "--font-pixel", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const body = Onest({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: `${profile.name} — ${profile.role}`,
  description: profile.intro,
  openGraph: {
    title: `${profile.name} — ${profile.role}`,
    description: profile.intro,
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#3f86df",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${pixel.variable} ${body.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
