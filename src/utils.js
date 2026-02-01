function formatCurrency(amount) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(amount);
}

function formatPercent(value) {
  return (value * 100).toFixed(2) + '%';
}

function formatShares(shares) {
  if (shares === Math.floor(shares)) return shares.toString();
  return shares.toFixed(6).replace(/0+$/, '');
}
