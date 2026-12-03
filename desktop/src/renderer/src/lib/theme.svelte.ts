/** Theme choice: follow the system, or force a concrete theme. Persisted in the renderer only. */

/**
 * The themes that actually paint. The `rocket-*` themes carry a photograph behind the UI, and the
 * gradient themes (indigo-hour through snow-country) a textured colour ramp.
 */
export type ThemeName =
  | 'light'
  | 'dark'
  | 'rocket-night'
  | 'rocket-daylight'
  | 'violet'
  | 'nord'
  | 'dracula'
  | 'gruvbox'
  | 'solarized'
  | 'rose-dawn'
  | 'indigo-hour'
  | 'cedar-smoke'
  | 'moon-haze'
  | 'moss-light'
  | 'kelp-forest'
  | 'fuji-morning'
  | 'low-tide'
  | 'snow-country'
export type ThemeChoice = 'system' | ThemeName

const NAMES: ThemeName[] = [
  'light',
  'dark',
  'rocket-night',
  'rocket-daylight',
  'violet',
  'nord',
  'dracula',
  'gruvbox',
  'solarized',
  'rose-dawn',
  'indigo-hour',
  'cedar-smoke',
  'moon-haze',
  'moss-light',
  'kelp-forest',
  'fuji-morning',
  'low-tide',
  'snow-country'
]

/** The palette's theme targets, with the name each shows. */
export const THEMES: { name: ThemeName; label: string }[] = NAMES.map((name) => ({
  name,
  label: {
    light: 'Light',
    dark: 'Dark',
    'rocket-night': 'Rocket Night',
    'rocket-daylight': 'Rocket Daylight',
    violet: 'Violet',
    nord: 'Nord',
    dracula: 'Dracula',
    gruvbox: 'Gruvbox',
    solarized: 'Solarized Light',
    'rose-dawn': 'Rosé Dawn',
    'indigo-hour': 'Indigo Hour',
    'cedar-smoke': 'Cedar Smoke',
    'moon-haze': 'Moon Haze',
    'moss-light': 'Moss Light',
    'kelp-forest': 'Kelp Forest',
    'fuji-morning': 'Fuji Morning',
    'low-tide': 'Low Tide',
    'snow-country': 'Snow Country'
  }[name]
}))

/** Light follows dark so the original dark-to-light flip still works on the first press. */
const CYCLE: ThemeName[] = [
  'dark',
  'light',
  'rocket-night',
  'rocket-daylight',
  'violet',
  'nord',
  'dracula',
  'gruvbox',
  'solarized',
  'rose-dawn',
  'indigo-hour',
  'cedar-smoke',
  'moon-haze',
  'moss-light',
  'kelp-forest',
  'fuji-morning',
  'low-tide',
  'snow-country'
]

/**
 * `preview` is a theme painted without being chosen: the theme picker sets it while a card is
 * hovered or focused, and nothing persists it. `resolved` is what is painted, preview included.
 */
export const theme = $state<{ choice: ThemeChoice; resolved: ThemeName; preview: ThemeName | null }>({
  choice: 'system',
  resolved: 'dark',
  preview: null
})

/**
 * Dark surfaces. rocket-daylight carries a photo but is light, so it is not listed; nor are the
 * light gradient themes (moss-light, fuji-morning, snow-country), whose ramps only darken toward
 * the foot of the window, under opaque-enough panels.
 */
const DARK: ThemeName[] = [
  'dark',
  'rocket-night',
  'violet',
  'nord',
  'dracula',
  'gruvbox',
  'indigo-hour',
  'cedar-smoke',
  'moon-haze',
  'kelp-forest',
  'low-tide'
]

/** Whether the resolved theme wants dark syntax colours. Ask this, never compare against 'dark'. */
export function isDark(): boolean {
  return DARK.includes(theme.resolved)
}

/** Whether a given theme is dark, for UI that lists themes rather than paints one. */
export function isDarkTheme(name: ThemeName): boolean {
  return DARK.includes(name)
}

/** Themes that paint a picture or a texture behind the panels rather than a flat colour. */
const TEXTURED: ThemeName[] = [
  'rocket-night',
  'rocket-daylight',
  'indigo-hour',
  'cedar-smoke',
  'moon-haze',
  'moss-light',
  'kelp-forest',
  'fuji-morning',
  'low-tide',
  'snow-country'
]

export function isTextured(name: ThemeName): boolean {
  return TEXTURED.includes(name)
}

const systemPreference = window.matchMedia('(prefers-color-scheme: light)')

/** The theme a choice paints right now; `system` follows the OS between light and dark. */
export function resolve(choice: ThemeChoice): ThemeName {
  if (choice === 'system') {
    return systemPreference.matches ? 'light' : 'dark'
  }
  return choice
}

/**
 * The opaque colour the native window wears behind each theme. The rocket themes paint a
 * translucent base over a photo, and the gradient themes over a colour ramp, so they name the
 * plain colour closest to what shows through at the top of the window.
 */
const WINDOW_COLOR: Record<ThemeName, string> = {
  light: '#f3f4f6',
  dark: '#0b0d10',
  'rocket-night': '#0b0d10',
  'rocket-daylight': '#f3f4f6',
  violet: '#1d1b2c',
  nord: '#2e3440',
  dracula: '#21222c',
  gruvbox: '#1d2021',
  solarized: '#eee8d5',
  'rose-dawn': '#f2e9e1',
  'indigo-hour': '#23284f',
  'cedar-smoke': '#1e1a17',
  'moon-haze': '#2a2f3c',
  'moss-light': '#dfe3d3',
  'kelp-forest': '#08130f',
  'fuji-morning': '#f4eae2',
  'low-tide': '#0a1a24',
  'snow-country': '#d6dadf'
}

export function applyTheme(): void {
  theme.resolved = theme.preview ?? resolve(theme.choice)
  document.documentElement.dataset.theme = theme.resolved
  // Native controls (a select's option list, scrollbars, date fields) follow color-scheme, not
  // the theme's variables: without it every dark theme opens light pop-ups.
  document.documentElement.style.colorScheme = isDark() ? 'dark' : 'light'
  // The shell remembers it, so the next launch opens in this colour instead of flashing dark.
  window.ping.setWindowBackground(WINDOW_COLOR[theme.resolved])
}

export function setTheme(choice: ThemeChoice): void {
  theme.choice = choice
  theme.preview = null
  try {
    localStorage.setItem('ping.theme', choice)
  } catch {
    // A locked-down profile just means the choice is not remembered.
  }
  applyTheme()
}

/**
 * Paints a theme without choosing it, or with null puts the chosen one back. Nothing is stored,
 * so a preview never outlives the window; the shell's window colour follows it all the same, so
 * a resize while previewing does not flash the old colour at the edges.
 */
export function previewTheme(name: ThemeName | null): void {
  if (theme.preview === name) {
    return
  }
  theme.preview = name
  applyTheme()
}

/** The theme one cycle step away, so the palette can name where it is about to go. */
export function nextTheme(): ThemeName {
  return CYCLE[(CYCLE.indexOf(theme.resolved) + 1) % CYCLE.length]
}

export function cycleTheme(): void {
  setTheme(nextTheme())
}

export function loadTheme(): void {
  let saved: string | null = null
  try {
    saved = localStorage.getItem('ping.theme')
  } catch {
    saved = null
  }
  theme.choice =
    saved === 'system' || (saved !== null && NAMES.includes(saved as ThemeName))
      ? (saved as ThemeChoice)
      : 'system'
  applyTheme()

  systemPreference.addEventListener('change', () => {
    if (theme.choice === 'system') {
      applyTheme()
    }
  })
}
