// Content script: extracts portfolio data from Robinhood
// Designed for https://robinhood.com/account/investing page

(function () {
  'use strict';

  const INVESTING_PATH = '/account/investing';

  // --- Utility: parse dollar string like "$1,234.56" to number ---
  function parseDollar(str) {
    if (!str) return 0;
    const cleaned = str.replace(/[$,\s]/g, '');
    return parseFloat(cleaned) || 0;
  }

  // --- Utility: parse number string like "20.001" or "0.00980747" ---
  function parseNum(str) {
    if (!str) return 0;
    return parseFloat(str.replace(/,/g, '')) || 0;
  }

  // --- Check if we're on the investing page ---
  function isInvestingPage() {
    return window.location.pathname.startsWith(INVESTING_PATH);
  }

  // --- Scrape total portfolio value ---
  function scrapeTotalPortfolioValue() {
    // The total value is in a span with aria-label like "$41,242.80"
    const el = document.querySelector('span[aria-label]');
    if (el) {
      const label = el.getAttribute('aria-label');
      if (label && label.startsWith('$')) {
        return parseDollar(label);
      }
    }
    return 0;
  }

  // --- Scrape portfolio category breakdown (Stocks & options, Cryptocurrencies, Individual cash) ---
  function scrapeCategoryBreakdown() {
    const categories = [];
    // Each category row has: name in ._31J5G7YOyflCTf7HWeOela, pct in ._1WV7_efXjmXZAFdODqaS8X, value in .AUMp_1sARlai-KF1RqMlK
    const categoryRows = document.querySelectorAll('.xlYJf1N3qOAnFEOT1w8kX');
    for (const row of categoryRows) {
      const nameEl = row.querySelector('._31J5G7YOyflCTf7HWeOela');
      const pctEl = row.querySelector('._1WV7_efXjmXZAFdODqaS8X');
      const valEl = row.querySelector('.AUMp_1sARlai-KF1RqMlK');

      if (nameEl) {
        categories.push({
          name: nameEl.textContent.trim(),
          percentage: pctEl ? parseFloat(pctEl.textContent.replace('%', '')) : 0,
          value: valEl ? parseDollar(valEl.textContent) : 0,
        });
      }
    }
    return categories;
  }

  // --- Scrape stock/ETF positions ---
  // Each stock row is an <a> with href="/stocks/TICKER"
  // Structure inside each row (class _1bZB-iudENk38jTXhs7BIB cells):
  //   [0] Name (div._2YdFPnDqXSoDKmQtq28ML-)
  //   [1] Symbol (span._2-4BkMtIykh6hAhu1CkOAi)
  //   [2] Shares (plain span)
  //   [3] Price (span._1aY3uEJAcFViGgVc3SRz4d)
  //   [4] Average cost (span._2gJfY0FDaI4PWOsRbu1PPj)
  //   [5] Total return (div.Ue-PUFBPXUbpP5zhTrFKT)
  //   [6] Equity (span.atrP1y1y_C9ULHV4BSwFj)
  function scrapeStocks() {
    const stocks = [];
    const rows = document.querySelectorAll('a[href^="/stocks/"]');

    for (const row of rows) {
      try {
        const href = row.getAttribute('href') || '';
        const tickerMatch = href.match(/\/stocks\/([A-Z0-9.]+)/i);
        if (!tickerMatch) continue;

        const ticker = tickerMatch[1].toUpperCase();
        const cells = row.querySelectorAll('._1bZB-iudENk38jTXhs7BIB');
        if (cells.length < 4) continue;

        // Extract name from first cell
        const nameEl = cells[0].querySelector('._2jKxrvkjD73sLQEfH5NTgT');
        const name = nameEl ? nameEl.textContent.trim() : ticker;

        // Symbol from second cell (verify it matches href)
        const symbolEl = cells[1].querySelector('._2-4BkMtIykh6hAhu1CkOAi') || cells[1].querySelector('span');
        const symbol = symbolEl ? symbolEl.textContent.trim() : ticker;

        // Shares from third cell
        const sharesEl = cells[2].querySelector('span');
        const shares = sharesEl ? parseNum(sharesEl.textContent) : 0;

        // Price from fourth cell
        const priceEl = cells[3].querySelector('._1aY3uEJAcFViGgVc3SRz4d') || cells[3].querySelector('span');
        const price = priceEl ? parseDollar(priceEl.textContent) : 0;

        // Average cost from fifth cell
        const avgCostEl = cells.length > 4 ? (cells[4].querySelector('._2gJfY0FDaI4PWOsRbu1PPj') || cells[4].querySelector('span')) : null;
        const avgCost = avgCostEl ? parseDollar(avgCostEl.textContent) : 0;

        // Equity from last cell
        const equityEl = cells[cells.length - 1].querySelector('.atrP1y1y_C9ULHV4BSwFj') || cells[cells.length - 1].querySelector('span');
        const equity = equityEl ? parseDollar(equityEl.textContent) : 0;

        if (shares > 0 || equity > 0) {
          stocks.push({
            ticker: symbol || ticker,
            name,
            shares,
            price,
            avgCost,
            value: equity,
            type: 'stock',
          });
        }
      } catch (e) {
        // Skip problematic rows
      }
    }

    return stocks;
  }

  // --- Scrape crypto positions ---
  // Each crypto row is an <a> with href="/crypto/TICKER"
  // Structure inside each row (class _97vbM8NcAT1ZQbzihxkmo cells):
  //   [0] Name (div._3uCeR51KW4FvzAYp6z-dji)
  //   [1] Symbol (span._21vTQTZz_hYRqoWPrNtlx2)
  //   [2] Quantity (span._2I7disu_qEMm4g6KpT0uvW)
  //   [3] Price (span._1htAF8X05ePiHCgFUPbJ3a)
  //   [4] Average cost (span._3lBzFefmzZh8nDkfI70QUQ)
  //   [5] Total return (div._2IYKtdmOLt-2NwdQDRpZY9)
  //   [6] Equity (span._3EYFHtYUcVVUdv_cRQzyNZ)
  function scrapeCrypto() {
    const cryptos = [];
    const rows = document.querySelectorAll('a[href^="/crypto/"]');

    for (const row of rows) {
      try {
        const href = row.getAttribute('href') || '';
        const tickerMatch = href.match(/\/crypto\/([A-Z0-9]+)/i);
        if (!tickerMatch) continue;

        const ticker = tickerMatch[1].toUpperCase();
        const cells = row.querySelectorAll('._97vbM8NcAT1ZQbzihxkmo');
        if (cells.length < 4) continue;

        // Name from first cell
        const nameEl = cells[0].querySelector('._2pdXJ-9MUZn-eEGhEhMPLc');
        const name = nameEl ? nameEl.textContent.trim() : ticker;

        // Symbol from second cell
        const symbolEl = cells[1].querySelector('._21vTQTZz_hYRqoWPrNtlx2') || cells[1].querySelector('span');
        const symbol = symbolEl ? symbolEl.textContent.trim() : ticker;

        // Quantity from third cell
        const qtyEl = cells[2].querySelector('._2I7disu_qEMm4g6KpT0uvW') || cells[2].querySelector('span');
        const shares = qtyEl ? parseNum(qtyEl.textContent) : 0;

        // Price from fourth cell
        const priceEl = cells[3].querySelector('._1htAF8X05ePiHCgFUPbJ3a') || cells[3].querySelector('span');
        const price = priceEl ? parseDollar(priceEl.textContent) : 0;

        // Average cost from fifth cell
        const avgCostEl = cells.length > 4 ? (cells[4].querySelector('._3lBzFefmzZh8nDkfI70QUQ') || cells[4].querySelector('span')) : null;
        const avgCost = avgCostEl ? parseDollar(avgCostEl.textContent) : 0;

        // Equity from last cell
        const equityEl = cells[cells.length - 1].querySelector('._3EYFHtYUcVVUdv_cRQzyNZ') || cells[cells.length - 1].querySelector('span');
        const equity = equityEl ? parseDollar(equityEl.textContent) : 0;

        if (shares > 0 || equity > 0) {
          cryptos.push({
            ticker: symbol || ticker,
            name,
            shares,
            price,
            avgCost,
            value: equity,
            type: 'crypto',
          });
        }
      } catch (e) {
        // Skip problematic rows
      }
    }

    return cryptos;
  }

  // --- Full portfolio scrape ---
  function scrapePortfolio() {
    const totalValue = scrapeTotalPortfolioValue();
    const categories = scrapeCategoryBreakdown();
    const stocks = scrapeStocks();
    const cryptos = scrapeCrypto();

    // Extract cash from categories
    const cashCategory = categories.find((c) => c.name.toLowerCase().includes('cash'));
    const cash = cashCategory ? cashCategory.value : 0;

    return {
      holdings: [...stocks, ...cryptos],
      totalValue,
      categories,
      cash,
      timestamp: Date.now(),
    };
  }

  // --- Message handler: popup requests data ---
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'REQUEST_PORTFOLIO') {
      // Check if we're on the right page
      if (!isInvestingPage()) {
        sendResponse({
          error: 'NOT_INVESTING_PAGE',
          currentPath: window.location.pathname,
        });
        return;
      }

      const data = scrapePortfolio();

      if (data.holdings.length === 0) {
        sendResponse({
          error: 'NO_HOLDINGS_FOUND',
          message: 'Page loaded but no holdings found. The page may still be loading.',
        });
        return;
      }

      sendResponse({ data });
    }

    if (message.type === 'CHECK_PAGE') {
      sendResponse({
        isInvestingPage: isInvestingPage(),
        currentPath: window.location.pathname,
        url: window.location.href,
      });
    }
  });
})();
