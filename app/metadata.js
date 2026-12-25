const description = 'Write yourself a professional training program. Self-coached. No gym required.';

export const siteConfig = {
  name: 'Halteres',
  description,
  url: 'https://halteres.ai',
  ogImage: '/icon-512.png',
  logo: '/icon-512.png',
  links: {
    twitter: 'https://twitter.com/halteresai',
    github: 'https://github.com/halteresai',
  },
};

export const metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: 'Halteres', template: '%s | Halteres' },
  description,
  keywords: ['training program', 'workout planning', 'strength training', 'workout tracking'],
  creator: 'Halteres',
  icons: {
    icon: [{ url: '/icon.png', sizes: '32x32', type: 'image/png' }],
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    title: 'Halteres',
    description,
    siteName: 'Halteres',
    images: [{ url: siteConfig.ogImage, width: 512, height: 512, alt: 'Halteres' }],
  },
  twitter: {
    card: 'summary',
    title: 'Halteres',
    description,
    images: [siteConfig.ogImage],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
};
