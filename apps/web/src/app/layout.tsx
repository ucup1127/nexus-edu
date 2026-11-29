import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Newsreader } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "NEXUS-EDU — Personal AI Mentor & Career Compass",
  description:
    "Hybrid AI E-Learning, Adaptive SM-2 Scheduler, GitHub Auto-Grader, Portfolio Generator & 1–5 Year Future-Skill Radar.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${newsreader.variable} ${inter.variable} ${jetbrains.variable}`}
    >
      <body className="min-h-screen bg-obsidian font-sans text-parchment antialiased">
        {children}
      </body>
    </html>
  );
}
