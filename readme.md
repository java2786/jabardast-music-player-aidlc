# JabardastMusicPlayer — Multi-Stack AI-DLC Series

An ad-free nostalgic music web application built across **Vanilla JavaScript**, **React**, and **Angular** using **OpenAI Codex** and the **AI-Driven Development Lifecycle (AI-DLC)** methodology.

---

## Repository Structure

```text
├── vanilla/        # Part 1: Pure HTML, CSS, and Vanilla JavaScript implementation
├── react/          # Part 2: React + TypeScript implementation with nature glassmorphic UI
├── angular/        # Part 3: Angular implementation (planned / in progress)
└── .github/        # CI/CD workflows for automated testing and deployment
```

| Directory | Stack | Status | Key Highlights |
| :--- | :--- | :--- | :--- |
| `/vanilla` | HTML5, CSS3, Vanilla JS | Completed | Core YouTube IFrame player, search, filters, queue, and persistence |
| `/react` | React, TypeScript, Vite | Completed | Nature glassmorphic UI, fixed desktop shell (`md+`), mobile views, Vitest & Playwright suites |
| `/angular` | Angular, TypeScript | Upcoming | Porting full specification and automated tests using AI-DLC |

---

## Core Features

* **YouTube IFrame Playback:** Full playback controls including play, pause, next, previous, seek scrubbing, mute, and volume persistence via `window.YT.Player`, with automatic recovery for unplayable/restricted tracks.
* **Smart Search & Decade/Year Filtering:** Instant search across track title, artist, and album alongside decade/year filtering.
* **Favorites & Up Next Queue:** Save favorite tracks and manage a custom playback queue persisted in `localStorage`.
* **Keyboard Shortcuts:** Quick playback and navigation controls from the keyboard.
* **Responsive Desktop & Mobile Views:** Fixed-width centered desktop glassmorphic shell (`md` and above) paired with dedicated mobile navigation and player views (`< 768px`).
* **Automated Quality Gates:** Unit tests (Vitest), end-to-end tests (Playwright), and automated CI/CD deployment via GitHub Actions.

---

## Getting Started

### Prerequisites
* **Node.js** (v20+ recommended) and **npm**
* Modern browser (Chrome, Edge, Safari, or Firefox)

### Run the React App (`/react`)
```bash
cd react
npm install
npm run dev
```

#### Run React Tests & Production Build
```bash
# Run unit tests
npm test -- --run

# Run unit tests with coverage
npm run test:coverage

# Run Playwright E2E tests
npx playwright test

# Build for production
npm run build
```

### Run the Vanilla JS App (`/vanilla`)
Open `vanilla/index.html` directly in a browser or serve it with any static server:
```bash
cd vanilla
npx serve .
```

---

## AI-DLC Workflow Used in This Repository

Every stack in this repository follows the structured **AI-Driven Development Lifecycle (AI-DLC)**:
1. **Inception:** Define requirements, edge cases, and architectural guardrails in `SPEC.md` and `AGENTS.md`.
2. **Construction:** Build core playback, state persistence, UI themes, and automated test suites in focused, verifiable prompts.
3. **Operations:** Enforce quality gates (coverage, E2E, production build) and automate deployment with GitHub Actions.

---

## Series & Tutorials

Follow the complete step-by-step build walkthroughs on the **Jaivik Maulik** YouTube channel (`jaivikmaulik.com`).