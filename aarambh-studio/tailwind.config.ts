import type { Config } from 'tailwindcss';

/**
 * Bond University palette, and a type scale built for a projector.
 *
 * Teaching note: the smallest size defined here is 18px. That is deliberate.
 * Every screen in this app is read from six metres away, so a 14px caption is
 * not a style choice, it is a defect. Removing the small sizes from the scale
 * is cheaper than remembering not to use them.
 */
const config: Config = {
  // Only the directories that actually contain class names. Scanning all of
  // src/ made Tailwind read a character class out of a regex in the
  // orchestrator and emit it as an arbitrary-value rule, which then failed to
  // parse. Narrow globs are faster and cannot do that.
  content: ['./src/app/**/*.{ts,tsx}', './src/components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: '#003057', deep: '#00223F', ink: '#001526' },
        gold: { DEFAULT: '#C9A227', lift: '#E8C55A', deep: '#8A6D0F' },
        paper: '#F7F6F3',
        alarm: { DEFAULT: '#D45B3A', deep: '#B4472E', bg: '#2A1410' },
        ok: { DEFAULT: '#4FB286', bg: '#0C1F19' },
        edge: { DEFAULT: '#1E3B4D', lit: '#2C556E' },
      },
      fontFamily: {
        display: ['Archivo', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['IBM Plex Mono', 'ui-monospace', 'monospace'],
        serif: ['Marcellus', 'Georgia', 'serif'],
      },
      fontSize: {
        // Projection scale. Nothing below 18px exists.
        base: ['18px', '1.6'],
        lg: ['20px', '1.55'],
        xl: ['24px', '1.4'],
        '2xl': ['30px', '1.25'],
        '3xl': ['38px', '1.15'],
        '4xl': ['52px', '1.05'],
        '5xl': ['72px', '1'],
        // The one exception: chips and tags in the production line strip, which
        // the room reads as shapes and colours rather than as words.
        chip: ['14px', '1.2'],
      },
      keyframes: {
        pulseRing: {
          '0%,100%': { opacity: '1' },
          '50%': { opacity: '0.45' },
        },
        caret: { '0%,100%': { opacity: '1' }, '50%': { opacity: '0' } },
      },
      animation: {
        pulseRing: 'pulseRing 1.4s ease-in-out infinite',
        caret: 'caret 1s step-end infinite',
      },
    },
  },
  plugins: [],
};

export default config;
