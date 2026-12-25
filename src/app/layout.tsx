import type { Metadata } from "next";
import "./manrope.css";
import "./globals.css";

import { Footer } from "@/components/layout/footer";
import { Header } from "@/components/layout/header";
import { PublicFooter } from "@/components/layout/public-footer";
import { Providers } from "@/components/providers";
import { siteConfig } from "@/config/site";
import { getPublicMetadataEnv } from "@/lib/env";

const baseUrl = getPublicMetadataEnv().NEXT_PUBLIC_APP_URL;

export const metadata: Metadata = {
  title: { default: siteConfig.name, template: `%s — ${siteConfig.name}` },
  description: siteConfig.description,
  metadataBase: new URL(baseUrl),
  openGraph: {
    type: "website",
    locale: "ru_RU",
    url: baseUrl,
    title: siteConfig.name,
    description: siteConfig.description,
    siteName: siteConfig.name,
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.name,
    description: siteConfig.description,
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>): React.ReactElement {
  return (
    <html lang="ru" className="h-full antialiased">
      <body className="bg-background text-foreground flex min-h-full flex-col">
        <Providers>
          <Header />
          <main className="flex flex-1 flex-col">{children}</main>
          <PublicFooter>
            <Footer />
          </PublicFooter>
        </Providers>
      </body>
    </html>
  );
}
