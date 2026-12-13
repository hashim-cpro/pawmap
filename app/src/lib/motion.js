// Thin, safe wrappers around the design system's PawMotion helpers
// (public/design/pawmap-motion.js). Every call is a no-op if it isn't loaded.

const pm = () => (typeof window !== 'undefined' ? window.PawMotion : undefined)

export const motion = {
  toast: (msg) => pm()?.toast?.(msg),
  celebrate: (msg) => pm()?.celebrate?.(msg),
  confetti: () => pm()?.confetti?.(),
  burst: (x, y) => pm()?.burst?.(x, y),
  shake: (el) => el && pm()?.shake?.(el),
  bump: (el) => el && pm()?.bump?.(el),
  countTo: (el, n) => el && pm()?.countTo?.(el, n),
  pinDrop: (el) => el && pm()?.pinDrop?.(el),
  loading: (el, on) => el && pm()?.loading?.(el, on),
  splashHide: () => pm()?.splash?.hide?.(),
  theme: () => pm()?.theme?.() ?? (document.documentElement.dataset.theme === 'night' ? 'night' : 'day'),
  setTheme: (t) => pm()?.setTheme?.(t),
}
