import { SITE_URL } from '@/lib/siteUrl'
import type { Metadata, Viewport } from 'next'
import { Big_Shoulders, Public_Sans } from 'next/font/google'
import './globals.css'
import Navigation from '@/components/Navigation'
import Footer from '@/components/Footer'
import BottomNav from '@/components/BottomNav'
import SignInModalHost from '@/components/auth/SignInModalHost'
import CollectionsSync from '@/components/CollectionsSync'

/** Self-hosted by next/font; globals.css maps these to --font-heading and --font-body. */
const bigShoulders = Big_Shoulders({
  subsets: ['latin'],
  variable: '--font-big-shoulders',
  display: 'swap',
})
const publicSans = Public_Sans({
  subsets: ['latin'],
  variable: '--font-public-sans',
  display: 'swap',
})

export const metadata: Metadata = {
  // Makes relative OG/Twitter image URLs absolute; crawlers reject relative ones.
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Gastronome: what every restaurant is known for',
    template: '%s · Gastronome',
  },
  description:
    'See what people actually order at a restaurant, what Google and Yelp think of it on one scale, and which awards it holds.',
  keywords:
    'restaurant ratings, restaurant reviews, Google rating, Yelp rating, Michelin stars, Infatuation, dining, food',
  authors: [{ name: 'Gastronome' }],
  appleWebApp: {
    capable: true,
    title: 'Gastronome',
    statusBarStyle: 'default',
  },
  openGraph: {
    title: 'Gastronome: what every restaurant is known for',
    description:
      'See what people actually order at a restaurant, what Google and Yelp think of it on one scale, and which awards it holds.',
    type: 'website',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Gastronome: what every restaurant is known for',
    description:
      'See what people actually order at a restaurant, what Google and Yelp think of it on one scale, and which awards it holds.',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#FFBF3F',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      className={`h-full antialiased scroll-smooth ${bigShoulders.variable} ${publicSans.variable}`}
    >
      <body
        className="min-h-screen flex flex-col"
      >
        {/* Skip-to-content link for keyboard users — visible only on focus.
            Without this, keyboard users Tab through the nav (5+ items) on
            every page load. WCAG 2.4.1. */}
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <Navigation />
        <main
          id="main-content"
          className="flex-1 pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0"
        >
          {children}
        </main>
        <Footer />
        <BottomNav />
        <SignInModalHost />
        <CollectionsSync />
      </body>
    </html>
  )
}
