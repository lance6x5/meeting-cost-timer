# Changelog

All notable changes to Burnrate (repo: `meeting-cost-timer`) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.5.0] - 2026-12-11

### Changed
- **A new look: the taxi meter.** Burnrate is now a checker cab. The running cost shows as big red seven-segment "fare" digits on a black meter face, readable from across a meeting room, with the elapsed time in amber digits beside it. Cab-yellow panels with black type by day, and a night-cab dark theme where the meter glows. Chequer bands, a roof light that reads FOR HIRE, HIRED or PAUSED, and new self-hosted fonts (Big Shoulders Display and Asap).
- **Pull the flag to start.** Start, pause and resume now live on one big flag-down lever; End & save and Reset sit beside it, and the sharing buttons are grouped quietly below, so the next step is always obvious.
- **Attendee groups are now fare tariffs.** Each role is a tariff line (T1, T2 ...) that shows what it costs per hour as you type. The setup choice reads "One average salary" or "Tariffs by role".
- The meter now also shows the cost per minute, and a light bar that fills green, amber, then red as the meeting approaches one hour's fare (this replaces the old colour shift of the whole counter).
- The explanation of the fully loaded multiplier is always visible under the field instead of hidden in a tooltip.
- History is now the **Trip log**, with an empty state that explains how to log your first meeting. On phones each saved meeting is a compact card instead of a squeezed table.
- Clearer wording throughout: "Delete all data" (with "Keep my data" as the safe choice), "Export backup", "Import backup".

### Added
- **Printed receipt.** End & save now prints a receipt with a torn paper edge: pick-up and drop-off times, time on the meter, passengers, the rate, a line per tariff and the total fare. Copy it as text for the meeting chat, or reprint any saved meeting from the trip log.
- **Undo, everywhere it matters.** Undo a save from its receipt (the meter comes back paused where you left it), and undo Reset, deleting a meeting, or removing a tariff from the message that confirms it.
- **Fare cap.** Set what a meeting is worth (optional). The light bar fills toward the cap, and the meter flags OVER CAP the moment you pass it. The cap is saved with your setup and included in share links (`&b=500`).
- **Keyboard shortcuts.** Space starts or pauses the meter, E ends and saves, F toggles presentation mode.

### Fixed
- In "groups by role" mode, the single-average fields (number of attendees, average salary) stayed visible even though they were not used.
- On phones the page could scroll sideways because the history and groups tables were wider than the screen.
- An empty notification box could peek in at the bottom edge of the window.
- Import errors now stay on screen next to the import button, say what went wrong, and what to do next, instead of vanishing after a few seconds.

## [1.4.1] - 2026-12-02

### Security
- Upgraded development build/test tooling to close all open Dependabot alerts (nothing here ships in the app): vite ^6.4.0 -> ^7.3.8, vitest ^3.2.0 -> ^5.1.2 (also updates @vitest/mocker and drops tinypool), vite-plugin-pwa ^1.0.0 -> ^1.3.0.
- Fixed: tinypool GHSA-5gmw-xhrv-c9v3 and GHSA-85c8-ppgw-ccpr (critical); vitest / @vitest/mocker GHSA-82fw-gwwq-j7x9 and GHSA-qxg6-89mg-rqv8; minimatch GHSA-g3hv-75wg-m249.
- Added an npm `overrides` entry pinning the transitive `glob` (via vite-plugin-pwa -> workbox-build) to ^14.0.7, which pulls minimatch 11.0.10 (patched for GHSA-g3hv-75wg-m249) and also fixes glob GHSA-3g3m-2fjr-6pw4. A blanket minimatch override was not used because glob 11 cannot match files with minimatch 11 (the service worker precache came out empty). `npm audit` now reports 0 vulnerabilities.

## [1.4.0] - 2026-11-27

### Added
- "Install app" button in the header. It appears only when the browser can install the app and it isn't installed yet (Chrome, Edge, Android), shows "Share > Add to Home Screen" steps on iPhone/iPad, and disappears once installed.

