// Popup controller

let holdings = [];
let targetAllocations = {};
let settings = { excludedTickers: [], newMoneyAmount: 0 };
let rebalanceMode = 'full';
let portfolioMeta = { totalValue: 0, categories: [], cash: 0 };

// --- Init ---
document.addEventListener('DOMContentLoaded', async () => {
  setupTabs();
  setupModeToggle();
  setupEventListeners();
  await loadProfiles();
  await loadSettings();
  await loadCachedPortfolio();
  await loadCachedRebalance();
});

// --- Tab navigation ---
function setupTabs() {
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById('tab-' + tab.dataset.tab).classList.add('active');
    });
  });
}

// --- Mode toggle ---
function setupModeToggle() {
  document.querySelectorAll('.mode-toggle button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-toggle button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      rebalanceMode = btn.dataset.mode;
      document.getElementById('newMoneyInput').style.display =
        rebalanceMode === 'newMoney' ? 'block' : 'none';
    });
  });
}

// --- Event listeners ---
function setupEventListeners() {
  document.getElementById('refreshBtn').addEventListener('click', async () => {
    chrome.runtime.sendMessage({ type: 'CLEAR_CACHE' });
    await fetchPortfolio();
  });

  document.getElementById('saveTargetsBtn').addEventListener('click', saveTargets);
  document.getElementById('equalWeightBtn').addEventListener('click', setEqualWeight);
  document.getElementById('calculateBtn').addEventListener('click', calculateRebalance);

  document.getElementById('addTickerBtn').addEventListener('click', addNewTicker);
  document.getElementById('newTickerInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addNewTicker();
  });

  document.getElementById('newProfileBtn').addEventListener('click', createNewProfile);
  document.getElementById('deleteProfileBtn').addEventListener('click', deleteCurrentProfile);
  document.getElementById('profileSelect').addEventListener('change', switchProfile);
}

// --- Load cached portfolio from storage ---
async function loadCachedPortfolio() {
  const cached = await Storage.getPortfolio();

  if (cached && cached.holdings && cached.holdings.length > 0) {
    holdings = cached.holdings;
    portfolioMeta = {
      totalValue: cached.totalValue || 0,
      categories: cached.categories || [],
      cash: cached.cash || 0,
      savedAt: cached.savedAt || 0,
    };
    renderHoldings();
    renderTargets();

    showLastUpdated(cached.savedAt);
  } else {
    // No cached data — try to scrape from the active tab
    await fetchPortfolio();
  }
}

// --- Show "last updated" timestamp ---
function showLastUpdated(timestamp) {
  if (!timestamp) return;
  const el = document.getElementById('statusMsg');
  const ago = formatTimeAgo(timestamp);
  el.style.display = 'block';
  el.className = 'status info';
  el.innerHTML = `Portfolio data from <strong>${ago}</strong>. Click <strong>Refresh</strong> to update.`;
}

function formatTimeAgo(timestamp) {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
}

// --- Fetch portfolio data from Robinhood page ---
async function fetchPortfolio() {
  showStatus('Loading portfolio data...');

  chrome.runtime.sendMessage({ type: 'GET_PORTFOLIO' }, async (response) => {
    if (chrome.runtime.lastError) {
      showStatus('Error: ' + chrome.runtime.lastError.message, true);
      return;
    }

    if (response?.error) {
      const errorMessages = {
        NOT_ROBINHOOD: 'Open robinhood.com in the active tab first.',
        CONNECTION_FAILED: 'Could not connect to the Robinhood tab. Try refreshing the page and reopening this popup.',
        NOT_INVESTING_PAGE: 'Navigate to Account → Investing to load your portfolio.\n\nGo to: robinhood.com/account/investing',
        NO_HOLDINGS_FOUND: 'The investing page is open but no holdings were found. The page may still be loading — wait a moment and click Refresh.',
      };
      showStatus(errorMessages[response.error] || response.message || response.error, true);
      return;
    }

    if (response?.data?.holdings?.length > 0) {
      holdings = response.data.holdings;
      portfolioMeta = {
        totalValue: response.data.totalValue || 0,
        categories: response.data.categories || [],
        cash: response.data.cash || 0,
        savedAt: Date.now(),
      };

      // Persist to local storage
      await Storage.savePortfolio({
        holdings,
        totalValue: portfolioMeta.totalValue,
        categories: portfolioMeta.categories,
        cash: portfolioMeta.cash,
      });

      hideStatus();
      renderHoldings();
      renderTargets();
  
    } else {
      showStatus(
        'No holdings found. Navigate to Account → Investing and click Refresh.',
        true
      );
    }
  });
}

