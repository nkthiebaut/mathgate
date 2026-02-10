document.addEventListener('DOMContentLoaded', () => {
  const patternInput = document.getElementById('patternInput');
  const addBtn = document.getElementById('addBtn');
  const patternList = document.getElementById('patternList');
  const emptyMessage = document.getElementById('emptyMessage');
  const suggestionsSection = document.getElementById('suggestionsSection');
  const suggestionsList = document.getElementById('suggestionsList');

  // Load existing patterns and suggestions
  loadPatterns();
  loadSuggestions();

  // Add pattern on button click
  addBtn.addEventListener('click', addPattern);

  // Add pattern on Enter key
  patternInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      addPattern();
    }
  });

  function loadPatterns() {
    chrome.storage.sync.get(['urlPatterns'], (result) => {
      const patterns = result.urlPatterns || [];
      renderPatterns(patterns);
    });
  }

  function loadSuggestions() {
    chrome.runtime.sendMessage({ action: 'getSuggestions' }, (suggestions) => {
      if (chrome.runtime.lastError) {
        console.log('Could not get suggestions:', chrome.runtime.lastError.message);
        return;
      }
      renderSuggestions(suggestions || []);
    });
  }

  function addPattern() {
    const pattern = patternInput.value.trim();
    if (!pattern) return;

    chrome.storage.sync.get(['urlPatterns'], (result) => {
      const patterns = result.urlPatterns || [];

      // Check for duplicates
      if (patterns.includes(pattern)) {
        patternInput.value = '';
        return;
      }

      patterns.push(pattern);
      chrome.storage.sync.set({ urlPatterns: patterns }, () => {
        patternInput.value = '';
        renderPatterns(patterns);
        loadSuggestions(); // Refresh suggestions
      });
    });
  }

  function addPatternFromSuggestion(domain) {
    const pattern = `*${domain}*`;

    chrome.storage.sync.get(['urlPatterns'], (result) => {
      const patterns = result.urlPatterns || [];

      if (!patterns.includes(pattern)) {
        patterns.push(pattern);
        chrome.storage.sync.set({ urlPatterns: patterns }, () => {
          renderPatterns(patterns);
          loadSuggestions(); // Refresh suggestions
        });
      }
    });
  }

  function dismissSuggestion(domain) {
    // Store dismissed suggestions in local storage
    chrome.storage.local.get(['dismissedSuggestions'], (result) => {
      const dismissed = result.dismissedSuggestions || [];
      if (!dismissed.includes(domain)) {
        dismissed.push(domain);
        chrome.storage.local.set({ dismissedSuggestions: dismissed }, () => {
          loadSuggestions();
        });
      }
    });
  }

  function removePattern(patternToRemove) {
    chrome.storage.sync.get(['urlPatterns'], (result) => {
      const patterns = result.urlPatterns || [];
      const updatedPatterns = patterns.filter(p => p !== patternToRemove);
      chrome.storage.sync.set({ urlPatterns: updatedPatterns }, () => {
        renderPatterns(updatedPatterns);
      });
    });
  }

  function renderPatterns(patterns) {
    patternList.innerHTML = '';

    if (patterns.length === 0) {
      emptyMessage.style.display = 'block';
      return;
    }

    emptyMessage.style.display = 'none';

    patterns.forEach(pattern => {
      const li = document.createElement('li');
      li.className = 'pattern-item';

      const span = document.createElement('span');
      span.className = 'pattern-text';
      span.textContent = pattern;

      const removeBtn = document.createElement('button');
      removeBtn.className = 'remove-btn';
      removeBtn.textContent = 'Remove';
      removeBtn.addEventListener('click', () => removePattern(pattern));

      li.appendChild(span);
      li.appendChild(removeBtn);
      patternList.appendChild(li);
    });
  }

  function renderSuggestions(suggestions) {
    // Filter out dismissed suggestions
    chrome.storage.local.get(['dismissedSuggestions'], (result) => {
      const dismissed = result.dismissedSuggestions || [];
      const filtered = suggestions.filter(s => !dismissed.includes(s.domain));

      if (filtered.length === 0) {
        suggestionsSection.style.display = 'none';
        return;
      }

      suggestionsSection.style.display = 'block';
      suggestionsList.innerHTML = '';

      filtered.forEach(suggestion => {
        const li = document.createElement('li');
        li.className = 'suggestion-item';

        const info = document.createElement('div');
        info.className = 'suggestion-info';

        const domain = document.createElement('div');
        domain.className = 'suggestion-domain';
        domain.textContent = suggestion.domain;

        const stats = document.createElement('div');
        stats.className = 'suggestion-stats';
        stats.textContent = `${suggestion.visitCount} visits today, avg ${formatDuration(suggestion.avgDuration)}`;

        info.appendChild(domain);
        info.appendChild(stats);

        const addBtn = document.createElement('button');
        addBtn.className = 'add-suggestion-btn';
        addBtn.textContent = 'Block';
        addBtn.addEventListener('click', () => addPatternFromSuggestion(suggestion.domain));

        const dismissBtn = document.createElement('button');
        dismissBtn.className = 'dismiss-btn';
        dismissBtn.textContent = 'Ignore';
        dismissBtn.addEventListener('click', () => dismissSuggestion(suggestion.domain));

        li.appendChild(info);
        li.appendChild(addBtn);
        li.appendChild(dismissBtn);
        suggestionsList.appendChild(li);
      });
    });
  }

  function formatDuration(seconds) {
    if (seconds < 60) {
      return `${seconds}s`;
    }
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  }
});
