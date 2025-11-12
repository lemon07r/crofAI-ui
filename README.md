# CrofAI UI

Modern web interface for CrofAI - an AI-powered platform built with Astro, Svelte 5, and Tailwind CSS 4.

## Tech Stack

- **[Astro](https://astro.build/)** (v5.15.5) - Static site generator with islands architecture
- **[Svelte 5](https://svelte.dev/)** (v5.43.6) - Reactive UI framework with modern runes API
- **[Tailwind CSS 4](https://tailwindcss.com/)** (v4.1.17) - Utility-first CSS framework
- **[shadcn-svelte](https://shadcn-svelte.com/)** - High-quality UI components built with Svelte and bits-ui
- **[Bun](https://bun.sh/)** - Fast JavaScript runtime and package manager
- **[Playwright](https://playwright.dev/)** - End-to-end testing framework

## Features

### Technical Highlights
- **Responsive Design** - Mobile-first approach with adaptive layouts
- **Server-Sent Events (SSE)** - Real-time streaming for AI responses
- **XSS Protection** - DOMPurify sanitization for markdown rendering
- **Resizable Panes** - Draggable split views in playground
- **Keyboard Shortcuts** - Enhanced UX with hotkeys (Ctrl+Enter to send, Escape to stop)
- **Type Safety** - TypeScript throughout with proper type definitions
- **E2E Testing** - Comprehensive Playwright test coverage

## Prerequisites

- [Bun](https://bun.sh/) v1.0+ (install: `curl -fsSL https://bun.sh/install | bash`)
- Node.js v18+ (for compatibility)

## Installation

```bash
# Clone the repository
git clone <repository-url>
cd crofAI-ui

# Install dependencies
bun install
```

## Development

Start the development server with hot module replacement:

```bash
bun run dev
# or
bun run start
```

The application will be available at `http://localhost:4321`

### Available Commands

| Command | Description |
|---------|-------------|
| `bun run dev` | Start dev server at localhost:4321 |
| `bun run start` | Alias for `bun run dev` |
| `bun run build` | Build production site to `./dist/` |
| `bun run preview` | Preview production build locally |
| `bun run lint` | Run Astro check for errors |
| `bun run test` | Run Playwright E2E tests |

## Building

Create a production-ready build:

```bash
bun run build
```

Preview the production build:

```bash
bun run preview
```

## Testing

Run end-to-end tests with Playwright:

```bash
# Run all tests
bun run test

# Run tests in UI mode
bunx playwright test --ui

# Run specific test file
bunx playwright test tests/playground.spec.ts

# Run tests in headed mode (see browser)
bunx playwright test --headed
```

### Test Coverage
- **Home Page** - Navigation, theme toggle, marketing content, auth redirects
- **Playground** - Model selection, streaming responses, markdown rendering, keyboard shortcuts
- **Authentication** - Sign in/up flows, form validation, session persistence

## Project Structure

```
crofAI-ui/
├── src/
│   ├── components/         # Svelte components
│   │   ├── ui/            # shadcn-svelte UI components
│   │   ├── dashboard/     # Dashboard-specific components
│   │   ├── playground/    # Playground components
│   │   ├── pricing/       # Pricing components
│   │   ├── settings/      # Settings components
│   │   ├── AppShell.svelte
│   │   ├── MarketingHeader.astro
│   │   ├── MarketingFooter.astro
│   │   ├── RedirectOnLogin.svelte
│   │   └── ThemeToggle.svelte
│   ├── layouts/           # Astro layouts
│   │   └── BaseLayout.astro
│   ├── lib/               # Utilities and helpers
│   │   ├── utils/         # Helper functions
│   │   │   ├── api.ts     # API fetch utilities
│   │   │   └── sse.ts     # Server-sent events parser
│   │   ├── utils.js       # cn() utility for class merging
│   │   └── utils.d.ts     # TypeScript types
│   ├── pages/             # Astro pages (file-based routing)
│   │   ├── index.astro    # Marketing home
│   │   ├── playground.astro
│   │   ├── dashboard.astro
│   │   ├── pricing.astro
│   │   ├── settings.astro
│   │   ├── signin.astro
│   │   ├── signup.astro
│   │   ├── startups.astro
│   │   ├── docs.astro
│   │   └── 404.astro
│   ├── styles/            # Global styles
│   │   └── global.css     # Tailwind imports + CSS custom properties
│   └── env.d.ts           # TypeScript environment types
├── public/                # Static assets
│   └── ui/                # Legacy CSS/JS files
│       ├── crofui.css
│       └── crofui.js
├── tests/                 # Playwright E2E tests
│   ├── home.spec.ts
│   ├── playground.spec.ts
│   └── auth.spec.ts
├── legacy/                # Archived HTML templates (git-ignored)
├── astro.config.mjs       # Astro configuration
├── svelte.config.js       # Svelte preprocessor config
├── tailwind.config.js     # Tailwind configuration
├── tsconfig.json          # TypeScript configuration
├── components.json        # shadcn-svelte configuration
├── playwright.config.ts   # Playwright test configuration
└── package.json           # Dependencies and scripts
```

## Pages & Routes

| Route | Description | Authentication |
|-------|-------------|----------------|
| `/` | Marketing home page with features overview | Public |
| `/playground` | Interactive AI chat with model selection | Required |
| `/dashboard` | Usage stats and analytics | Required |
| `/pricing` | Pricing plans and model comparison | Public |
| `/settings` | Account settings and billing | Required |
| `/signin` | Sign in form | Public |
| `/signup` | Registration form | Public |
| `/startups` | Startup program application | Public |
| `/docs` | Documentation (placeholder) | Public |
| `/404` | Error page with ASCII art | Public |

## Theming

The application supports dark and light themes with system preference detection:

- Theme persists in `localStorage` as `theme` key
- CSS custom properties defined in `src/styles/global.css`
- Toggle component: `src/components/ThemeToggle.svelte`
- Automatic initialization script in `BaseLayout.astro`

### Brand Colors

```css
/* Light mode */
--primary: hsl(220, 90%, 56%);    /* #2563eb (blue) */
--secondary: hsl(340, 100%, 50%); /* #ff0066 (pink) */

/* Dark mode */
--primary: hsl(220, 100%, 65%);   /* Lighter blue */
--secondary: hsl(340, 100%, 60%); /* Lighter pink */
```

## API Integration

### Base Configuration

API calls are handled through `src/lib/utils/api.ts`:

```typescript
const API_BASE = import.meta.env.PUBLIC_API_URL || 'http://localhost:5000';
```

### SSE Streaming

Server-sent events for AI responses are parsed in `src/lib/utils/sse.ts`:

```typescript
import { parseSSE } from '$lib/utils/sse';

for await (const data of parseSSE(response)) {
  // Handle streaming data
}
```

### Endpoints Used

- `POST /api/completions/stream` - Streaming chat completions
- `GET /api/session` - Session validation
- `POST /api/auth/signin` - Sign in
- `POST /api/auth/signup` - Registration
- `GET /api/stats` - Usage statistics
- `GET /api/billing/portal` - Stripe billing portal

## Security

### XSS Protection

Markdown responses from the AI are sanitized using DOMPurify:

```svelte
{@attach renderMarkdown(responseText)}
```

The `renderMarkdown` function in `PlaygroundApp.svelte` uses:
- `showdown` for markdown-to-HTML conversion
- `DOMPurify.sanitize()` for XSS prevention
- Svelte's `{@attach}` pattern for safe DOM manipulation

### Environment Variables

Create a `.env` file for local development:

```bash
PUBLIC_API_URL=http://localhost:5000
```

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

MIT

## Support

For questions or support, please [open an issue](https://github.com/yourusername/crofAI-ui/issues).
