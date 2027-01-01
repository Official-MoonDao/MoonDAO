const fs = require('fs')
const path = require('path')
const nextTranslate = require('next-translate')
const withTM = require('next-transpile-modules')(['thirdweb', 'ox'])
const withBundleAnalyzer = require('@next/bundle-analyzer')({
  enabled: process.env.ANALYZE === 'true',
})

// Yarn 1 cannot hoist the viem version Privy pins, so each @privy-io package gets
// its own identical copy and all of them ship on every page. Map a nested copy to
// the one under react-auth, and only when the two versions match exactly.
const PRIVY_DIR = path.join(__dirname, 'node_modules', '@privy-io')
const PRIVY_SHARED_PACKAGES = ['viem', 'ox', 'abitype', '@noble/curves', '@scure/bip32', '@scure/bip39']

function privyDuplicatePackages() {
  const versionOf = (dir) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).version
    } catch {
      return undefined
    }
  }
  const duplicates = []
  for (const owner of ['are-addresses-equal', 'ethereum', 'js-sdk-core']) {
    for (const name of PRIVY_SHARED_PACKAGES) {
      const from = path.join(PRIVY_DIR, owner, 'node_modules', name)
      const to = path.join(PRIVY_DIR, 'react-auth', 'node_modules', name)
      const version = versionOf(from)
      if (version && version === versionOf(to)) {
        duplicates.push({ from: from + path.sep, to: to + path.sep })
      }
    }
  }
  return duplicates
}

const tablelandGateways = [
  process.env.NEXT_PUBLIC_TABLELAND_MAINNET_GATEWAY || 'https://tableland.moondao.com',
  process.env.NEXT_PUBLIC_TABLELAND_TESTNET_GATEWAY || 'https://tableland.moondao.com',
].join(' ')

