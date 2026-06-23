# FitTrack — Fitness Tracker App

A professional, no-dependency fitness tracking dashboard built with plain HTML, CSS, and JavaScript.

## Features

- **Activity Logging** — Record any fitness activity with name, date, steps, and calories burned
- **Dashboard Stats** — Live totals: all-time activities, steps, calories, and weekly activity count
- **Weekly Chart** — Bar chart showing steps logged each day over the past 7 days
- **Calories Chart** — Horizontal bar chart breaking down calories by activity type
- **Progress Bars** — Daily and weekly goal tracking (steps and calories) with smooth fill animations
- **Activity History** — Sortable table of all logged activities with individual delete support
- **LocalStorage** — All data persists across sessions in the browser; no backend required
- **Count-up Animations** — Stats cards count up from their previous value on update
- **Responsive** — Works on desktop, tablet, and mobile

## Goals

| Goal | Target |
|---|---|
| Daily Steps | 10,000 |
| Daily Calories | 500 kcal |
| Weekly Steps | 70,000 |
| Weekly Calories | 3,500 kcal |

## Usage

### Open locally
Just open `index.html` in any modern browser. No installation, no build step, no terminal commands.

### Host on GitHub Pages
1. Push the three files (`index.html`, `style.css`, `script.js`) to a GitHub repository.
2. Enable GitHub Pages from the repository Settings → Pages → Branch: main → Folder: root.
3. Visit the generated `*.github.io` URL.

### Host on Netlify
Drag and drop the project folder onto [app.netlify.com/drop](https://app.netlify.com/drop).

## Project Structure

```
fitness-tracker/
├── index.html   — Main app shell and markup
├── style.css    — All styles (variables, layout, components, animations)
├── script.js    — Data logic, chart rendering, localStorage, UI updates
└── README.md    — This file
```

## Technical Notes

- **No external dependencies** — zero npm packages, no CDN imports
- **Charts** — Drawn with the native Canvas 2D API; no Chart.js
- **Storage** — Uses `localStorage` with key `fittrack_activities_v1`
- **XSS** — All user input is HTML-escaped before insertion into the DOM
- **Color palette** — `#5B8DEF` (primary blue), `#8B5CF6` (purple), `#F59E0B` (orange), `#10B981` (green)