// --- Render holdings tab ---
function renderHoldings() {
  // Use scraped total if available, otherwise sum holdings
  const holdingsTotal = holdings.reduce((sum, h) => sum + h.value, 0);
  const totalValue = portfolioMeta.totalValue || holdingsTotal;

  // Summary
  const summaryEl = document.getElementById('holdingsSummary');
  let summaryHtml = `
    <div class="summary-item">
      <div class="label">Total Portfolio</div>
      <div class="value">${formatCurrency(totalValue)}</div>
    </div>
  `;

  // Show category breakdown if available
  if (portfolioMeta.categories.length > 0) {
    for (const cat of portfolioMeta.categories) {
      summaryHtml += `
        <div class="summary-item">
          <div class="label">${escapeHtml(cat.name)}</div>
          <div class="value">${formatCurrency(cat.value)} <small>(${cat.percentage.toFixed(1)}%)</small></div>
        </div>
      `;
    }
  } else {
    summaryHtml += `
      <div class="summary-item">
        <div class="label">Positions</div>
        <div class="value">${holdings.length}</div>
      </div>
      <div class="summary-item">
        <div class="label">Stocks</div>
        <div class="value">${holdings.filter((h) => h.type === 'stock').length}</div>
      </div>
      <div class="summary-item">
        <div class="label">Crypto</div>
        <div class="value">${holdings.filter((h) => h.type === 'crypto').length}</div>
      </div>
    `;
  }

  summaryEl.innerHTML = summaryHtml;

  // Table
  const tbody = document.getElementById('holdingsBody');
  tbody.innerHTML = '';

  const sorted = [...holdings].sort((a, b) => b.value - a.value);

  for (const h of sorted) {
    const pct = totalValue > 0 ? (h.value / totalValue) * 100 : 0;
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <span class="ticker">${escapeHtml(h.ticker)}</span>
        <span class="type-badge ${h.type}">${h.type}</span>
      </td>
      <td>${formatShares(h.shares)}</td>
      <td>${formatCurrency(h.price)}</td>
      <td>${formatCurrency(h.value)}</td>
      <td>
        <div class="alloc-bar-container">
          <span>${pct.toFixed(1)}%</span>
          <div class="alloc-bar">
            <div class="alloc-bar-fill current" style="width:${Math.min(pct, 100)}%"></div>
          </div>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  }
}

// --- Render targets tab ---
function renderTargets() {
  const totalValue = holdings.reduce((sum, h) => sum + h.value, 0);
  const tbody = document.getElementById('targetsBody');
  tbody.innerHTML = '';

  // Combine holdings tickers and target tickers
  const allTickers = new Set([
    ...holdings.map((h) => h.ticker),
    ...Object.keys(targetAllocations),
  ]);

  const sorted = [...allTickers].sort((a, b) => {
    const aVal = holdings.find((h) => h.ticker === a)?.value || 0;
    const bVal = holdings.find((h) => h.ticker === b)?.value || 0;
    return bVal - aVal;
  });

  for (const ticker of sorted) {
    const holding = holdings.find((h) => h.ticker === ticker);
    const currentPct = totalValue > 0 && holding ? (holding.value / totalValue) * 100 : 0;
    const targetPct = targetAllocations[ticker] ?? '';
    const isExcluded = settings.excludedTickers.includes(ticker);
    const isManuallyAdded = !holding;

    const tr = document.createElement('tr');
    if (isExcluded) tr.classList.add('excluded-row');

    tr.innerHTML = `
      <td><span class="ticker ${isExcluded ? 'excluded' : ''}">${escapeHtml(ticker)}</span></td>
      <td>${currentPct.toFixed(1)}%</td>
      <td>
        <input type="number" class="target-input" data-ticker="${escapeHtml(ticker)}"
               value="${isExcluded ? '' : targetPct}" min="0" max="100" step="0.1"
               placeholder="${isExcluded ? '—' : '0'}" ${isExcluded ? 'disabled' : ''}>
        <span>%</span>
      </td>
      <td class="actions-cell">
        <button class="btn btn-sm ${isExcluded ? 'btn-include' : 'btn-exclude'} exclude-toggle-btn"
                data-ticker="${escapeHtml(ticker)}" title="${isExcluded ? 'Include in rebalancing' : 'Exclude from rebalancing'}">
          ${isExcluded ? 'Include' : 'Exclude'}
        </button>
        ${isManuallyAdded ? `<button class="btn btn-sm btn-secondary remove-target-btn" data-ticker="${escapeHtml(ticker)}" title="Remove ticker">✕</button>` : ''}
      </td>
    `;
    tbody.appendChild(tr);
  }

  // Bind target input changes — clamp so total can't exceed 100%
  tbody.querySelectorAll('.target-input').forEach((input) => {
    input.addEventListener('input', () => clampAndUpdateTotal(input));
  });

  // Bind exclude/include toggle buttons
  tbody.querySelectorAll('.exclude-toggle-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const ticker = btn.dataset.ticker;
      const isCurrentlyExcluded = settings.excludedTickers.includes(ticker);

      if (isCurrentlyExcluded) {
        settings.excludedTickers = settings.excludedTickers.filter((t) => t !== ticker);
      } else {
        settings.excludedTickers.push(ticker);
        // Clear target for excluded ticker
        delete targetAllocations[ticker];
      }

      await Storage.saveSettings(settings);
      await Storage.saveActiveAllocations(targetAllocations);
      renderTargets();
    });
  });

  // Bind remove buttons (for manually added tickers)
  tbody.querySelectorAll('.remove-target-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ticker = btn.dataset.ticker;
      delete targetAllocations[ticker];
      settings.excludedTickers = settings.excludedTickers.filter((t) => t !== ticker);
      renderTargets();
    });
  });

  updateTotalAllocation();
}

