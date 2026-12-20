"use client";

import Script from "next/script";
import { useEffect } from "react";

declare global {
  interface Window {
    adsbygoogle?: Record<string, unknown>[];
  }
}

interface BlogAdSenseProps {
  slot?: string;
  className?: string;
}

const ADSENSE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_ADSENSE_ID?.trim() || "";

/**
 * Inyecta Google AdSense únicamente dentro de `app/(public)/blog/**`.
 */
export function BlogAdSense({ slot = "auto", className = "" }: BlogAdSenseProps) {
  useEffect(() => {
    if (!ADSENSE_CLIENT_ID) return;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      // Evita romper la renderización si AdSense es bloqueado por extensiones del navegador.
    }
  }, []);

  if (!ADSENSE_CLIENT_ID) {
    return null;
  }

  return (
    <aside
      aria-label="Espacio publicitario del blog"
      className={`my-8 mx-auto max-w-4xl px-4 ${className}`}
    >
      <Script
        id="blog-adsense-script"
        async
        strategy="afterInteractive"
        crossOrigin="anonymous"
        src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT_ID}`}
      />
      <div className="rounded-2xl border border-ink/10 bg-white/80 p-3 text-center shadow-sm">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-ink/40">
          Publicidad
        </p>
        <ins
          className="adsbygoogle block"
          style={{ display: "block" }}
          data-ad-client={ADSENSE_CLIENT_ID}
          data-ad-slot={slot}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
