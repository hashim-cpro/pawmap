/** Read a design token for map paint (MapLibre needs a real colour value, not a CSS variable). */
export const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()
