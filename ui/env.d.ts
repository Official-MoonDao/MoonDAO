namespace NodeJS {
  interface ProcessEnv {
    NEXT_PUBLIC_ANNOUNCEMENTS_API_URL: string
    DISCORD_CLIENT_ID: string
    DISCORD_CLIENT_SECRET: string
    DISCORD_BOT_TOKEN: string
    NEXT_PUBLIC_VMOONEY_REQUIRED_STAKE: number
    NEXT_PUBLIC_CHAIN: string
    NEXT_PUBLIC_INFURA_URL: string
    TWITTER_CLIENT_ID: string
    TWITTER_CLIENT_SECRET: string
    OPENAI_API_KEY: string
    SHOPIFY_ACCESS_TOKEN: string
    FIREBASE_API_KEY: string
    FIREBASE_AUTH_DOMAIN: string
    FIREBASE_PROJECT_ID: string
    FIREBASE_MSG_SENDER_ID: string
    FIREBASE_APP_ID: string
    // Astronaut portraits. On Vercel the request's OIDC token is used when no key is set.
    AI_GATEWAY_API_KEY?: string
    VERCEL_OIDC_TOKEN?: string
    S3_UPLOAD_KEY: string
    S3_UPLOAD_SECRET: string
    S3_UPLOAD_BUCKET: string
    UPSTASH_REDIS_URL: string
    UPSTASH_REDIS_TOKEN: string
    CONTRIBUTIONS_SHEET_CSV_URL: string
    CONTRIBUTIONS_ARCHIVE_SHEET_ID: string
    CONTRIBUTIONS_ARCHIVE_CLIENT_EMAIL: string
    CONTRIBUTIONS_ARCHIVE_PRIVATE_KEY: string
    CRON_SECRET: string
    THIRDWEB_SECRET_KEY: string // server only — never NEXT_PUBLIC_
    // Moonbase / DePrize access gate. Both are server-side only — deliberately
    // NOT prefixed NEXT_PUBLIC_, so Next never inlines them into client code.
    // Set them in the deployment environment and in an untracked .env.local;
    // neither may ever be committed. See lib/gate/access.ts and
    // docs/ACCESS_GATE.md.
    MOONBASE_GATE_PASSWORD: string // what a person types into the form
    MOONBASE_GATE_TOKEN: string // random string that becomes the cookie
    // DePrize eligibility / compliance permit. Server-only — never NEXT_PUBLIC_.
    DEPRIZE_COMPLIANCE_SIGNER_KEY?: string
    DEPRIZE_PERMIT_TTL_SECONDS?: string
    DEPRIZE_ELIGIBILITY_BYPASS?: string
    DEPRIZE_SANCTIONS_EXTRA_ADDRESSES?: string
    DEPRIZE_INSIDER_WALLETS?: string
    DEPRIZE_COMPLIANCE_WEBHOOK_URL?: string
    DEPRIZE_RECONCILE_START_BLOCK?: string
    IPINFO_TOKEN?: string
    IPAPI_KEY?: string
    CHAINALYSIS_API_KEY?: string
  }
}