const cspHeaderBase = `
    default-src 'self';
    script-src 'self' 'unsafe-eval' 'unsafe-inline' https://fonts.googleapis.com https://www.googletagmanager.com https://pay.google.com https://challenges.cloudflare.com https://*.lu.ma https://lu.ma https://*.luma.com https://luma.com https://connect.facebook.net https://js.stripe.com https://crypto-js.stripe.com;
    style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://*.lu.ma https://lu.ma https://*.luma.com https://luma.com;
    img-src 'self' blob: data: https://*.ipfscdn.io https://ipfs.io https://cdn.discordapp.com https://media.discordapp.net https://cdn.stamp.fyi https://cdn.shopify.com https://cryptologos.cc https://ipfs.cf-ipfs.com https://*.walletconnect.com https://unpkg.com ipfs://* https://gray-main-toad-36.mypinata.cloud  https://safe-transaction-assets.safe.global https://*.lu.ma https://lu.ma https://*.luma.com https://luma.com https://*.lumacdn.com https://images.lumacdn.com https://pbs.twimg.com https://img.youtube.com https://embed.filekitcdn.com https://api.filekitcdn.com https://image.mux.com https://www.facebook.com https://*.stripe.com https://b.stripecdn.com;
    media-src 'self' https://api.filekitcdn.com https://stream.mux.com;
    font-src 'self' https://fonts.gstatic.com https://*.lu.ma https://lu.ma https://*.luma.com https://luma.com;
    object-src 'none';
    base-uri 'self';
    form-action 'self';
    frame-ancestors 'none';
    connect-src 'self' blob: https://auth.privy.io https://*.privy.systems https://*.rpc.privy.systems wss://*.rpc.privy.systems https://*.moonpay.com https://*.meld.io https://*.stripe.com https://*.stripe.network https://*.thirdweb.com https://*.nance.app https://*.walletconnect.com wss://*.walletconnect.com https://www.walletlink.org wss://*.walletlink.org https://*.safe.global https://*.ipfscdn.io https://*.ensideas.com https://*.amazonaws.com https://apple.com https://google.com https://www.apple.com https://www.google.com https://pay.google.com https://*.snapshot.org ${tablelandGateways} https://*.coinbase.com https://*.cb-device-intelligence.com https://*.browser-intake-datadoghq.eu https://ipfs.io https://cloudflare-ipfs.com/* https://*.etherscan.io https://*.vimeo.com https://*.uniswap.org https://*.layerzero-scan.com https://docs.google.com https://*.layerzero-scan.com https://*.juicebox.money https://rpc2.base.org https://rpc2.arbitrum.org https://rpc2.sepolia.org https://rpc2.mainnet.org https://gray-main-toad-36.mypinata.cloud https://tan-collective-smelt-690.mypinata.cloud https://google-analytics.com https://*.google-analytics.com https://*.infura.io https://*.lu.ma https://lu.ma https://*.luma.com https://luma.com https://nance-ts-production.up.railway.app https://bendystraw.xyz https://*.bendystraw.xyz https://rpc.ankr.com https://cloudflare-eth.com https://ethereum.publicnode.com https://eth.llamarpc.com https://1rpc.io https://arb1.arbitrum.io https://mainnet.base.org https://rpc.sepolia.org https://sepolia.optimism.io https://www.facebook.com https://connect.facebook.net;
    frame-src 'self' https://*.youtube.com https://youtu.be/ https://*.privy.io https://*.privy.systems https://challenges.cloudflare.com https://*.moonpay.com https://*.meld.io https://*.stripe.com https://*.stripe.network https://*.moondao.com https://*.typeform.com https://*.snapshot.org https://*.coinbase.com https://*.cb-device-intelligence.com https://pay.google.com https://*.google.com https://moondao.ck.page https://moondao.kit.com https://*.vimeo.com https://docs.google.com https://gray-main-toad-36.mypinata.cloud https://tan-collective-smelt-690.mypinata.cloud https://*.lu.ma https://lu.ma https://*.luma.com https://luma.com;
    upgrade-insecure-requests;
    worker-src 'self' blob:;
`
// Omit upgrade-insecure-requests in dev - it can break client-side navigation on localhost
const cspHeader =
  process.env.NODE_ENV === 'development'
    ? cspHeaderBase
        .replace(/\s*upgrade-insecure-requests;\s*/, ' ')
        // Cursor's browser embeds the app. frame-ancestors 'none' blocks that
        // frame, and the embed keeps its loading spinner up.
        .replace(
          "frame-ancestors 'none';",
          "frame-ancestors * vscode-webview: cursor-rpc-devtools:;"
        )
    : cspHeaderBase

