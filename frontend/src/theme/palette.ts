// SATU-SATUNYA tempat warna didefinisikan. Format: OKLCH.
// Disinkronkan dengan nilai efektif index.css (Fase 1b).
// Nilai default Tailwind v4 dipakai untuk langkah terang yang tidak di-override index.css.
// Pemetaan: neutral=slate, accent=emerald, warning=amber, danger=rose, info=blue.

const WHITE = 'oklch(1 0 0)';
const soft = (c: string, pct: number) => `color-mix(in oklch, ${c} ${pct}%, transparent)`;

export const ramps = {
  light: {
    neutral: { // slate (Tailwind v4 default)
      50:  'oklch(0.984 0.003 247.858)',
      100: 'oklch(0.968 0.007 247.896)',
      200: 'oklch(0.929 0.013 255.508)',
      300: 'oklch(0.869 0.022 252.894)',
      400: 'oklch(0.704 0.04 256.788)',
      500: 'oklch(0.554 0.046 257.417)',
      600: 'oklch(0.446 0.043 257.281)',
      700: 'oklch(0.372 0.044 257.287)',
      800: 'oklch(0.279 0.041 260.031)',
      900: 'oklch(0.208 0.042 265.755)',
      950: 'oklch(0.129 0.042 264.695)',
    },
    accent: { // sage-emerald (dari @theme index.css)
      50:  'oklch(0.971 0.007 164.94)',  // #f1f7f4
      100: 'oklch(0.927 0.019 162.913)', // #dcebe3
      200: 'oklch(0.854 0.037 163.086)', // #bad7c8
      300: 'oklch(0.776 0.061 162.871)', // #93c3ab
      400: 'oklch(0.704 0.082 164.116)', // #6db092
      500: 'oklch(0.611 0.088 163.789)', // #4c9475
      600: 'oklch(0.523 0.085 163.577)', // #33795c
      700: 'oklch(0.444 0.071 163.93)',  // #286049
      800: 'oklch(0.383 0.059 164.776)', // #204d3b
      900: 'oklch(0.326 0.047 166.809)', // #193c2f
      950: 'oklch(0.285 0.037 169.74)',  // #153027
    },
    warning: { // amber (Tailwind v4 default)
      50:  'oklch(0.987 0.022 95.277)',
      100: 'oklch(0.962 0.059 95.617)',
      200: 'oklch(0.924 0.12 95.746)',
      300: 'oklch(0.879 0.169 91.605)',
      400: 'oklch(0.828 0.189 84.429)',
      500: 'oklch(0.769 0.188 70.08)',
      600: 'oklch(0.666 0.179 58.318)',
      700: 'oklch(0.555 0.163 48.998)',
      800: 'oklch(0.473 0.137 46.201)',
      900: 'oklch(0.414 0.112 45.904)',
      950: 'oklch(0.279 0.077 45.635)',
    },
    danger: { // rose (Tailwind v4 default)
      50:  'oklch(0.969 0.015 12.422)',
      100: 'oklch(0.941 0.03 12.58)',
      200: 'oklch(0.892 0.058 10.001)',
      300: 'oklch(0.81 0.117 11.638)',
      400: 'oklch(0.712 0.194 13.428)',
      500: 'oklch(0.645 0.246 16.439)',
      600: 'oklch(0.586 0.253 17.585)',
      700: 'oklch(0.514 0.222 16.935)',
      800: 'oklch(0.455 0.188 13.697)',
      900: 'oklch(0.41 0.159 10.272)',
      950: 'oklch(0.271 0.105 12.094)',
    },
    info: { // blue (Tailwind v4 default)
      50:  'oklch(0.97 0.014 254.604)',
      100: 'oklch(0.932 0.032 255.585)',
      200: 'oklch(0.882 0.059 254.128)',
      300: 'oklch(0.809 0.105 251.813)',
      400: 'oklch(0.707 0.165 254.624)',
      500: 'oklch(0.623 0.214 259.815)',
      600: 'oklch(0.546 0.245 262.881)',
      700: 'oklch(0.488 0.243 264.376)',
      800: 'oklch(0.424 0.199 265.638)',
      900: 'oklch(0.379 0.146 265.522)',
      950: 'oklch(0.282 0.091 267.935)',
    },
  },
  // Hanya langkah yang BERBEDA dari light (dari override .dark index.css)
  dark: {
    neutral: { // Slate Charcoal (tanpa override 500 — tetap mewarisi light)
      50:  'oklch(0.954 0.008 253.854)', // #ecf0f5
      100: 'oklch(0.932 0.011 256.697)', // #e4e9f0
      200: 'oklch(0.901 0.014 254.611)', // #d8dfe8
      300: 'oklch(0.857 0.021 254.928)', // #c7d1de
      400: 'oklch(0.775 0.03 256.505)',  // #aab7c9
      600: 'oklch(0.451 0.041 261.731)', // #49566d
      700: 'oklch(0.37 0.036 261.232)',  // #354053
      800: 'oklch(0.308 0.029 262.819)', // #28303f
      900: 'oklch(0.275 0.024 261.121)', // #212834
      950: 'oklch(0.23 0.019 262.111)',  // #181d26
    },
    accent: {
      400: 'oklch(0.76 0.077 163.721)',  // #83c1a4
      950: 'oklch(0.306 0.034 168.197)', // #1d352c
    },
    warning: {
      300: 'oklch(0.865 0.093 88.982)',  // #ebd08b
      400: 'oklch(0.812 0.117 86)',      // #e3bc63
      950: 'oklch(0.295 0.027 78.404)',  // #342b1d
    },
    danger: {
      300: 'oklch(0.818 0.082 10.382)',  // #f3aeb7
      400: 'oklch(0.782 0.103 11.393)',  // #f29ca7
      950: 'oklch(0.288 0.032 356.646)', // #38242b
    },
    info: {
      400: 'oklch(0.768 0.096 253.711)', // #88b7f0
      950: 'oklch(0.303 0.043 258.293)', // #212f44
    },
  },
} as const;

