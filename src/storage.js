const Storage = {
  async getProfiles() {
    const result = await chrome.storage.local.get('profiles');
    return result.profiles || {};
  },

  async saveProfile(name, allocations) {
    const profiles = await this.getProfiles();
    profiles[name] = {
      allocations,
      updatedAt: Date.now(),
    };
    await chrome.storage.local.set({ profiles });
  },

  async deleteProfile(name) {
    const profiles = await this.getProfiles();
    delete profiles[name];
    await chrome.storage.local.set({ profiles });
  },

  async getActiveProfile() {
    const result = await chrome.storage.local.get('activeProfile');
    return result.activeProfile || 'default';
  },

  async setActiveProfile(name) {
    await chrome.storage.local.set({ activeProfile: name });
  },

  async getActiveAllocations() {
    const name = await this.getActiveProfile();
    const profiles = await this.getProfiles();
    return profiles[name]?.allocations || {};
  },

  async saveActiveAllocations(allocations) {
    const name = await this.getActiveProfile();
    await this.saveProfile(name, allocations);
  },

  async getSettings() {
    const result = await chrome.storage.local.get('settings');
    return result.settings || { excludedTickers: [], newMoneyAmount: 0 };
  },

  async saveSettings(settings) {
    await chrome.storage.local.set({ settings });
  },

  // --- Portfolio data persistence ---

  async savePortfolio(data) {
    await chrome.storage.local.set({
      portfolio: {
        holdings: data.holdings,
        totalValue: data.totalValue,
        categories: data.categories,
        cash: data.cash,
        savedAt: Date.now(),
      },
    });
  },

  async getPortfolio() {
    const result = await chrome.storage.local.get('portfolio');
    return result.portfolio || null;
  },

  async clearPortfolio() {
    await chrome.storage.local.remove('portfolio');
  },

  // --- Rebalance results persistence ---

  async saveRebalanceResults(result) {
    await chrome.storage.local.set({
      rebalanceResults: {
        ...result,
        savedAt: Date.now(),
      },
    });
  },

  async getRebalanceResults() {
    const result = await chrome.storage.local.get('rebalanceResults');
    return result.rebalanceResults || null;
  },

  async clearRebalanceResults() {
    await chrome.storage.local.remove('rebalanceResults');
  },
};
