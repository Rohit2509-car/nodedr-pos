import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { Providers } from './providers';
import { LANGUAGE_COOKIE, type Lang } from '@/lib/i18n';
import { themeInitScript } from '@/lib/theme';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'NodeDR POS — Retail Point of Sale',
  description: 'Fast offline-first retail POS, GST billing, inventory, loyalty & multi-branch hub.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const rawLang = cookieStore.get(LANGUAGE_COOKIE)?.value;
  const initialLang: Lang = rawLang === 'es' ? 'es' : 'en';

  return (
    <html lang={initialLang} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <Providers initialLang={initialLang}>{children}</Providers>
      </body>
    </html>
  );
}
