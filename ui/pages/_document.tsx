import Document, { Html, Head, Main, NextScript } from 'next/document'
import React from 'react'
import { buildPiiStripScript } from '@/lib/analytics/ga4'

class WebsiteDocument extends Document {
  render() {
    return (
      <Html>
        <Head>
          {/* Preload critical fonts to prevent FOUT */}
          <link
            rel="preload"
            href="/fonts/Lato-Regular.woff2"
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
          {/* Archivo at the expanded width. Google serves that face as family "Archivo" with
              font-stretch: expanded. Linked here because an @import in globals.css holds back
              first paint until two stylesheets have loaded one after the other. */}
          <link
            rel="stylesheet"
            href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@125,600;125,700;125,800&display=swap"
          />

          <meta name="theme-color" content="#54c3ff" />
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
