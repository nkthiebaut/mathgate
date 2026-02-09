// Initialize extension on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(['urlPatterns'], (result) => {
    if (!result.urlPatterns) {
      chrome.storage.sync.set({ urlPatterns: [] });
    }
  });
});

// Convert user pattern to regex
function patternToRegex(pattern) {
  // Escape special regex characters except *
  let escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  // Convert * to .*
  escaped = escaped.replace(/\*/g, '.*');
  // If pattern doesn't start with protocol, match any protocol
  if (!escaped.startsWith('http')) {
    escaped = '.*' + escaped;
  }
  return new RegExp(escaped, 'i');
}

// Check if URL matches any pattern
function urlMatchesPatterns(url, patterns) {
  return patterns.some(pattern => patternToRegex(pattern).test(url));
}

// Inject content script when navigating to matching URLs
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'loading' && tab.url) {
    chrome.storage.sync.get(['urlPatterns'], async (result) => {
      const patterns = result.urlPatterns || [];
      if (patterns.length > 0 && urlMatchesPatterns(tab.url, patterns)) {
        try {
          // Inject CSS first
          await chrome.scripting.insertCSS({
            target: { tabId: tabId },
            files: ['content.css']
          });
          // Then inject the content script
          await chrome.scripting.executeScript({
            target: { tabId: tabId },
            files: ['content.js']
          });
        } catch (err) {
          // Ignore errors for chrome:// URLs and other restricted pages
          console.log('Could not inject script:', err.message);
        }
      }
    });
  }
});