module.exports = withBundleAnalyzer(
  withTM(
    nextTranslate({
      reactStrictMode: true,
      swcMinify: true,
      env: {
        // Branch-aware GitHub blob links (capabilityLadder SPEC()). Vercel sets
        // VERCEL_GIT_COMMIT_REF at build time; production builds on main.
        NEXT_PUBLIC_DOCS_REF: process.env.VERCEL_GIT_COMMIT_REF || 'main',
      },
      compiler: {
        removeConsole: false,
      },
      experimental: {
        esmExternals: 'loose',
        // Standard builders have 8 GB. Next otherwise runs 4 static-page
        // workers, and on a cache miss that fills the machine and the build
        // is killed. Next also strips --max-old-space-size from the worker,
        // so the worker keeps Node's ~2 GB default. The parent is capped at
        // 4096 MB in package.json. One worker keeps 4096 + ~2048 under 8 GB.
        cpus: process.env.VERCEL ? 1 : 4,
        serverComponentsExternalPackages: ['thirdweb'],
        // vercel.json includeFiles is ignored for Next.js — only NFT / this
        // map can put Lato and the fallback OG cards into the serverless bundles.
        outputFileTracingIncludes: {
          '/api/og/job': [
            './lib/og/fonts/Lato-Regular.ttf',
            './public/metadata-image.png',
            './public/assets/MoonDAO-OG.png',
          ],
          // The feed lists Updates posts, which are read from disk at request time.
          '/api/updates/rss': ['./content/updates/**/*.md'],
          // /news and /updates revalidate hourly and re-read these posts.
          // Next 13 memos an include by its glob string, then reuses that
          // relative path for every page the key matches. Matching is a
          // substring: `/news` also hits `/api/newsletters`, and `/updates`
          // also hits `/updates/[slug]` and `/api/updates/rss`. Those routes
          // live in deeper output folders, so a shared path makes the deploy
          // look for content/updates above ui/. These keys match only the
          // two index pages, which share one output folder.
          '/news!(letters)': ['./content/updates/*.md'],
          '/updates!(/**)': ['./content/updates/*.md'],
          // The dashboard's feed lists them too, and sits in that same folder.
          '/dashboard': ['./content/updates/*.md'],
          '/api/og/listing': [
            './lib/og/fonts/Lato-Regular.ttf',
            './public/metadata-image.png',
            './public/assets/MoonDAO-OG.png',
          ],
          '/api/og/invite': [
            './lib/og/fonts/Lato-Regular.ttf',
            './public/metadata-image.png',
            './public/assets/MoonDAO-OG.png',
            './public/assets/NetworkHero.webp',
          ],
          '/api/og/touchdown': [
            './lib/og/fonts/Lato-Regular.ttf',
            './public/metadata-image.png',
            './public/assets/MoonDAO-OG.png',
            './public/touchdown/og.jpg',
            './public/touchdown/og-base.jpg',
          ],
          '/api/og/forecast': [
            './lib/og/fonts/Lato-Regular.ttf',
            './public/metadata-image.png',
            './public/assets/MoonDAO-OG.png',
            './public/touchdown/og-base.jpg',
            './public/touchdown/moondao-mark.png',
          ],
          '/api/og/catch': [
            './lib/og/fonts/Lato-Regular.ttf',
            './public/metadata-image.png',
            './public/assets/MoonDAO-OG.png',
            './public/catch/og.jpg',
            './public/catch/og-base.jpg',
          ],
          '/api/og/first-tracks': [
            './lib/og/fonts/Lato-Regular.ttf',
            './public/metadata-image.png',
            './public/assets/MoonDAO-OG.png',
            './public/first-tracks/og.jpg',
            './public/first-tracks/og-base.jpg',
          ],
          '/api/og/moonbase': [
            './lib/og/fonts/Lato-Regular.ttf',
            './public/metadata-image.png',
            './public/assets/MoonDAO-OG.png',
          ],
        },
        optimizePackageImports: [
          '@heroicons/react',
          'gsap',
          'react-globe.gl',
          'thirdweb',
          '@privy-io/react-auth',
          'ethers',
          'viem',
          'wagmi',
          'react-hot-toast',
          '@safe-global/safe-apps-sdk',
        ],
      },
      modularizeImports: {
        '@heroicons/react/24/outline': {
          transform: '@heroicons/react/24/outline/{{member}}',
        },
        '@heroicons/react/24/solid': {
          transform: '@heroicons/react/24/solid/{{member}}',
        },
        '@heroicons/react/20/solid': {
          transform: '@heroicons/react/20/solid/{{member}}',
        },
      },
      // GitHub Actions serves the build with `next start`, which never reads the
      // traces. Collecting them takes over a minute. Vercel needs them.
      outputFileTracing: process.env.GITHUB_ACTIONS !== 'true',
      // `yarn lint` is a required check in ci.yml, so builds don't repeat it.
      eslint: {
        ignoreDuringBuilds: true,
      },
      typescript: {
        tsconfigPath: './tsconfig.json',
        ignoreBuildErrors: true,
      },
      images: {
        domains: [
          'cdn.shopify.com',
          'cryptologos.cc',
          'gateway.ipfscdn.io',
          'ipfs.cf-ipfs.com',
          'ipfscdn.io',
          'b507f59d2508ebfb5e70996008095782.ipfscdn.io',
          'cdn.discordapp.com',
          'media.discordapp.net',
          'cdn.stamp.fyi',
          'ipfs.io',
          'gray-main-toad-36.mypinata.cloud',
          'tan-collective-smelt-690.mypinata.cloud',
          'safe-transaction-assets.safe.global',
          'test.com',
          'embed.filekitcdn.com',
          'functions-js.kit.com',
          'images.lumacdn.com',
          'pbs.twimg.com',
          'img.youtube.com',
        ],
        formats: ['image/avif', 'image/webp'],
      },
      // No `output: 'standalone'`. Vercel manages its own build output, and
      // standalone mode broke the deploy as soon as the app gained its first
      // getStaticPaths route (pages/docs/[...slug].tsx) — see
      // docs/DOCUMENTATION_EMBEDDING_VERIFICATION.md. Nothing consumes
      // .next/standalone: CI serves the app with `next start`, which does not
      // need it.
      poweredByHeader: false,
      // The docs catch-all lives at /documentation/* and is surfaced at /docs/*
      // through this rewrite, so every public URL stays /docs/...
      //
      // Why: a dynamic catch-all mounted directly at /docs/* fails the Vercel
      // deployment for this project, while the identical route under any other
      // prefix deploys fine. Verified across six deploys — see
      // docs/DOCUMENTATION_EMBEDDING_VERIFICATION.md. A rewrite keeps the URL
      // in the address bar, unlike a redirect.
      async rewrites() {
        return [
          {
            source: '/docs/:path*',
            destination: '/documentation/:path*',
          },
          // Built on request so it stays current; see pages/api/updates/rss.ts.
          {
            source: '/updates/rss.xml',
            destination: '/api/updates/rss',
          },
        ]
      },
      async headers() {
        return [
          {
            source: '/(.*)',
            headers: [
              {
                key: 'Content-Security-Policy',
                value: cspHeader.replace(/\n/g, ''),
              },
            ],
          },
          // Without these, browsers ask about every font and image again on each
          // visit. A replaced font needs a new file name to reach people who have
          // the old one. Images do get replaced under the same name, so they are
          // checked again in the background after an hour.
          // A pitch page's address is its key. A mistyped link never reaches the
          // page's own code, so the rule is set here for every address under it.
          {
            source: '/partnerships/for/:path*',
            headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
          },
          {
            source: '/fonts/:path*',
            headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
          },
          {
            source: '/:dir(assets|coins|icons|logos)/:path*',
            headers: [
              {
                key: 'Cache-Control',
                value: 'public, max-age=3600, stale-while-revalidate=604800',
              },
            ],
          },
          // The quarterly contribution reports (pages/contributions/[cycle])
          // carry contributor names and claims; keep them out of search
          // engines. `:path+` leaves /contributions itself (the submission
          // page) indexable.
          {
            source: '/contributions/:path+',
            headers: [
              {
                key: 'X-Robots-Tag',
                value: 'noindex',
              },
            ],
          },
        ]
      },
      async redirects() {
        return [
          {
            source: '/:path*',
            has: [
              {
                type: 'host',
                value: 'app.moondao.com',
              },
            ],
            destination: 'https://moondao.com/:path*',
            permanent: true,
          },
          // NOTE: there are deliberately no `/docs/*` redirects here. A redirect
          // whose source sits under /docs/* conflicts with the /docs/[...slug]
          // dynamic route and fails the Vercel deploy — the identical route
          // under a prefix with no redirects deploys fine. The legacy
          // pre-Quartz short paths (/docs/token, /docs/team, …) are served as
          // real pages via LEGACY_DOC_ALIASES in lib/docs/slug.ts, with the
          // canonical tag pointing at the primary slug. See
          // docs/DOCUMENTATION_EMBEDDING_VERIFICATION.md.
          // The updates section shipped briefly at /blog. Safe to redirect
          // because no dynamic route lives under /blog any more — a redirect
          // that overlaps a dynamic route's own prefix is what broke the
          // deploy for /docs (see the note above).
          {
            source: '/blog',
            destination: '/updates',
            permanent: true,
          },
          {
            source: '/blog/:slug',
            destination: '/updates/:slug',
            permanent: true,
          },
          {
            source: '/lunar-atlas',
            destination: '/moonbase',
            permanent: true,
          },
          {
            source: '/lunar-atlas/:path*',
            destination: '/moonbase/:path*',
            permanent: true,
          },
          {
            source: '/thank-you-explorer-almost-there',
            destination: '/almost-there',
            permanent: true,
          },
          {
            source: '/election',
            destination: '/elections/executive-lead-third-seat-2026',
            statusCode: 301,
          },
          // Shorthand for Moon Base Zero, landing on the shared next-landing race
          // (year 2050). 302, not 301, so browsers don't cache the target and
          // it can change again. While gated, the middleware sends visitors on
          // to /gate?next=... with the query string kept.
          {
            source: '/base',
            destination: '/moonbase?race=shared-next-landing&year=2050',
            statusCode: 302,
          },
          // The Starship Catch game lives at /starship; /catch was its working
          // address. 302 so the short path stays free to point elsewhere later.
          // Query strings (challenge links) carry over.
          {
            source: '/catch',
            destination: '/starship',
            statusCode: 302,
          },
          // The Lunar Rover: First Tracks game lives at /rover; /first-tracks was
          // its working address. Query strings (challenge links) carry over.
          {
            source: '/first-tracks',
            destination: '/rover',
            statusCode: 302,
          },
          // /touchdown used to 301 to the first Arbitrum DePrize race. It is
          // now the Touchdown game (pages/touchdown.tsx), which links on to
          // that race from its result screen.
          {
            source: '/twitter',
            destination: 'https://twitter.com/OfficialMoonDAO',
            permanent: true,
          },
          {
            source: '/instagram',
            destination: 'https://www.instagram.com/official_moondao/',
            permanent: true,
          },
          {
            source: '/discord',
            destination: 'https://discord.gg/CuRRCYYAm5',
            permanent: true,
          },
          {
            source: '/zero-g',
            destination: '/zero-gravity',
            permanent: true,
          },
          {
            source: '/zero-g-sweepstakes',
            destination: '/zero-gravity',
            permanent: true,
          },
          {
            source: '/zero-g-contest',
            destination: '/zero-gravity',
            permanent: true,
          },
          {
            source: '/es',
            destination: '/',
            permanent: true,
          },
          {
            source: '/zh-cn',
            destination: '/',
            permanent: true,
          },
          {
            source: '/zh-Hant',
            destination: '/',
            permanent: true,
          },
          {
            source: '/old-home-3',
            destination: '/',
            permanent: true,
          },
          {
            source: '/dude-perfect-second-astronaut-selection',
            destination: '/dude-perfect',
            permanent: true,
          },
          {
            source: '/follow-moondao',
            destination: '/linktree',
            permanent: true,
          },
          {
            source: '/waitlist',
            destination: '/join-us',
            permanent: true,
          },
          {
            source: '/eiman',
            destination: 'https://forms.gle/uHsbCFxX36UScLW27',
            permanent: true,
          },
          {
            source: '/submit-contribution',
            destination: '/contributions',
            permanent: true,
          },
          {
            source: '/contribute',
            destination: '/contributions',
            permanent: true,
          },
          {
            source: '/contribution',
            destination: '/contributions',
            permanent: true,
          },
          // Matchups have their own page, next to the submission form.
          {
            source: '/contribute-vote',
            destination: '/contributions/evaluate',
            permanent: false,
          },
          {
            source: '/citizens',
            destination: '/network?tab=citizens',
            permanent: true,
          },
          {
            source: '/propose',
            destination: '/proposals',
            permanent: true,
          },
          // The directory used to live on /join as tabs.
          {
            source: '/join',
            has: [{ type: 'query', key: 'tab', value: '(?<tab>citizens|teams|map)' }],
            destination: '/network?tab=:tab',
            permanent: true,
          },
          // Temporary so browsers don't cache it: /map was a page of its own.
          {
            source: '/map',
            destination: '/network?tab=map',
            permanent: false,
          },
          {
            source: '/teams',
            destination: '/network?tab=teams',
            permanent: true,
          },
          {
            source: '/project',
            destination: '/submit',
            permanent: true,
          },
          {
            source: '/submit',
            has: [
              {
                type: 'query',
                key: 'tag',
                value: 'contribution',
              },
            ],
            destination: '/contributions',
            permanent: true,
          },
          {
            source: '/submit',
            has: [
              {
                type: 'query',
                key: 'tag',
                value: 'report',
              },
            ],
            destination: '/final-reports',
            permanent: true,
          },
          {
            source: '/submit',
            has: [
              {
                type: 'query',
                key: 'tag',
                value: 'proposal',
              },
            ],
            destination: '/proposals',
            permanent: true,
          },
          {
            source: '/report',
            destination: '/final-reports',
            permanent: true,
          },
          {
            source: '/meet',
            destination: 'https://discord.com/channels/914720248140279868/917498630510878821',
            permanent: true,
          },
          {
            source: '/withdraw',
            destination: '/lock',
            permanent: true,
          },
          {
            source: '/launchpad',
            destination: '/launch',
            permanent: true,
          },
          {
            source: '/votes',
            destination: '/vote',
            permanent: true,
          },
          // Mission specific redirects
          {
            source: '/mission',
            destination: `/mission/4`,
            permanent: false,
          },
          {
            source: '/spacecamp',
            destination: '/mission/3',
            permanent: false,
          },
          {
            source: '/frank',
            destination: '/mission/4',
            permanent: false,
          },
          {
            source: '/overview-vote',
            destination: '/frank?tab=leaderboard',
            permanent: true,
          },
          {
            source: '/overview',
            destination: '/mission/4',
            permanent: false,
          },
          {
            source: '/overview-media',
            destination:
              'https://drive.google.com/drive/folders/1_Nwjqwq8oHfp0irBcBKyyRjL3KcGRqC5?usp=drive_link',
            permanent: false,
          },
          {
            source: '/events',
            destination: 'https://lu.ma/moondao',
            permanent: true,
          },
          // Citizen specific referral redirects
          {
            source: '/anthrofuturism',
            destination: '/citizen?referredBy=0x927e94c7d60a64daee73a0be2e2378e054bbcf1f',
            permanent: false,
          },
        ]
      },
      webpack: (config, { dev, isServer, webpack }) => {
        // Webpack keeps an infinite in-memory cache in production. On the
        // 8 GB Vercel builder that cache stays live while the static-page
        // worker is also running. Disk cache only, on Vercel.
        if (
          process.env.VERCEL &&
          config.cache &&
          typeof config.cache === 'object'
        ) {
          config.cache.maxMemoryGenerations = 0
        }

        if (!isServer) {
          config.resolve.fallback.fs = false
          config.resolve.fallback.tls = false
          config.resolve.fallback.net = false
          config.resolve.fallback.child_process = false

          const duplicates = privyDuplicatePackages()
          config.plugins.push(
            new webpack.NormalModuleReplacementPlugin(/[\\/]@privy-io[\\/]/, (result) => {
              const data = result.createData
              if (!data?.resource) return
              const match = duplicates.find(({ from }) => data.resource.startsWith(from))
              if (!match) return
              const move = (value) => value.split(match.from).join(match.to)
              data.resource = move(data.resource)
              data.request = move(data.request)
              data.userRequest = move(data.userRequest)
              data.context = path.dirname(data.resource)
            })
          )
        }

        // @privy-io/react-auth v3 ships optional connectors for features we
        // don't use (Solana wallets, Farcaster mini-apps). None of their peer
        // dependencies are installed, so alias them to empty modules. Stripe
        // Crypto Onramp (@stripe/crypto + @stripe/stripe-js) IS installed so
        // Privy's embedded card onramp works in the US and EU.
        config.resolve.alias = {
          ...config.resolve.alias,
          // Force every `@noble/hashes` import (including ones nested deep in
          // transitive deps like @base-org/account's bundled @noble/curves) to
          // resolve to the single hoisted 1.8.0 copy, which exports `anumber`
          // from `@noble/hashes/utils`. Yarn's hoisting differs across
          // platforms (Vercel/Linux vs local/macOS), so the `resolutions`
          // override in package.json isn't reliably applied to base-org's
          // nested copy — base-org pins @noble/hashes@1.4.0 (no `anumber` in
          // utils), which @noble/curves@1.9.1 then imports and fails to find.
          // Pinning at the bundler level makes resolution deterministic.
          '@noble/hashes': path.resolve(__dirname, 'node_modules/@noble/hashes'),
          '@farcaster/mini-app-solana': false,
          '@farcaster/miniapp-sdk': false,
          '@solana/wallet-adapter-react': false,
          '@solana/kit': false,
          '@solana-program/system': false,
          '@solana-program/token': false,
          '@solana-program/memo': false,
          '@stablelib/ed25519': false,
          '@stablelib/random': false,
        }

        // Optimize chunk splitting for better LCP and First Load JS.
        //
        // Browser build only. LCP and First Load JS are browser concerns, and
        // the server builds do not merely fail to benefit — splitting the Edge
        // bundle breaks it. The Edge runtime evaluates one self-contained ESM
        // module, so hoisting React/Next into a shared `framework` chunk emits
        // CommonJS that dies on first request with "exports is not defined",
        // taking every middleware-matched route with it.
        //
        // Production only. The dev server's manifest lists just the page file, so
        // a page that needs a new shared chunk never opens from a link.
        if (!isServer && !dev) {
          config.optimization = {
            ...config.optimization,
            splitChunks: {
              chunks: 'all',
              cacheGroups: {
                default: false,
                vendors: false,
                // Framework chunk - React/Next.js core (always needed, load sync)
                framework: {
                  test: /[\\/]node_modules[\\/](react|react-dom|scheduler|next)[\\/]/,
                  name: 'framework',
                  chunks: 'all',
                  priority: 50,
                  enforce: true,
                },
                // Web3 libraries - load async (only when wallet functionality needed)
                thirdweb: {
                  test: /[\\/]node_modules[\\/](thirdweb|@thirdweb)[\\/]/,
                  name: 'thirdweb',
                  chunks: 'async',
                  priority: 40,
                },
                // Privy has no group. A named one would put its rarely opened windows in
                // the file everyone signing in downloads, and more than double it. Its own
                // copy of viem stays out of here for the same reason.
                web3: {
                  test: /^(?!.*[\\/]@privy-io[\\/]).*[\\/]node_modules[\\/](viem|wagmi|@safe-global|ox)[\\/]/,
                  name: 'web3',
                  chunks: 'async',
                  priority: 40,
                },
                // One file for every page that uses ethers. Out of `web3`, so a wallet
                // connecting on a page without it fetches this and nothing else.
                ethers: {
                  test: /[\\/]node_modules[\\/](ethers|@ethersproject)[\\/]/,
                  name: 'ethers',
                  chunks: 'all',
                  priority: 45,
                },
                // Globe/Three.js - load async (heavy 3D library). Not gsap: tooltips use
                // it, so every page would fetch the 3D code along with it.
                globe: {
                  test: /[\\/]node_modules[\\/](react-globe\.gl|three)[\\/]/,
                  name: 'globe',
                  chunks: 'async',
                  priority: 40,
                },
                // Code that several pages use. `all` puts it in files the pages share,
                // so moving between them doesn't download it again. Smaller pieces
                // stay in each page: a request apiece would cost more than it saves.
                common: {
                  minChunks: 2,
                  minSize: 20000,
                  priority: 10,
                  reuseExistingChunk: true,
                  chunks: 'all',
                },
              },
            },
          }
        }

        return config
      },
    })
  )
)
