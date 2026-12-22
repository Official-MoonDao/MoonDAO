// Page Metadata
import { DEPLOYED_ORIGIN } from 'const/config'
import Head from 'next/head'
import { useRouter } from 'next/router'
import {
  DEFAULT_OG_IMAGE_PATH,
  SECTION_OG_IMAGE_SIZE,
  normalizeOgImageUrl,
  sectionOgImage,
} from '@/lib/utils/ogImage'

const defaultTitle = "MoonDAO: The Internet's Space Program"
const defaultDescription =
  'Join MoonDAO and be part of the future of space exploration. Learn more about our mission and how you can get involved.'

type WebsiteHeadProps = {
  title?: string
  secondaryTitle?: string
  description?: string
  image?: string
  keywords?: string
  author?: string
  robots?: string
  /**
   * Absolute canonical URL. Pass this when several routes serve the same
   * content (e.g. /faq and /docs/About/FAQ) so they don't compete in search.
   * Defaults to the current path.
   */
  canonical?: string
  /** Open Graph type. Defaults to `website`; long-form updates pass `article`. */
  ogType?: string
  /** Pixel size of `image` when it is a generated 1200×630 preview card. */
  imageWidth?: number
  imageHeight?: number
  /** MIME type of `image`, sent with its size. */
  imageType?: string
  children?: any
}

export default function WebsiteHead({
  title = defaultTitle,
  secondaryTitle,
  description = defaultDescription,
  image,
  keywords,
  author = 'MoonDAO',
  robots = 'index, follow',
  canonical,
  ogType = 'website',
  imageWidth,
  imageHeight,
  imageType = 'image/png',
  children,
}: WebsiteHeadProps) {
  const router = useRouter()
  const canonicalUrl = canonical || `${DEPLOYED_ORIGIN}${router.asPath}`
  // A page's own image wins; otherwise fall back to its section's card
  // (e.g. every /deprize/* race), then the site-wide default.
  const sectionImage = image ? undefined : sectionOgImage(router.pathname)
  const ogImage = normalizeOgImageUrl(image || sectionImage || DEFAULT_OG_IMAGE_PATH)
  if (sectionImage) {
    imageWidth = SECTION_OG_IMAGE_SIZE.width
    imageHeight = SECTION_OG_IMAGE_SIZE.height
  }

  const truncatedDescription =
    description.length > 160 ? description.substring(0, 160) + '...' : description

  const fullTitle = `${title} | ${secondaryTitle || 'MoonDAO'}`

  const defaultKeywords =
    "MoonDAO, Nasa, space, space exploration, lunar settlement, the internet's space program, decentralized space program"

  return (
    <Head>
      <title key="meta-title">{fullTitle}</title>
      <link rel="icon" href="/favicon.ico" key="link-favicon" />
      <meta name="viewport" content="width=device-width, initial-scale=1" key="meta-viewport" />
      <meta charSet="utf-8" key="charSet" />
      <meta name="description" content={truncatedDescription} key="meta-desc" />
      <meta name="author" content={author} key="meta-author" />
      <meta name="robots" content={robots} key="meta-robots" />

      <meta
        name="keywords"
        content={`${keywords ? `${keywords}, ${defaultKeywords}` : defaultKeywords}`}
        key="meta-keywords"
      />

      {canonicalUrl && <link rel="canonical" href={canonicalUrl} key="link-canonical" />}

      {/* Open Graph / Facebook */}
      <meta
        property="og:title"
        content={`${title} | ${secondaryTitle || "MoonDAO: The Internet's Space Program"}`}
        key="meta-ogtitle"
      />
      <meta property="og:description" content={truncatedDescription} key="meta-ogdesc" />
      <meta property="og:image" content={ogImage} key="meta-ogimage" />
      <meta property="og:image:alt" content={title} key="meta-ogimagealt" />
      {imageWidth ? (
        <meta property="og:image:width" content={String(imageWidth)} key="meta-ogimagewidth" />
      ) : null}
      {imageHeight ? (
        <meta property="og:image:height" content={String(imageHeight)} key="meta-ogimageheight" />
      ) : null}
      {imageWidth && imageHeight ? (
        <meta property="og:image:type" content={imageType} key="meta-ogimagetype" />
      ) : null}
      <meta property="og:type" content={ogType} key="meta-ogweb" />
      <meta property="og:url" content={canonicalUrl || 'https://moondao.com/'} key="meta-ogurl" />
      <meta property="og:site_name" content="MoonDAO" key="meta-ogsitename" />
      <meta property="og:locale" content="en_US" key="meta-oglocale" />

      {/* Twitter */}
      <meta
        name="twitter:title"
        content={`${title} | ${secondaryTitle || "MoonDAO: The Internet's Space Program"}`}
        key="meta-twtitle"
      />
      <meta name="twitter:description" content={truncatedDescription} key="meta-twdesc" />
      <meta name="twitter:image" content={ogImage} key="meta-twimage" />
      <meta name="twitter:image:alt" content={title} key="meta-twimagealt" />
      <meta name="twitter:card" content="summary_large_image" key="meta-twcard" />
      <meta name="twitter:site" content="@OfficialMoonDAO" key="meta-twsite" />
      <meta name="twitter:creator" content="@OfficialMoonDAO" key="meta-twcreator" />

      {/* Additional SEO enhancements */}
      <meta name="theme-color" content="#090D21" key="meta-theme" />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" key="link-apple" />

      {children}
    </Head>
  )
}
