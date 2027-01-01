import Document, { Html, Head, Main, NextScript } from 'next/document'
import React from 'react'
import { buildPiiStripScript } from '@/lib/analytics/ga4'

class WebsiteDocument extends Document {
  render() {
    return (
      <Html>
        <Head>
          {/* Both are used above the fold on every page. */}
          {['BricolageGrotesque-Variable', 'InstrumentSans-Variable'].map((font) => (
            <link
              key={font}
              rel="preload"
              as="font"
              type="font/woff2"
              href={`/fonts/citizen-home/${font}.woff2`}
              crossOrigin="anonymous"
            />
          ))}

          <meta name="theme-color" content="#070b34" />
          <link rel="icon" href="/favicon.ico" />

          <script
            dangerouslySetInnerHTML={{
              __html: `globalThis.Browser = { T: () => {} };`,
            }}
          />
          <script
            dangerouslySetInnerHTML={{
              __html: `(function(){try{if(!window.__mdNativeHistory){window.__mdNativeHistory={pushState:history.pushState,replaceState:history.replaceState};}}catch(e){}})();${buildPiiStripScript()}`,
            }}
          />
          {/*
            Next injects body{display:none} (data-next-hide-fouc) until styles
            are ready + React hydrates, then removes it — this is what prevents a
            flash of unstyled (raw) HTML, especially in `next dev` where global
            CSS is injected by JS rather than a <link>. Do NOT reveal early: it
            shows raw HTML for seconds until Tailwind loads. Keep only a delayed
            safety net so a genuinely stalled hydration can't leave the page
            blank forever.
          */}
          <script
            dangerouslySetInnerHTML={{
              __html: `(function(){function r(){try{var l=document.querySelectorAll('style[data-next-hide-fouc]');for(var i=0;i<l.length;i++){var s=l[i];if(s&&s.parentNode)s.parentNode.removeChild(s);}if(document.body)document.body.style.display='';}catch(e){}}setTimeout(r,8000);})();`,
            }}
          />
        </Head>
        <body className="overflow-hidden relative">
          <Main />
          <NextScript />
        </body>
      </Html>
    )
  }
}

export default WebsiteDocument
