# Barkitect Tycoon

Build, customize, and manage 2.5D isometric dog parks with enlarged dog rides where every visiting dog visibly rides the slide, carousel, splash flume, and coaster, complete with collision-free pathfinding and a collapsible Left Side Rail for foldables, dual-screen phones, and wide screens.

This repository includes:
- **Native Android App** (`/app`) built with Kotlin & Jetpack Compose.
- **Installable Web PWA** (root `/` and `/docs`) ready for zero-build hosting on GitHub Pages so anyone can install and play on **iPhone (Safari)** or **Android (Chrome/Edge)**.

---

## Publish to GitHub Pages (Automated via GitHub Actions)

1. **Push this repository to `main`** on GitHub.
2. Open your GitHub repository → **Settings** → **Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.

Every push to `main` automatically runs `.github/workflows/deploy.yml`, verifies all PWA scripts/assets, and deploys the self-contained `/docs` PWA directly to:
`https://<your-username>.github.io/<your-repo-name>/`

---

## Install to Your Phone from the Browser

### iPhone & iPad (Safari)
1. Open your GitHub Pages link in **Safari**.
2. Tap the **Share** button (square with upward arrow) at the bottom of the screen.
3. Tap **Add to Home Screen** → **Add** to launch fullscreen and play offline.

### Android & Foldables (Chrome / Edge)
1. Open your GitHub Pages link in **Chrome** or **Edge**.
2. Tap the **Install** button in the Left Side Rail (or browser menu **⋮ → Install app**).
3. Launch **Barkitect** from your home screen in fullscreen standalone mode.
