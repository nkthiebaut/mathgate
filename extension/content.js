// Only run once per page
if (!window.mathGateInjected) {
  window.mathGateInjected = true;

  // Generate random 2-digit numbers (10-99)
  function randomTwoDigit() {
    return Math.floor(Math.random() * 90) + 10;
  }

  const num1 = randomTwoDigit();
  const num2 = randomTwoDigit();
  const correctAnswer = num1 * num2;

  // Create overlay
  const overlay = document.createElement('div');
  overlay.id = 'mathgate-overlay';
  overlay.innerHTML = `
    <div id="mathgate-container">
      <h1>MathGate</h1>
      <p class="mathgate-subtitle">Solve this problem to access the page</p>
      <div class="mathgate-problem">
        <span class="mathgate-num">${num1}</span>
        <span class="mathgate-operator">&times;</span>
        <span class="mathgate-num">${num2}</span>
        <span class="mathgate-equals">=</span>
        <span class="mathgate-answer">?</span>
      </div>
      <input type="number" id="mathgate-input" placeholder="Your answer" autofocus>
      <button id="mathgate-submit">Submit</button>
      <p id="mathgate-error" class="mathgate-error"></p>
      <p class="mathgate-hint">This helps you pause and consider if you really want to visit this site.</p>
    </div>
  `;

  // Add overlay to page
  document.documentElement.appendChild(overlay);

  // Focus input when loaded
  setTimeout(() => {
    const input = document.getElementById('mathgate-input');
    if (input) input.focus();
  }, 100);

  // Handle submission
  function checkAnswer() {
    const input = document.getElementById('mathgate-input');
    const error = document.getElementById('mathgate-error');
    const userAnswer = parseInt(input.value, 10);

    if (isNaN(userAnswer)) {
      error.textContent = 'Please enter a number';
      return;
    }

    if (userAnswer === correctAnswer) {
      overlay.classList.add('mathgate-fade-out');
      document.body.style.overflow = '';
      setTimeout(() => {
        overlay.remove();
      }, 300);
    } else {
      error.textContent = 'Incorrect. Try again!';
      input.value = '';
      input.focus();
    }
  }

  document.getElementById('mathgate-submit').addEventListener('click', checkAnswer);
  document.getElementById('mathgate-input').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      checkAnswer();
    }
  });

  // Prevent scrolling on the background
  document.body.style.overflow = 'hidden';
}
