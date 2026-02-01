# CLAUDE.md

## Project Overview

Robinhood Portfolio Rebalancer — a Chrome extension that reads portfolio holdings from the Robinhood web app, lets users define target allocations, and calculates the trades needed to rebalance. Read-only (no automated trading). Supports stocks, ETFs, and crypto.

## Tech Stack

- JavaScript (vanilla, no build step)
- Chrome Extension Manifest V3
- HTML/CSS

## Project Structure

```
manifest.json           - Extension manifest (Manifest V3)
icons/                  - Extension icons (16, 48, 128px)
src/
  content.js            - Content script: intercepts Robinhood API responses, DOM scraping fallback
  background.js         - Service worker: message relay between content script and popup
  popup.html            - Extension popup UI
  popup.js              - Popup logic: holdings display, target editor, rebalance results
  popup.css             - Popup styling (Robinhood green theme)
  rebalance.js          - Core rebalancing calculation engine (full rebalance + new money mode)
  storage.js            - Chrome storage helpers for allocation profiles and settings
  utils.js              - Formatting utilities
```

## Architecture

### Data Flow
1. Content script intercepts fetch/XHR responses on robinhood.com to capture portfolio API data
2. Falls back to DOM scraping if API interception doesn't capture data
3. Background service worker relays data between content script and popup
4. Popup displays holdings and calculates rebalancing trades

### Key Design Decisions
- API interception over DOM scraping (more resilient to UI changes)
- No build step — plain JS loaded directly by Chrome
- All data stored locally via chrome.storage.local
- Named allocation profiles for different strategies

## Development

### Load Extension
1. Go to `chrome://extensions/`
2. Enable Developer mode
3. Click "Load unpacked" and select this project directory
4. Navigate to robinhood.com and log in
5. Click the extension icon to open the popup

### After Making Changes
- Reload the extension in `chrome://extensions/`
- Refresh the Robinhood tab

### Permissions
- `activeTab` — access current Robinhood tab
- `storage` — persist target allocations
- `scripting` — inject content scripts
- Host: `*://*.robinhood.com/*`
