const Rebalance = {
  /**
   * Calculate rebalancing trades.
   * @param {Array} holdings - [{ticker, shares, price, value, type}]
   * @param {Object} targetAllocations - {ticker: targetPercent (0-100)}
   * @param {Object} options - {mode: 'full'|'newMoney', newMoneyAmount: number, excludedTickers: []}
   * @returns {Object} {trades: [{ticker, action, shares, dollarAmount, currentPct, targetPct}], summary: {...}}
   */
  calculate(holdings, targetAllocations, options = {}) {
    const { mode = 'full', newMoneyAmount = 0, excludedTickers = [] } = options;

    const activeHoldings = holdings.filter(
      (h) => !excludedTickers.includes(h.ticker)
    );
    const excludedHoldings = holdings.filter((h) =>
      excludedTickers.includes(h.ticker)
    );

    const totalValue = holdings.reduce((sum, h) => sum + h.value, 0);
    const excludedValue = excludedHoldings.reduce(
      (sum, h) => sum + h.value,
      0
    );
    const activeValue = totalValue - excludedValue;

    if (mode === 'newMoney') {
      return this._calculateNewMoney(
        activeHoldings,
        targetAllocations,
        activeValue,
        newMoneyAmount
      );
    }

    return this._calculateFull(
      activeHoldings,
      targetAllocations,
      activeValue
    );
  },

  _calculateFull(holdings, targetAllocations, totalValue) {
    const holdingsMap = {};
    for (const h of holdings) {
      holdingsMap[h.ticker] = h;
    }

    // Include tickers that are in targets but not in current holdings
    const allTickers = new Set([
      ...holdings.map((h) => h.ticker),
      ...Object.keys(targetAllocations),
    ]);

    const trades = [];
    let totalTargetPct = 0;

    for (const ticker of allTickers) {
      const holding = holdingsMap[ticker];
      const currentValue = holding ? holding.value : 0;
      const currentPct = totalValue > 0 ? (currentValue / totalValue) * 100 : 0;
      const targetPct = targetAllocations[ticker] || 0;
      totalTargetPct += targetPct;

      const targetValue = (targetPct / 100) * totalValue;
      const diff = targetValue - currentValue;
      const price = holding ? holding.price : 0;

      if (Math.abs(diff) < 0.01) continue;

      trades.push({
        ticker,
        action: diff > 0 ? 'BUY' : 'SELL',
        dollarAmount: Math.abs(diff),
        shares: price > 0 ? Math.abs(diff) / price : 0,
        currentPct,
        targetPct,
        currentValue,
        targetValue,
        price,
        type: holding?.type || 'stock',
      });
    }

    trades.sort((a, b) => b.dollarAmount - a.dollarAmount);

    return {
      trades,
      summary: {
        totalValue,
        totalTargetPct,
        unallocatedPct: 100 - totalTargetPct,
      },
    };
  },

  _calculateNewMoney(holdings, targetAllocations, currentValue, newMoney) {
    const futureTotal = currentValue + newMoney;
    const holdingsMap = {};
    for (const h of holdings) {
      holdingsMap[h.ticker] = h;
    }

    const allTickers = new Set([
      ...holdings.map((h) => h.ticker),
      ...Object.keys(targetAllocations),
    ]);

    const trades = [];
    let totalTargetPct = 0;
    let allocated = 0;

    // Calculate how much each position needs to reach target in the future portfolio
    const needs = [];
    for (const ticker of allTickers) {
      const holding = holdingsMap[ticker];
      const currentVal = holding ? holding.value : 0;
      const targetPct = targetAllocations[ticker] || 0;
      totalTargetPct += targetPct;
      const targetValue = (targetPct / 100) * futureTotal;
      const deficit = targetValue - currentVal;

      if (deficit > 0) {
        needs.push({ ticker, deficit, targetPct, currentVal, holding });
      }
    }

    // Allocate new money proportionally to deficits
    const totalDeficit = needs.reduce((sum, n) => sum + n.deficit, 0);

    for (const need of needs) {
      const allocation =
        totalDeficit > 0
          ? Math.min(need.deficit, (need.deficit / totalDeficit) * newMoney)
          : 0;

      if (allocation < 0.01) continue;

      allocated += allocation;
      const price = need.holding ? need.holding.price : 0;
      const currentPct =
        currentValue > 0 ? (need.currentVal / currentValue) * 100 : 0;

      trades.push({
        ticker: need.ticker,
        action: 'BUY',
        dollarAmount: allocation,
        shares: price > 0 ? allocation / price : 0,
        currentPct,
        targetPct: need.targetPct,
        currentValue: need.currentVal,
        targetValue: (need.targetPct / 100) * futureTotal,
        price,
        type: need.holding?.type || 'stock',
      });
    }

    trades.sort((a, b) => b.dollarAmount - a.dollarAmount);

    return {
      trades,
      summary: {
        totalValue: currentValue,
        futureTotal,
        newMoney,
        allocated,
        unallocated: newMoney - allocated,
        totalTargetPct,
        unallocatedPct: 100 - totalTargetPct,
      },
    };
  },
};