const { neutral: ln, accent: la, warning: lw, danger: ld } = ramps.light;
const { neutral: dn, accent: da, warning: dw, danger: dd } = ramps.dark;

// Basis alpha netral yang dipakai ulang di beberapa token gelap
const DARK_BORDER_BASE = 'oklch(0.711 0.035 256.788)'; // #94a3b8

export const roles = {
  light: {
    // 60% — permukaan dominan & kanvas (warm ivory / stone halus)
    'bg-page':                'oklch(0.964 0.007 82)',      // #f5f3ee
    'bg-canvas':              'oklch(0.934 0.011 80)',      // #ede8e1 (warna dasar body)
    'surface-card':           'oklch(0.988 0.005 82)',      // #fdfbf7

    // 30% — struktur, elevasi, teks, border (warm stone seragam)
    'surface-inset':          'oklch(0.971 0.006 82)',      // #f7f5f1
    'elevated':               'oklch(0.992 0.004 82)',      // #fefcf9
    'control':                'oklch(0.992 0.004 82)',      // bg-card dark:bg-elevated
    'track':                  'oklch(0.952 0.008 82)',      // #f2efe9
    'track-strong':           'oklch(0.916 0.012 80)',      // #e7e3db
    'pill-active':            'oklch(0.992 0.004 82)',      // #fefcf9
    'dropdown':               'oklch(0.992 0.004 82)',      // #fefcf9
    'modal':                  'oklch(0.992 0.004 82)',      // #fefcf9
    'modal-elevated':         'oklch(0.974 0.006 82)',      // #f8f6f2
    'toast':                  'oklch(0.992 0.004 82)',      // #fefcf9
    'hover':                  'oklch(0.952 0.008 82)',      // #f2efe9
    'active':                 'oklch(0.916 0.012 80)',      // #e7e3db
    'input':                  'oklch(0.992 0.004 82)',      // #fefcf9
    'code':                   'oklch(0.22 0.012 68)',       // #1e1a15

    // Pola permukaan bersama (Fase 2E-1)
    'surface-nested':         'oklch(0.988 0.005 82)',      // bg-card (di dalam modal sub)
    'modal-header-bg':        'oklch(0.228 0.012 68)',      // #201b17
    'modal-header-border':    'oklch(0.305 0.014 68)',      // warm charcoal border
    'on-modal-header':        'oklch(0.992 0.004 82)',      // #fefcf9
    'header-chip-bg':         'oklch(1 0 0 / 0.1)',         // bg-white/10
    'header-chip-border':     'oklch(1 0 0 / 0.2)',         // border-white/20
    'header-chip-fg':         'oklch(0.916 0.01 80)',       // warm light label
    'header-icon-border':     'oklch(1 0 0 / 0.15)',        // border-white/15
    'header-icon-fg':         'oklch(0.916 0.01 80)',       // warm light icon
    'code-bg':                'oklch(0.17 0.01 68)',        // deep warm charcoal
    'code-fg':                la[400],                      // text-emerald-400
    'code-border':            'oklch(0.295 0.013 68)',      // warm border
    'logo-tile-bg':           'oklch(0.992 0.004 82)',      // #fefcf9
    'logo-tile-border':       soft('oklch(0.905 0.013 78)', 90), // border-line/90

    'text-main':              'oklch(0.22 0.012 68)',       // #1e1a15 (16.75:1 di kartu)
    'text-sub':               'oklch(0.418 0.014 70)',      // #524b44 (8.26:1 di kartu)
    'text-muted':             'oklch(0.495 0.013 72)',      // #67615a (5.93:1 di kartu)
    'fg-label':               'oklch(0.365 0.014 68)',      // #443d37 (10.31:1 di kartu)
    'text-inverse':           'oklch(0.992 0.004 82)',      // #fefcf9
    'inverse':                'oklch(0.228 0.012 68)',      // #201b17 (pasangan terbalik: badge kuantitas, Button contrast)
    'on-inverse':             'oklch(0.992 0.004 82)',      // #fefcf9
    'text-white-soft':        'oklch(0.992 0.004 82)',      // netral hangat di terang
    'placeholder-muted':      'oklch(0.495 0.013 72)',      // #67615a

    'border':                 'oklch(0.905 0.013 78)',      // #e4dfd6 (alias default)
    'border-subtle':          'oklch(0.946 0.008 80)',      // #f0ede7
    'border-default':         'oklch(0.905 0.013 78)',      // #e4dfd6
    'border-strong':          'oklch(0.842 0.018 76)',      // #d2cabf

    // Tombol primer (ink — tidak dipakai)
    'ink':                    'oklch(0.22 0.012 68)',       // tidak dipakai
    'on-ink':                 'oklch(0.992 0.004 82)',      // tidak dipakai

    // CTA primer (persis Button primary, Tabs pill dark, SlidingTabs pill)
    'cta':                    'oklch(0.228 0.012 68)',      // #201b17
    'cta-hover':              'oklch(0.295 0.014 68)',      // #312b25
    'on-cta':                 'oklch(0.992 0.004 82)',      // #fefcf9

    // Tombol sekunder / outline / ghost
    'btn-secondary-bg':       'oklch(0.916 0.01 80)',       // #e7e3dc
    'btn-secondary-hover':    'oklch(0.865 0.013 78)',      // #d7d2c9
    'btn-secondary-fg':       'oklch(0.275 0.013 68)',      // #2c2721
    'btn-outline-bg':         'oklch(0.992 0.004 82)',      // #fefcf9
    'btn-outline-hover':      'oklch(0.952 0.008 82)',      // #f2efe9
    'btn-ghost-hover':        'oklch(0.952 0.008 82)',      // #f2efe9

    // Scrollbar
    'scrollbar-track':        'oklch(0.952 0.008 82)',      // #f2efe9
    'scrollbar-thumb':        'oklch(0.848 0.014 78)',      // #d2ccc3

    // 10% — aksen utama (sage-emerald)
    'accent':                 la[500],                      // #4c9475
    'accent-strong':          la[600],                      // #33795c (penanda/border, bukan teks gelap)
    'accent-text':            la[700],                      // emerald-700 (7.10:1 di kartu hangat)
    'accent-solid':           la[600],                      // emerald-600 (checkbox/radio/switch/button)
    'accent-solid-hover':     la[700],                      // emerald-700
    'on-solid':               'oklch(0.992 0.004 82)',      // #fefcf9
    'accent-soft':            'oklch(0.965 0.009 160)',     // #eff5f1
    'on-accent':              'oklch(0.992 0.004 82)',

    // Isian status solid (Button rose-600, amber-700, cyan-700 & Radio error)
    'danger-solid':           ld[600],                      // rose-600
    'danger-solid-hover':     ld[700],                      // rose-700
    'warning-solid':          lw[700],                      // amber-700
    'warning-solid-hover':    lw[800],                      // amber-800
    'info-solid':             'oklch(0.52 0.105 223.128)',  // cyan-700 (Tailwind v4)
    'info-solid-hover':       'oklch(0.45 0.085 224.283)',  // cyan-800 (Tailwind v4)

    // Status semantik (di luar skema 60-30-10)
    'success-bg':             'oklch(0.965 0.009 160)',     // #eff5f1
    'success-fg':             la[700],                      // #286049
    'success-hover':          la[100],                      // #dcebe3
    'success-border':         la[200],                      // #bad7c8

    'warning-bg':             'oklch(0.981 0.022 92)',      // #fef9e9
    'warning-fg':             'oklch(0.517 0.131 51.042)',  // #a14d08
    'warning-hover':          'oklch(0.958 0.055 92)',      // soft warm amber hover
    'warning-border':         'oklch(0.92 0.105 90)',       // warm amber border

    'info-bg':                'oklch(0.976 0.015 198)',     // #ecfafb
    'info-fg':                'oklch(0.52 0.094 223.128)',  // #0e7490
    'info-hover':             'oklch(0.952 0.04 200)',      // soft info hover
    'info-border':            'oklch(0.912 0.07 202)',      // soft info border

    'danger-bg':              'oklch(0.968 0.014 20)',      // #fef1f0
    'danger-fg':              'oklch(0.505 0.19 27.518)',   // #b91c1c
    'danger-hover':           'oklch(0.934 0.03 20)',       // soft warm rose hover
    'danger-border':          'oklch(0.882 0.056 20)',      // soft warm rose border

    // Token validasi form
    'val-valid':              la[500],                      // #4c9475
    'val-valid-focus':        la[600],                      // #33795c
    'val-valid-glow':         la[600],                      // #33795c
    'val-invalid':            'oklch(0.635 0.156 14.818)',  // #d85c6c
    'val-invalid-focus':      'oklch(0.562 0.164 16.085)',  // #c24153

    // Bayangan, skeleton, stripe, scrim, recharts
    'shadow-rim':             'oklch(0.992 0.004 82)',
    'shadow-tone-1':          'oklch(0.25 0.018 68)',       // #282018 (bayangan hangat lembut)
    'shadow-tone-2':          'oklch(0.25 0.018 68)',       // #282018
    'stripe':                 'oklch(0.55 0.018 72 / 0.15)',
    'skeleton-base':          'oklch(0.912 0.011 80)',      // #e6e1da
    'skeleton-shine':         'oklch(0.995 0.004 82 / 0.78)',
    'scrim':                  'oklch(0.22 0.016 68 / 0.46)',
    'recharts-grid':          soft('oklch(0.68 0.016 74)', 22),
    'recharts-tooltip-border':'oklch(0.905 0.013 78)',

    // Chart slots (seri kategori & arus barang)
    'chart-inflow':           'oklch(0.562 0.086 163.662)', // #3e8567
    'chart-outflow':          'oklch(0.623 0.092 237.609)', // #4c8fb8
    'text-inflow':            'oklch(0.52 0.086 163.662)',  // #31785b (WCAG AA >= 5.0:1 di kartu hangat)
    'text-outflow':           'oklch(0.525 0.092 237.609)', // #2d7299 (WCAG AA >= 5.0:1 di kartu hangat)
    'chart-axis':             'oklch(0.495 0.013 72)',      // #67615a
    'chart-slot-1':           'oklch(0.546 0.215 262.881)', // #2563eb
    'chart-slot-2':           'oklch(0.6 0.104 184.704)',   // #0d9488
    'chart-slot-3':           'oklch(0.541 0.247 293.009)', // #7c3aed
    'chart-slot-4':           'oklch(0.591 0.257 322.896)', // #c026d3
    'chart-slot-5':           'oklch(0.532 0.141 131.589)', // #4d7c0f
    'chart-slot-6':           'oklch(0.609 0.111 221.723)', // #0891b2
    'chart-slot-other':       'oklch(0.554 0.02 72)',       // warm muted slate
  },
  dark: {
    // 60% — permukaan dominan Slate Charcoal (Layer 0 -> Layer 1)
    'bg-page':                dn[950],                      // #181d26
    'bg-canvas':              dn[950],                      // #181d26
    'surface-card':           dn[900],                      // #212834

    // 30% — struktur & elevasi bertingkat (Layer 1.5 -> Layer 4+)
    'surface-inset':          'oklch(0.299 0.028 259.112)', // #252e3c
    'elevated':               dn[800],                      // #28303f
    'control':                dn[800],                      // bg-card dark:bg-elevated
    'track':                  dn[800],                      // bg-slate-100 / bg-hover dark:bg-elevated
    'track-strong':           dn[800],                      // bg-slate-200 dark:bg-elevated
    'pill-active':            'oklch(0.393 0.041 262.345)', // bg-white / bg-card dark:bg-modal-elevated
    'dropdown':               'oklch(0.335 0.033 260.912)', // #2d3748
    'modal':                  'oklch(0.358 0.036 261.214)', // #323d50
    'modal-elevated':         'oklch(0.393 0.041 262.345)', // #3a465c
    'toast':                  'oklch(0.385 0.039 261.465)', // #384459
    'hover':                  'oklch(0.355 0.034 262.038)', // #323c4e
    'active':                 'oklch(0.4 0.039 261.488)',   // #3c485d
    'input':                  'oklch(0.307 0.03 260.522)',  // #27303f
    'code':                   'oklch(0.25 0.022 257.282)',  // #1b222c

    // Pola permukaan bersama (Fase 2E-1)
    'surface-nested':         'oklch(0.299 0.028 259.112)', // dark:bg-inset (#252e3c)
    'modal-header-bg':        'oklch(0.299 0.028 259.112)', // dark:bg-inset (#252e3c)
    'modal-header-border':    soft(DARK_BORDER_BASE, 14),   // dark:border-line-subtle
    'on-modal-header':        WHITE,                        // text-white (tanpa dark:text-white)
    'header-chip-bg':         dn[800],                      // dark:bg-elevated (#28303f)
    'header-chip-border':     soft(DARK_BORDER_BASE, 22),   // dark:border-line
    'header-chip-fg':         dn[300],                      // dark:text-fg-sub (#c7d1de)
    'header-icon-border':     soft(DARK_BORDER_BASE, 22),   // dark:border-line
    'header-icon-fg':         'oklch(0.766 0.03 256.507)',  // dark:text-fg-muted (#a7b4c6)
    'code-bg':                dn[950],                      // dark:bg-page (#181d26)
    'code-fg':                da[400],                      // dark:text-emerald-400 (#83c1a4)
    'code-border':            soft(DARK_BORDER_BASE, 14),   // dark:border-line-subtle
    'logo-tile-bg':           dn[100],                      // dark:bg-slate-100 (#e4e9f0)
    'logo-tile-border':       soft(dn[300], 50),            // dark:border-slate-300/50

    'text-main':              dn[100],                      // #e4e9f0
    'text-sub':               dn[300],                      // #c7d1de
    'text-muted':             'oklch(0.766 0.03 256.507)',  // #a7b4c6
    'fg-label':               dn[300],                      // neutral-300 (label form, judul empty state, teks tombol topbar)
    'text-inverse':           dn[950],                      // #181d26
    'inverse':                dn[100],                      // slate-100 (pasangan terbalik mode gelap)
    'on-inverse':             dn[900],                      // slate-900 (#212834)
    'text-white-soft':        'oklch(0.938 0.011 256.696)', // #e6ebf2
    'placeholder-muted':      'oklch(0.751 0.035 252.528)', // #9fb0c4

    'border':                 soft(DARK_BORDER_BASE, 22),   // rgba(148,163,184,0.22)
    'border-subtle':          soft(DARK_BORDER_BASE, 14),   // rgba(148,163,184,0.14)
    'border-default':         soft(DARK_BORDER_BASE, 22),   // rgba(148,163,184,0.22)
    'border-strong':          soft(DARK_BORDER_BASE, 34),   // rgba(148,163,184,0.34)

    // Tombol primer gelap (ink — tidak dipakai)
    'ink':                    la[500],                      // tidak dipakai
    'on-ink':                 dn[950],                      // tidak dipakai

    // CTA primer gelap (persis Button primary, Tabs pill dark, SlidingTabs pill)
    'cta':                    la[700],                      // emerald-700 (#286049)
    'cta-hover':              la[800],                      // emerald-800 (#204d3b)
    'on-cta':                 WHITE,                        // #ffffff

    // Tombol sekunder / outline / ghost
    'btn-secondary-bg':       'oklch(0.393 0.041 262.345)', // #3a465c
    'btn-secondary-hover':    'oklch(0.437 0.045 261.847)', // #44526b
    'btn-secondary-fg':       dn[100],                      // #e4e9f0
    'btn-outline-bg':         'oklch(0.308 0.029 262.819 / 0.55)', // rgba(40,48,63,0.55)
    'btn-outline-hover':      'oklch(0.355 0.034 262.038)', // #323c4e
    'btn-ghost-hover':        'oklch(0.393 0.041 262.345)', // #3a465c

    // Scrollbar
    'scrollbar-track':        'oklch(0.255 0.023 262.434)', // #1d232e
    'scrollbar-thumb':        'oklch(0.396 0.039 261.483)', // #3b475c

    // 10% — aksen utama mode gelap
    'accent':                 da[400],                      // #83c1a4
    'accent-strong':          la[500],                      // #4c9475 (penanda/border; dilarang untuk teks gelap ~3.9:1)
    'accent-text':            da[400],                      // emerald-400 (#83c1a4, lulus AA >= 4.5:1 di gelap)
    'accent-solid':           la[600],                      // emerald-600 (checkbox/radio/switch/button)
    'accent-solid-hover':     la[700],                      // emerald-700
    'on-solid':               WHITE,                        // #ffffff
    'accent-soft':            soft(da[400], 15),
    'on-accent':              dn[950],

    // Isian status solid (mode gelap)
    'danger-solid':           ld[600],                      // rose-600
    'danger-solid-hover':     ld[700],                      // rose-700
    'warning-solid':          lw[700],                      // amber-700
    'warning-solid-hover':    lw[800],                      // amber-800
    'info-solid':             'oklch(0.52 0.105 223.128)',  // cyan-700 (Tailwind v4)
    'info-solid-hover':       'oklch(0.45 0.085 224.283)',  // cyan-800 (Tailwind v4)

    // Status semantik (mode gelap)
    'success-bg':             'oklch(0.523 0.085 163.577 / 0.26)', // rgba(51,121,92,0.26)
    'success-fg':             la[300],                             // #93c3ab
    'success-hover':          'oklch(0.523 0.085 163.577 / 0.38)', // rgba(51,121,92,0.38)
    'success-border':         'oklch(0.76 0.077 163.721 / 0.3)',   // rgba(131,193,164,0.30)

    'warning-bg':             'oklch(0.554 0.121 66.442 / 0.24)',  // rgba(161,98,7,0.24)
    'warning-fg':             dw[300],                             // #ebd08b
    'warning-hover':          'oklch(0.554 0.121 66.442 / 0.36)',  // rgba(161,98,7,0.36)
    'warning-border':         'oklch(0.865 0.093 88.982 / 0.28)',  // rgba(235,208,139,0.28)

    'info-bg':                'oklch(0.52 0.094 223.128 / 0.24)',  // rgba(14,116,144,0.24)
    'info-fg':                'oklch(0.865 0.115 207.078)',        // #67e8f9
    'info-hover':             'oklch(0.52 0.094 223.128 / 0.36)',  // rgba(14,116,144,0.36)
    'info-border':            'oklch(0.865 0.115 207.078 / 0.28)', // rgba(103,232,249,0.28)

    'danger-bg':              'oklch(0.455 0.171 13.697 / 0.24)',  // rgba(159,18,57,0.24)
    'danger-fg':              dd[300],                             // #f3aeb7
    'danger-hover':           'oklch(0.455 0.171 13.697 / 0.36)',  // rgba(159,18,57,0.36)
    'danger-border':          'oklch(0.782 0.103 11.393 / 0.3)',   // rgba(242,156,167,0.30)

    // Token validasi form mode gelap
    'val-valid':              da[400],                             // #83c1a4
    'val-valid-focus':        da[400],                             // #83c1a4
    'val-valid-glow':         'oklch(0.713 0.083 163.388)',        // #70b394
    'val-invalid':            dd[400],                             // #f29ca7
    'val-invalid-focus':      dd[400],                             // #f29ca7

    // Bayangan, skeleton, stripe, scrim, recharts
    'shadow-rim':             ln[200],                             // rgba(226,232,240,a)
    'shadow-tone-1':          'oklch(0.159 0.018 263.71)',         // #090d15
    'shadow-tone-2':          'oklch(0.149 0.017 259.921)',        // #070b12
    'stripe':                 'oklch(0.775 0.03 256.505 / 0.14)',  // rgba(170,183,201,0.14)
    'skeleton-base':          'oklch(0.328 0.031 261.807)',        // #2c3545
    'skeleton-shine':         'oklch(0.869 0.02 252.894 / 0.16)',  // rgba(203,213,225,0.16)
    'scrim':                  'oklch(0.195 0.02 262.007 / 0.62)',  // rgba(16,21,30,0.62)
    'recharts-grid':          soft(DARK_BORDER_BASE, 16),          // rgba(148,163,184,0.16)
    'recharts-tooltip-border':soft(DARK_BORDER_BASE, 24),          // rgba(148,163,184,0.24)

    // Chart slots (mode gelap)
    'chart-inflow':           'oklch(0.713 0.083 163.388)', // #70b394
    'chart-outflow':          'oklch(0.734 0.081 236.941)', // #76b1d6
    'text-inflow':            'oklch(0.758 0.083 163.388)', // #7ec1a2 (WCAG AA >= 4.5:1 di semua permukaan termasuk modal-elevated)
    'text-outflow':           'oklch(0.765 0.081 236.941)', // #80bbe0 (WCAG AA >= 4.5:1 di semua permukaan termasuk modal-elevated)
    'chart-axis':             dn[400],                      // #aab7c9
    'chart-slot-1':           'oklch(0.714 0.143 254.624)', // #60a5fa
    'chart-slot-2':           'oklch(0.785 0.133 181.912)', // #2dd4bf
    'chart-slot-3':           'oklch(0.709 0.159 293.541)', // #a78bfa
    'chart-slot-4':           'oklch(0.748 0.207 322.16)',  // #e879f9
    'chart-slot-5':           'oklch(0.849 0.207 128.85)',  // #a3e635
    'chart-slot-6':           'oklch(0.797 0.134 211.53)',  // #22d3ee
    'chart-slot-other':       DARK_BORDER_BASE,             // #94a3b8
  },
} as const;

