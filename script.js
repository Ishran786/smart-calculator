(() => {
  'use strict';

  const MAX_DIGITS = 12;
  const OP_SYMBOLS = { '+': '+', '-': '−', '*': '×', '/': '÷' };

  const state = {
    current: '0',
    previous: null,
    operator: null,
    waitingForOperand: false,
    memory: 0,
    error: false,
    history: [],
    lastRepeat: null, // Supports pressing '=' repeatedly
  };

  // DOM References
  const el = {
    display: document.getElementById('display'),
    expression: document.getElementById('expression'),
    memIndicator: document.getElementById('memIndicator'),
    errIndicator: document.getElementById('errIndicator'),
    copyToast: document.getElementById('copyToast'),
    screen: document.getElementById('screen'),
    keypad: document.querySelector('.calculator'),
    historyPanel: document.getElementById('historyPanel'),
    historyList: document.getElementById('historyList'),
    historyToggle: document.getElementById('historyToggle'),
    clearHistory: document.getElementById('clearHistory'),
    themeToggle: document.getElementById('themeToggle'),
    opButtons: document.querySelectorAll('[data-op]'),
  };

  // Normalize floating-point artifacts (e.g., 0.1 + 0.2 -> 0.3)
  function normalize(num) {
    if (!Number.isFinite(num)) return null;
    if (Math.abs(num) < 1e-12) return 0;
    return parseFloat(num.toPrecision(12));
  }

  function formatDisplay(raw) {
    if (state.error) return 'Cannot divide';
    if (raw.includes('e')) return raw;

    const isNegative = raw.startsWith('-');
    const clean = isNegative ? raw.slice(1) : raw;
    const [intPart, decPart] = clean.split('.');

    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const sign = isNegative ? '-' : '';
    return decPart !== undefined ? `${sign}${formattedInt}.${decPart}` : `${sign}${formattedInt}`;
  }

  function toRawString(num) {
    const clean = normalize(num);
    if (clean === null) return null;
    if (Math.abs(clean) >= 1e12 || (Math.abs(clean) > 0 && Math.abs(clean) < 1e-6)) {
      return clean.toExponential(5).replace(/\.?0+e/, 'e');
    }
    return String(clean);
  }

  function calculate(a, b, op) {
    switch (op) {
      case '+': return normalize(a + b);
      case '-': return normalize(a - b);
      case '*': return normalize(a * b);
      case '/': return b === 0 ? null : normalize(a / b);
      default:  return b;
    }
  }

  function fitFontSize() {
    const len = el.display.textContent.length;
    if (len > 15) el.display.style.fontSize = '1.35rem';
    else if (len > 12) el.display.style.fontSize = '1.65rem';
    else if (len > 9) el.display.style.fontSize = '1.95rem';
    else el.display.style.fontSize = '2.3rem';
  }

  function render() {
    el.display.textContent = formatDisplay(state.current);
    fitFontSize();

    if (state.error) {
      el.expression.textContent = 'Error';
    } else if (state.previous !== null && state.operator) {
      el.expression.textContent = `${formatDisplay(String(state.previous))} ${OP_SYMBOLS[state.operator]}`;
    } else {
      el.expression.innerHTML = '&nbsp;';
    }

    el.memIndicator.classList.toggle('active', state.memory !== 0);
    el.errIndicator.classList.toggle('active', state.error);

    el.opButtons.forEach((btn) => {
      const isActive = state.operator === btn.dataset.op && state.waitingForOperand && !state.error;
      btn.classList.toggle('active-op', isActive);
    });
  }

  function pushHistory(expr, result) {
    state.history.unshift({ expr, result });
    if (state.history.length > 20) state.history.pop();
    renderHistory();
  }

  function renderHistory() {
    if (state.history.length === 0) {
      el.historyList.innerHTML = '<li class="history-empty">No calculations yet</li>';
      return;
    }

    el.historyList.innerHTML = state.history
      .map(
        (item, idx) =>
          `<li class="history-item" data-index="${idx}" title="Load result">
            <span class="h-expr">${item.expr} =</span>
            <span class="h-res">${formatDisplay(item.result)}</span>
          </li>`
      )
      .join('');
  }

  function resetErrorIfNeeded() {
    if (state.error) {
      state.error = false;
      state.current = '0';
      state.previous = null;
      state.operator = null;
      state.waitingForOperand = false;
    }
  }

  // Input Actions
  function inputDigit(digit) {
    resetErrorIfNeeded();
    state.lastRepeat = null;

    if (state.waitingForOperand) {
      state.current = digit;
      state.waitingForOperand = false;
    } else {
      const digitCount = state.current.replace(/[^0-9]/g, '').length;
      if (digitCount >= MAX_DIGITS) return;
      state.current = state.current === '0' ? digit : state.current + digit;
    }
    render();
  }

  function inputDecimal() {
    resetErrorIfNeeded();
    state.lastRepeat = null;

    if (state.waitingForOperand) {
      state.current = '0.';
      state.waitingForOperand = false;
    } else if (!state.current.includes('.')) {
      state.current += '.';
    }
    render();
  }

  function setOperator(nextOp) {
    if (state.error) return;
    state.lastRepeat = null;

    const currentVal = parseFloat(state.current);

    if (state.previous !== null && state.operator && !state.waitingForOperand) {
      const result = calculate(state.previous, currentVal, state.operator);
      if (result === null) {
        triggerError();
        return;
      }
      const rawRes = toRawString(result);
      pushHistory(
        `${formatDisplay(String(state.previous))} ${OP_SYMBOLS[state.operator]} ${formatDisplay(state.current)}`,
        rawRes
      );
      state.previous = result;
      state.current = rawRes;
    } else {
      state.previous = currentVal;
    }

    state.operator = nextOp;
    state.waitingForOperand = true;
    render();
  }

  function evaluate() {
    if (state.error) return;

    let a, b, op;
    if (state.operator && state.previous !== null) {
      a = state.previous;
      b = parseFloat(state.current);
      op = state.operator;
      state.lastRepeat = { b, op };
    } else if (state.lastRepeat) {
      a = parseFloat(state.current);
      b = state.lastRepeat.b;
      op = state.lastRepeat.op;
    } else {
      return;
    }

    const result = calculate(a, b, op);
    if (result === null) {
      triggerError();
      return;
    }

    const rawRes = toRawString(result);
    pushHistory(
      `${formatDisplay(String(a))} ${OP_SYMBOLS[op]} ${formatDisplay(String(b))}`,
      rawRes
    );

    state.current = rawRes;
    state.previous = null;
    state.operator = null;
    state.waitingForOperand = true;
    render();
  }

  function triggerError() {
    state.error = true;
    state.previous = null;
    state.operator = null;
    state.waitingForOperand = true;
    state.lastRepeat = null;
    render();
  }

  function clearAll() {
    state.current = '0';
    state.previous = null;
    state.operator = null;
    state.waitingForOperand = false;
    state.error = false;
    state.lastRepeat = null;
    render();
  }

  function backspace() {
    if (state.error) return clearAll();
    if (state.waitingForOperand) return;

    if (state.current.length <= 1 || (state.current.length === 2 && state.current.startsWith('-'))) {
      state.current = '0';
    } else {
      state.current = state.current.slice(0, -1);
    }
    render();
  }

  function negate() {
    if (state.error || state.current === '0') return;
    state.current = state.current.startsWith('-') ? state.current.slice(1) : `-${state.current}`;
    render();
  }

  function percent() {
    if (state.error) return;
    const val = parseFloat(state.current);
    const result = state.previous !== null && (state.operator === '+' || state.operator === '-')
      ? state.previous * (val / 100)
      : val / 100;

    state.current = toRawString(result) ?? '0';
    state.waitingForOperand = true;
    render();
  }

  function handleMemory(action) {
    if (state.error) return;
    const val = parseFloat(state.current);

    switch (action) {
      case 'mc':
        state.memory = 0;
        break;
      case 'mr':
        state.current = toRawString(state.memory) ?? '0';
        state.waitingForOperand = true;
        break;
      case 'm-add':
        state.memory = normalize(state.memory + val) ?? state.memory;
        state.waitingForOperand = true;
        break;
      case 'm-sub':
        state.memory = normalize(state.memory - val) ?? state.memory;
        state.waitingForOperand = true;
        break;
    }
    render();
  }

  // Click Delegation
  el.keypad.addEventListener('click', (e) => {
    const btn = e.target.closest('button.key');
    if (!btn) return;

    if (btn.dataset.num !== undefined) return inputDigit(btn.dataset.num);
    if (btn.dataset.op) return setOperator(btn.dataset.op);

    switch (btn.dataset.action) {
      case 'decimal':   return inputDecimal();
      case 'equals':    return evaluate();
      case 'clear':     return clearAll();
      case 'backspace': return backspace();
      case 'negate':    return negate();
      case 'percent':   return percent();
      case 'mc':
      case 'mr':
      case 'm-add':
      case 'm-sub':     return handleMemory(btn.dataset.action);
    }
  });

  // History Panel & Loading Past Results
  el.historyToggle.addEventListener('click', () => {
    const isOpen = el.historyPanel.classList.toggle('open');
    el.historyToggle.setAttribute('aria-expanded', String(isOpen));
  });

  el.clearHistory.addEventListener('click', () => {
    state.history = [];
    renderHistory();
  });

  el.historyList.addEventListener('click', (e) => {
    const item = e.target.closest('.history-item');
    if (!item) return;
    const entry = state.history[Number(item.dataset.index)];
    if (!entry) return;
    state.error = false;
    state.current = entry.result;
    state.waitingForOperand = true;
    render();
  });

  // Theme Toggle (persisted)
  if (localStorage.getItem('procalc-theme') === 'light') {
    document.body.classList.add('theme-light');
  }

  el.themeToggle.addEventListener('click', () => {
    const isLight = document.body.classList.toggle('theme-light');
    localStorage.setItem('procalc-theme', isLight ? 'light' : 'dark');
  });

  // Click Screen to Copy
  let toastTimer = null;
  el.screen.addEventListener('click', async () => {
    if (state.error) return;
    try {
      await navigator.clipboard.writeText(state.current);
      el.copyToast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.copyToast.classList.remove('show'), 1200);
    } catch {
      // Clipboard API unavailable (e.g., insecure context)
    }
  });

  // Keyboard Support + Visual Key Press Feedback
  function flashKey(selector) {
    const btn = document.querySelector(selector);
    if (!btn) return;
    btn.classList.add('pressed');
    setTimeout(() => btn.classList.remove('pressed'), 100);
  }

  document.addEventListener('keydown', (e) => {
    const { key } = e;

    if (/^[0-9]$/.test(key)) {
      inputDigit(key);
      flashKey(`[data-num="${key}"]`);
    } else if (key === '.') {
      inputDecimal();
      flashKey('[data-action="decimal"]');
    } else if (['+', '-', '*', '/'].includes(key)) {
      e.preventDefault();
      setOperator(key);
      flashKey(`[data-op="${key}"]`);
    } else if (key === 'Enter' || key === '=') {
      e.preventDefault();
      evaluate();
      flashKey('[data-action="equals"]');
    } else if (key === 'Backspace') {
      backspace();
      flashKey('[data-action="backspace"]');
    } else if (key === 'Escape' || key.toLowerCase() === 'c') {
      clearAll();
      flashKey('[data-action="clear"]');
    } else if (key === '%') {
      percent();
      flashKey('[data-action="percent"]');
    }
  });

  render();
})();