// --- Clamp input so total never exceeds 100% ---
function clampAndUpdateTotal(changedInput) {
  const ticker = changedInput.dataset.ticker;
  let newVal = parseFloat(changedInput.value) || 0;

  // Sum all other inputs
  let otherTotal = 0;
  document.querySelectorAll('.target-input').forEach((input) => {
    if (input.dataset.ticker !== ticker && !input.disabled) {
      otherTotal += parseFloat(input.value) || 0;
    }
  });

  const maxAllowed = Math.max(0, 100 - otherTotal);
  if (newVal > maxAllowed) {
    newVal = parseFloat(maxAllowed.toFixed(1));
    changedInput.value = newVal;
  }

  updateTotalAllocation();
}

function updateTotalAllocation() {
  let total = 0;
  document.querySelectorAll('.target-input').forEach((input) => {
    if (!input.disabled) {
      total += parseFloat(input.value) || 0;
    }
  });

  const el = document.getElementById('totalAllocation');
  el.textContent = `Total: ${total.toFixed(1)}%`;
  el.className = 'total-allocation';

  if (Math.abs(total - 100) < 0.05) {
    el.classList.add('ok');
  } else if (total > 100) {
    el.classList.add('over');
  } else {
    el.classList.add('under');
  }

  // Disable save button if over 100%
  const saveBtn = document.getElementById('saveTargetsBtn');
  if (saveBtn) {
    saveBtn.disabled = total > 100.05;
  }
}

// --- Save targets ---
async function saveTargets() {
  // Check total doesn't exceed 100%
  let total = 0;
  document.querySelectorAll('.target-input:not(:disabled)').forEach((input) => {
    total += parseFloat(input.value) || 0;
  });
  if (total > 100.05) return;

  const newAllocations = {};
  document.querySelectorAll('.target-input:not(:disabled)').forEach((input) => {
    const val = parseFloat(input.value);
    if (val > 0) {
      newAllocations[input.dataset.ticker] = val;
    }
  });
  targetAllocations = newAllocations;
  await Storage.saveActiveAllocations(targetAllocations);
  renderTargets();
}

// --- Equal weight ---
function setEqualWeight() {
  const tickers = new Set([
    ...holdings.map((h) => h.ticker),
    ...Object.keys(targetAllocations),
  ]);

  const filtered = [...tickers].filter((t) => !settings.excludedTickers.includes(t));
  const weight = filtered.length > 0 ? (100 / filtered.length).toFixed(1) : 0;

  document.querySelectorAll('.target-input').forEach((input) => {
    if (filtered.includes(input.dataset.ticker)) {
      input.value = weight;
    } else {
      input.value = 0;
    }
  });

  updateTotalAllocation();
}

// --- Add new ticker ---
function addNewTicker() {
  const input = document.getElementById('newTickerInput');
  const ticker = input.value.trim().toUpperCase();
  if (!ticker) return;

  if (holdings.some((h) => h.ticker === ticker) || targetAllocations[ticker] !== undefined) {
    input.value = '';
    return;
  }

  targetAllocations[ticker] = 0;
  input.value = '';
  renderTargets();
}

// --- Calculate rebalance ---
async function calculateRebalance() {
  // Read current target inputs
  const currentTargets = {};
  document.querySelectorAll('.target-input').forEach((input) => {
    const val = parseFloat(input.value);
    if (val > 0) {
      currentTargets[input.dataset.ticker] = val;
    }
  });

  // If no targets set, use saved ones
  const targets = Object.keys(currentTargets).length > 0 ? currentTargets : targetAllocations;

  if (Object.keys(targets).length === 0) {
    showStatus('Set target allocations first in the Targets tab.', true);
    return;
  }

  const newMoneyAmount = parseFloat(document.getElementById('newMoneyAmount').value) || 0;

  const result = Rebalance.calculate(holdings, targets, {
    mode: rebalanceMode,
    newMoneyAmount,
    excludedTickers: settings.excludedTickers,
  });

  // Save to storage so it persists across popup opens
  await Storage.saveRebalanceResults(result);

  renderRebalanceResults(result, Date.now());
}