// Token grafik terstruktur untuk konsumsi JS/TS bila diperlukan
export const chart = {
  light: {
    inflow: roles.light['chart-inflow'],
    outflow: roles.light['chart-outflow'],
    axis: roles.light['chart-axis'],
    slots: [
      roles.light['chart-slot-1'],
      roles.light['chart-slot-2'],
      roles.light['chart-slot-3'],
      roles.light['chart-slot-4'],
      roles.light['chart-slot-5'],
      roles.light['chart-slot-6'],
    ],
    other: roles.light['chart-slot-other'],
  },
  dark: {
    inflow: roles.dark['chart-inflow'],
    outflow: roles.dark['chart-outflow'],
    axis: roles.dark['chart-axis'],
    slots: [
      roles.dark['chart-slot-1'],
      roles.dark['chart-slot-2'],
      roles.dark['chart-slot-3'],
      roles.dark['chart-slot-4'],
      roles.dark['chart-slot-5'],
      roles.dark['chart-slot-6'],
    ],
    other: roles.dark['chart-slot-other'],
  },
} as const;

// Grup utilitas permukaan khusus (skeleton, stripe, scrim)
export const skeleton = {
  light: { base: roles.light['skeleton-base'], shine: roles.light['skeleton-shine'] },
  dark:  { base: roles.dark['skeleton-base'],  shine: roles.dark['skeleton-shine'] },
} as const;

