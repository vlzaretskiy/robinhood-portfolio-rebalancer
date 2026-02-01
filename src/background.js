// Service worker: relays messages between content script and popup

let portfolioData = null;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_PORTFOLIO') {
    // Always request fresh data from content script (no cache by default)
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs[0];
      if (!tab || !tab.url || !tab.url.includes('robinhood.com')) {
        sendResponse({
          error: 'NOT_ROBINHOOD',
          message: 'No active Robinhood tab found. Open robinhood.com first.',
        });
        return;
      }

      chrome.tabs.sendMessage(
        tab.id,
        { type: 'REQUEST_PORTFOLIO' },
        (response) => {
          if (chrome.runtime.lastError) {
            sendResponse({
              error: 'CONNECTION_FAILED',
              message: 'Could not connect to Robinhood tab. Try refreshing the page.',
            });
          } else if (response?.error) {
            sendResponse(response);
          } else if (response?.data) {
            portfolioData = response.data;
            sendResponse({ data: portfolioData });
          } else {
            sendResponse({
              error: 'NO_DATA',
              message: 'No portfolio data found.',
            });
          }
        }
      );
    });
    return true; // keep channel open for async response
  }

  if (message.type === 'GET_CACHED_PORTFOLIO') {
    sendResponse({ data: portfolioData });
    return;
  }

  if (message.type === 'CLEAR_CACHE') {
    portfolioData = null;
    sendResponse({ ok: true });
    return;
  }
});
