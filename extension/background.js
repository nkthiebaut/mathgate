// Initialize extension on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(['urlPatterns'], (result) => {
    if (!result.urlPatterns) {
      chrome.storage.sync.set({ urlPatterns: [] });
    }
  });
  // Initialize visit tracking storage
  chrome.storage.local.set({ visitData: {}, lastReset: Date.now() });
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

// Extract domain from URL
function getDomain(url) {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname;
  } catch {
    return null;
  }
}

// Tracking state
let activeTabInfo = {
  tabId: null,
  domain: null,
  startTime: null
};

// Configuration for "distracting" behavior detection
const BRIEF_VISIT_THRESHOLD_MS = 2 * 60 * 1000; // 2 minutes
const MIN_VISITS_FOR_SUGGESTION = 3; // At least 3 visits per day
const DAY_MS = 24 * 60 * 60 * 1000;

// Domains to ignore (browser pages, search engines, etc.)
const IGNORED_DOMAINS = [
  'newtab',
  'extensions',
  'settings',
  'google.com',
  'www.google.com',
  'bing.com',
  'www.bing.com',
  'duckduckgo.com',
  'localhost'
];

// Record a visit to storage
async function recordVisit(domain, durationMs) {
  if (!domain || IGNORED_DOMAINS.some(d => domain.includes(d))) {
    return;
  }

  const data = await chrome.storage.local.get(['visitData', 'lastReset']);
  let visitData = data.visitData || {};
  const lastReset = data.lastReset || Date.now();

  // Reset data if it's a new day
  if (Date.now() - lastReset > DAY_MS) {
    visitData = {};
    await chrome.storage.local.set({ lastReset: Date.now() });
  }

  // Initialize domain entry if needed
  if (!visitData[domain]) {
    visitData[domain] = {
      visits: [],
      totalDuration: 0
    };
  }

  // Record the visit
  visitData[domain].visits.push({
    timestamp: Date.now(),
    duration: durationMs
  });
  visitData[domain].totalDuration += durationMs;

  await chrome.storage.local.set({ visitData });
}

// Finish tracking the current tab
async function finishTracking() {
  if (activeTabInfo.domain && activeTabInfo.startTime) {
    const duration = Date.now() - activeTabInfo.startTime;
    await recordVisit(activeTabInfo.domain, duration);
  }
  activeTabInfo = { tabId: null, domain: null, startTime: null };
}

// Start tracking a new tab
async function startTracking(tabId, url) {
  await finishTracking();

  const domain = getDomain(url);
  if (domain) {
    activeTabInfo = {
      tabId,
      domain,
      startTime: Date.now()
    };
  }
}

// Get suggested distracting sites
async function getSuggestions() {
  const [localData, syncData] = await Promise.all([
    chrome.storage.local.get(['visitData']),
    chrome.storage.sync.get(['urlPatterns'])
  ]);

  const visitData = localData.visitData || {};
  const existingPatterns = syncData.urlPatterns || [];

  const suggestions = [];

  for (const [domain, data] of Object.entries(visitData)) {
    // Skip if already in blocklist
    if (existingPatterns.some(p => domain.includes(p.replace(/\*/g, '')) || p.includes(domain))) {
      continue;
    }

    const visitCount = data.visits.length;
    const avgDuration = data.totalDuration / visitCount;
    const briefVisits = data.visits.filter(v => v.duration < BRIEF_VISIT_THRESHOLD_MS).length;

    // Suggest if: multiple visits AND most are brief
    if (visitCount >= MIN_VISITS_FOR_SUGGESTION && briefVisits >= visitCount * 0.5) {
      suggestions.push({
        domain,
        visitCount,
        avgDuration: Math.round(avgDuration / 1000), // in seconds
        briefVisitRatio: Math.round((briefVisits / visitCount) * 100)
      });
    }
  }

  // Sort by visit count (most visited first)
  suggestions.sort((a, b) => b.visitCount - a.visitCount);

  return suggestions.slice(0, 5); // Return top 5 suggestions
}

// Listen for tab activation changes
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (tab.url) {
      await startTracking(activeInfo.tabId, tab.url);
    }
  } catch (err) {
    // Tab might not exist anymore
  }
});

// Listen for URL changes in the active tab
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  // Handle URL pattern matching for math gate
  if (changeInfo.status === 'loading' && tab.url) {
    chrome.storage.sync.get(['urlPatterns'], async (result) => {
      const patterns = result.urlPatterns || [];
      if (patterns.length > 0 && urlMatchesPatterns(tab.url, patterns)) {
        try {
          await chrome.scripting.insertCSS({
            target: { tabId: tabId },
            files: ['content.css']
          });
          await chrome.scripting.executeScript({
            target: { tabId: tabId },
            files: ['content.js']
          });
        } catch (err) {
          console.log('Could not inject script:', err.message);
        }
      }
    });
  }

  // Track navigation within active tab
  if (changeInfo.url && tabId === activeTabInfo.tabId) {
    await startTracking(tabId, changeInfo.url);
  }
});

// Listen for tab close
chrome.tabs.onRemoved.addListener(async (tabId) => {
  if (tabId === activeTabInfo.tabId) {
    await finishTracking();
  }
});

// Listen for window focus changes
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    // Browser lost focus
    await finishTracking();
  } else {
    // Browser gained focus, start tracking active tab
    try {
      const [tab] = await chrome.tabs.query({ active: true, windowId });
      if (tab && tab.url) {
        await startTracking(tab.id, tab.url);
      }
    } catch (err) {
      // Ignore errors
    }
  }
});

// Handle messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getSuggestions') {
    getSuggestions().then(sendResponse);
    return true; // Keep channel open for async response
  }
});
