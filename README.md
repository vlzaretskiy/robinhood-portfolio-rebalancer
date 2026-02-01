# Robinhood Portfolio Rebalancer

A Chrome extension that reads your portfolio holdings from the Robinhood web app and calculates the trades needed to rebalance to your target allocations. **Read-only** — no automated trading. Supports stocks, ETFs, and crypto.

## Features

- **Portfolio scraping** — Automatically reads holdings from your Robinhood Account > Investing page (ticker, shares, price, value, asset type)
- **Target allocations** — Set target percentages for each holding with built-in validation (total cannot exceed 100%)
- **Two rebalance modes**:
  - **Full rebalance** — Calculates buys and sells to match your target allocation
  - **New money only** — Allocates additional cash to underweight positions without selling
- **Exclude tickers** — Exclude specific holdings from rebalancing calculations
- **Multiple profiles** — Save and switch between different allocation strategies
- **Persistent data** — Portfolio, targets, and rebalance results are saved locally and persist across popup opens

## Installation

1. Clone this repository:
   ```
   git clone https://github.com/vlzaretskiy/robinhood-portfolio-rebalancer.git
   ```
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable **Developer mode** (toggle in the top right)
4. Click **Load unpacked** and select the cloned project directory
5. Navigate to [robinhood.com](https://robinhood.com) and log in

## Usage

1. Go to **Account > Investing** on Robinhood (`robinhood.com/account/investing`)
2. Click the extension icon to open the popup
3. Your holdings will be scraped and displayed in the **Holdings** tab
4. Switch to the **Targets** tab to set your desired allocation percentages
5. Click **Save Targets**, then go to the **Rebalance** tab and click **Calculate**
6. Review the recommended trades (buy/sell amounts and share quantities)

## Project Structure

```
manifest.json           Extension manifest (Manifest V3)
icons/                  Extension icons (16, 48, 128px)
src/
  content.js            Content script: scrapes portfolio from Robinhood DOM
  background.js         Service worker: message relay between content script and popup
  popup.html            Extension popup UI
  popup.js              Popup logic: holdings display, target editor, rebalance results
  popup.css             Popup styling
  rebalance.js          Core rebalancing calculation engine
  storage.js            Chrome storage helpers for allocation profiles and settings
  utils.js              Formatting utilities
```

## Permissions

| Permission | Purpose |
|---|---|
| `activeTab` | Access the current Robinhood tab to scrape portfolio data |
| `storage` | Persist target allocations, settings, and cached data |
| `scripting` | Inject content scripts into Robinhood pages |
| `*://*.robinhood.com/*` | Host permission for Robinhood pages |

## Privacy

All data stays in your browser. Nothing is sent to external servers. Portfolio data, target allocations, and settings are stored locally using `chrome.storage.local`.

## License

MIT
