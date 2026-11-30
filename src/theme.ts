// Design tokens: the same brand as the website's landing page: navy #002060, blue #1565C0, gold #FFC329 on a pale #F5F8FC ground.
// `navy` and `amber`/`amberLight` are kept as names because many places use them. Prefer `primary`, `accent`, `gold` and `warning` in new code.
export const COLORS = {
  primary: '#002060',      // web --primary
  primaryDark: '#001338',  // pressed / on-light text emphasis
  primarySoft: '#EAF1FC',  // tinted background for selected rows and chips
  accent: '#1565C0',       // the lighter blue of the logo gradient, for small accents
  navy: '#002060',         // legacy name: now the primary blue
  navyLight: '#EAF1FC',    // legacy name: now the soft tint
  amber: '#D97706',        // warnings and "needs attention"
  amberLight: '#1565C0',   // legacy name: now the accent blue
  warning: '#D97706',
  ink: '#17243B',          // web --foreground
  subtle: '#52607A',       // web --muted-foreground
  faint: '#94A3B8',
  border: '#E1E8F4',       // web --border
  background: '#F5F8FC',   // web --background
  surface: '#FFFFFF',
  surfaceMuted: '#EEF3FB',
  success: '#059669',
  successBg: '#ECFDF5',
  danger: '#DC2626',
  dangerBg: '#FEF2F2',
  info: '#1565C0',
  infoBg: '#EAF1FC',
  violet: '#7C3AED',
  violetBg: '#F5F3FF',
  // the landing page's gold: the one main action on a screen, with navy writing on it
  gold: '#FFC329',
  goldInk: '#0A1633',
} as const;

// Font family names as registered by useFonts() in App.tsx: Manrope for headings and Inter for text, as on the website.
export const FONT = {
  display: 'Manrope_800ExtraBold',
  displaySemibold: 'Manrope_700Bold',
  heading: 'Inter_600SemiBold',
  body: 'Inter_500Medium',
  bodyRegular: 'Inter_400Regular',
} as const;

// The web uses a 0.5rem base radius with larger rounding on cards.
export const RADIUS = { sm: 6, md: 8, lg: 12, xl: 16, pill: 999 } as const;

export const SHADOW = {
  card: {
    shadowColor: '#0F172A', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06, shadowRadius: 6, elevation: 1,
  },
  raised: {
    shadowColor: '#0F172A', shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16, shadowRadius: 16, elevation: 6,
  },
} as const;