export const stripe = {
  light: roles.light['stripe'],
  dark:  roles.dark['stripe'],
} as const;

export const scrim = {
  light: roles.light['scrim'],
  dark:  roles.dark['scrim'],
} as const;

// Gradient: interpolasi OKLCH agar tidak keruh di tengah.
// `grad-ambient` + `grad-glow` mereplikasi latar radial body saat ini.
export const gradients = {
  light: {
    'grad-accent': `linear-gradient(in oklch 135deg, ${la[400]}, ${la[600]})`,
    'grad-ink':    `linear-gradient(in oklch 180deg, oklch(0.295 0.014 68), oklch(0.228 0.012 68))`,
    'grad-ambient': [
      'radial-gradient(at 0% 0%, oklch(0.916 0.014 82) 0px, transparent 52%)',
      'radial-gradient(at 100% 0%, oklch(0.882 0.018 76) 0px, transparent 50%)',
      'radial-gradient(at 100% 100%, oklch(0.842 0.022 72) 0px, transparent 52%)',
    ].join(', '),
    'grad-glow':   `radial-gradient(at 0% 100%, ${soft(la[500], 14)} 0px, transparent 50%)`,
    'grad-sparkle-silver': 'linear-gradient(135deg,#475569 0%,#e2e8f0 28%,#fff 40%,#64748b 55%,#f8fafc 72%,#334155 100%)',
    'grad-sparkle-gold':   'linear-gradient(135deg,#854d0e 0%,#facc15 28%,#fffbe0 42%,#b7791f 58%,#fde68a 75%,#713f12 100%)',
  },
  dark: {
    'grad-accent': `linear-gradient(in oklch 135deg, ${da[400]}, ${la[600]})`,
    'grad-ink':    `linear-gradient(in oklch 180deg, ${la[500]}, ${la[600]})`,
    'grad-ambient': [
      'radial-gradient(at 0% 0%, oklch(0.331 0.033 260.906 / 0.58) 0px, transparent 54%)',
      'radial-gradient(at 100% 0%, oklch(0.284 0.028 261.477 / 0.7) 0px, transparent 50%)',
      'radial-gradient(at 100% 100%, oklch(0.23 0.019 262.111 / 0.92) 0px, transparent 55%)',
    ].join(', '),
    'grad-glow':   `radial-gradient(at 0% 100%, ${soft(la[500], 11)} 0px, transparent 50%)`,
    'grad-sparkle-silver': 'linear-gradient(135deg,#475569 0%,#e2e8f0 28%,#fff 40%,#64748b 55%,#f8fafc 72%,#334155 100%)',
    'grad-sparkle-gold':   'linear-gradient(135deg,#854d0e 0%,#facc15 28%,#fffbe0 42%,#b7791f 58%,#fde68a 75%,#713f12 100%)',
  },
} as const;