## [1.3.1] - 2026-11-27

### Changed
- Footer studio credit now uses the Silverlight DevTech company mark (the "47 Ag" periodic-table tile), replacing the interim crescent mark.

## [1.3.0] - 2026-11-27

### Added
- `LICENSE.md`: the PolyForm Noncommercial License 1.0.0, with the `Required Notice: Copyright 2026 Silverlight DevTech` line. Earlier versions had no license file (all rights reserved).
- Studio credit in the app footer: Silverlight DevTech mark (`public/silverlight-mark.svg`), "© 2026 Silverlight DevTech", a "Noncommercial license" link to `LICENSE.md`, and a "More apps" link to the apps homepage (https://lance6x5.github.io/).
- `author` and `copyright` meta tags in `index.html`.
- README: studio credit line, "License" and "Trademarks" sections; CONTRIBUTING: "Licensing of contributions".

### Changed
- Licensed under the PolyForm Noncommercial License 1.0.0 (source-available; commercial use requires a separate license from Silverlight DevTech). `package.json` now sets `"license": "PolyForm-Noncommercial-1.0.0"` and `"author": "Silverlight DevTech"`.

## [1.2.0] - 2026-11-27

### Added
- Anonymous visit counter in the footer ("12,345 visits") via the open-source Abacus counter. One count per
  browser session; Do Not Track / Global Privacy Control respected; not counted on localhost; no cookies and
  no app or user data sent. Fails silently and is never cached by the service worker.
- Visits badge and a "Privacy & analytics" section in the README.

## [1.1.0] - 2026-11-27

### Added
- Branding: the app is now **Burnrate** - "Every minute has a price tag." New title, meta description,
  header, PWA manifest name and README.
- Original logo (flame with a clock face) in `public/logo.svg` / `public/logo-mark.svg`, with a new
  ember-orange palette for light and dark mode.
- New favicon and PWA icons (192px, 512px, maskable 512px, Apple touch icon) derived from the logo mark.
- App version shown in the footer (injected at build time from `package.json`).
- In-app feedback menu: "Report a bug" and "Request a feature" open pre-filled GitHub issue forms
  (only the app version and browser user agent are included).
- GitHub issue templates (bug report, feature request) with `triage` labelling, and `CONTRIBUTING.md`.
- This changelog and a Versioning section in the README.

### Changed
- JSON export file is now named `burnrate-YYYY-MM-DD.json`. Existing exports remain importable.

## [1.0.0] - 2026-11-27

### Added
- Live meeting cost ticker with Start / Pause / Reset and End & save, driven by `requestAnimationFrame`
  and drift-free timestamps (survives backgrounded tabs and page refresh).
- Simple mode (attendees x average salary) and advanced mode (attendee groups by role); USD, EUR, GBP,
  INR and CAD; fully loaded multiplier and working hours per year.
- Green-to-red color shift and fun cost milestone messages.
- Presentation (fullscreen) mode, share links encoding the setup in the URL, and copy summary.
- Meeting history in localStorage with totals per currency; JSON export / import and reset all data.
- Installable offline PWA, light and dark mode, keyboard accessible; deployed to GitHub Pages.

[Unreleased]: https://github.com/lance6x5/meeting-cost-timer/compare/v1.5.0...HEAD
[1.5.0]: https://github.com/lance6x5/meeting-cost-timer/compare/v1.4.1...v1.5.0
[1.4.1]: https://github.com/lance6x5/meeting-cost-timer/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/lance6x5/meeting-cost-timer/compare/v1.3.1...v1.4.0
[1.3.1]: https://github.com/lance6x5/meeting-cost-timer/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/lance6x5/meeting-cost-timer/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/lance6x5/meeting-cost-timer/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/lance6x5/meeting-cost-timer/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/lance6x5/meeting-cost-timer/releases/tag/v1.0.0
