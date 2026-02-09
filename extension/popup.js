document.addEventListener('DOMContentLoaded', () => {
  const patternInput = document.getElementById('patternInput');
  const addBtn = document.getElementById('addBtn');
  const patternList = document.getElementById('patternList');
  const emptyMessage = document.getElementById('emptyMessage');

  // Load existing patterns
  loadPatterns();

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
      });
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
});