// --- Load cached rebalance results on startup ---
async function loadCachedRebalance() {
  const cached = await Storage.getRebalanceResults();
  if (cached && cached.trades) {
    renderRebalanceResults(cached, cached.savedAt);
  }
}

function renderRebalanceResults(result, timestamp) {
  hideStatus();

  const summaryEl = document.getElementById('rebalanceSummary');
  let summaryHtml = `
    <div class="summary-item">
      <div class="label">Portfolio</div>
      <div class="value">${formatCurrency(result.summary.totalValue)}</div>
    </div>
  `;

  if (result.summary.newMoney !== undefined) {
    summaryHtml += `
      <div class="summary-item">
        <div class="label">New Money</div>
        <div class="value">${formatCurrency(result.summary.newMoney)}</div>
      </div>
    `;
  }

  if (result.summary.unallocatedPct > 0.05) {
    summaryHtml += `
      <div class="summary-item">
        <div class="label">Unallocated</div>
        <div class="value" style="color:#e36209">${result.summary.unallocatedPct.toFixed(1)}%</div>
      </div>
    `;
  }

  if (timestamp) {
    summaryHtml += `
      <div class="summary-item">
        <div class="label">Calculated</div>
        <div class="value" style="font-size:12px;color:#888;">${formatTimeAgo(timestamp)}</div>
      </div>
    `;
  }

  summaryEl.innerHTML = summaryHtml;

  const tbody = document.getElementById('rebalanceBody');
  tbody.innerHTML = '';

  if (result.trades.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#888;padding:16px;">Portfolio is already balanced!</td></tr>';
    return;
  }

  for (const trade of result.trades) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>
        <span class="ticker">${escapeHtml(trade.ticker)}</span>
        <span class="type-badge ${trade.type}">${trade.type}</span>
      </td>
      <td class="trade-${trade.action.toLowerCase()}">${trade.action}</td>
      <td>${trade.shares > 0 ? formatShares(trade.shares) : '-'}</td>
      <td>${formatCurrency(trade.dollarAmount)}</td>
      <td>${trade.currentPct.toFixed(1)}%</td>
      <td>${trade.targetPct.toFixed(1)}%</td>
    `;
    tbody.appendChild(tr);
  }
}

// --- Profile management ---
async function loadProfiles() {
  const profiles = await Storage.getProfiles();
  const active = await Storage.getActiveProfile();
  const select = document.getElementById('profileSelect');
  select.innerHTML = '';

  if (Object.keys(profiles).length === 0) {
    await Storage.saveProfile('default', {});
  }

  const updated = await Storage.getProfiles();
  for (const name of Object.keys(updated)) {
    const opt = document.createElement('option');
    opt.value = name;
    opt.textContent = name;
    if (name === active) opt.selected = true;
    select.appendChild(opt);
  }

  targetAllocations = (await Storage.getActiveAllocations()) || {};
}

async function switchProfile() {
  const name = document.getElementById('profileSelect').value;
  await Storage.setActiveProfile(name);
  targetAllocations = (await Storage.getActiveAllocations()) || {};
  renderTargets();
}

async function createNewProfile() {
  const name = prompt('Profile name:');
  if (!name || !name.trim()) return;
  await Storage.saveProfile(name.trim(), {});
  await Storage.setActiveProfile(name.trim());
  await loadProfiles();
  targetAllocations = {};
  renderTargets();
}

async function deleteCurrentProfile() {
  const name = document.getElementById('profileSelect').value;
  if (name === 'default') return;
  if (!confirm(`Delete profile "${name}"?`)) return;
  await Storage.deleteProfile(name);
  await Storage.setActiveProfile('default');
  await loadProfiles();
  targetAllocations = (await Storage.getActiveAllocations()) || {};
  renderTargets();
}

// --- Settings ---
async function loadSettings() {
  settings = await Storage.getSettings();
}

// --- Status helpers ---
function showStatus(msg, isError = false) {
  const el = document.getElementById('statusMsg');
  el.style.display = 'block';
  el.className = isError ? 'status error' : 'status';
  // Support multi-line messages (newlines → <br>)
  el.innerHTML = escapeHtml(msg).replace(/\n/g, '<br>');
}

function hideStatus() {
  document.getElementById('statusMsg').style.display = 'none';
}

// --- Utility ---
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
