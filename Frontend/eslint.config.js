import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// --- Global-ERP design-system enforcement -------------------------------------
// className values must come from the token system (src/styles/aesthetic.css
// + theme.css), never raw hex, raw pixel sizes, or Tailwind's slate/gray
// literal ramps. See docs/DESIGN-SYSTEM.md.
const designSystemRules = [
  {
    // JSX string classNames: className="..."
    selector:
      'JSXAttribute[name.name="className"] Literal[value=/-\\[#[0-9a-fA-F]{3,8}\\]/]',
    message:
      'Raw hex colour in className. Use a token: bg-primary / text-primary / border-primary / bg-brand-2 / text-good|warn|crit / bg-card / text-muted-foreground.',
  },
  {
    selector:
      'JSXAttribute[name.name="className"] TemplateElement[value.raw=/-\\[#[0-9a-fA-F]{3,8}\\]/]',
    message:
      'Raw hex colour in className. Use a design token, not an arbitrary value.',
  },
  {
    selector:
      'JSXAttribute[name.name="className"] Literal[value=/(^|\\s)text-\\[\\d+(\\.\\d+)?(px|rem)\\]/]',
    message:
      'Arbitrary font size. Use a typography role: text-display / text-page-title / text-section / text-body / text-label / text-caption / text-overline / text-metric.',
  },
  {
    selector:
      'JSXAttribute[name.name="className"] Literal[value=/(^|\\s)rounded-\\[/]',
    message:
      'Arbitrary border radius. Use rounded-field / rounded-card / rounded-pill (or the theme rounded-sm/md/lg).',
  },
  {
    selector:
      'JSXAttribute[name.name="className"] Literal[value=/(^|\\s|:)(bg|text|border|ring|divide|from|to|via|fill|stroke)-(slate|gray|zinc|neutral|stone)-\\d/]',
    message:
      'Tailwind grey ramp literal. Use the semantic surface/ink tokens: bg-background / bg-card / bg-muted / text-foreground / text-muted-foreground / border-border.',
  },
]

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // Design-system rules apply to the app UI, not the generated shadcn
    // primitives (which are the source of the tokens) or the styles.
    files: ['src/app/**/*.{ts,tsx}'],
    ignores: ['src/app/components/ui/**'],
    rules: {
      'no-restricted-syntax': ['error', ...designSystemRules],
    },
  },
])
