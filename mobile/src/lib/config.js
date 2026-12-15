// Build-time settings from .env (EXPO_PUBLIC_* are inlined by Metro).
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
export const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID
export const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
/** The deployed web app, for share links and receipts that people open in a browser. */
export const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || 'https://pawmap.app').replace(/\/$/, '')
export const webUrl = (path) => `${WEB_URL}${path.startsWith('/') ? path : `/${path}`}`
