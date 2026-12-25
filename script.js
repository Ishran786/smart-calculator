
const display = document.getElementById("display");
const buttons = document.querySelector(".buttons");
const historyList = document.getElementById("history-list");
const themeToggle = document.getElementById("theme-toggle");

let expression = "";
let history = [];

function updateDisplay() {
    display.value = expression || "0";
}

function calculate() {
    if (!expression) return;

    try {
        const safeExpression = expression.replace(/%/g, "/100");

        if (!/^[0-9+\-*/().\s]+$/.test(safeExpression)) {
            throw new Error("Invalid expression");
        }

        const result = Function(
            '"use strict"; return (' + safeExpression + ')'
        )();

        if (!Number.isFinite(result)) {
            throw new Error("Invalid calculation");
        }

        const formattedResult = Number(result.toPrecision(12));

        history.unshift(`${expression} = ${formattedResult}`);

        if (history.length > 5) {
            history.pop();
        }

        renderHistory();

        expression = String(formattedResult);
        updateDisplay();

    } catch {
        display.value = "Error";
        expression = "";
    }
}

function renderHistory() {
    historyList.innerHTML = "";

    history.forEach(item => {
        const li = document.createElement("li");
        li.textContent = item;
        historyList.appendChild(li);
    });
}

buttons.addEventListener("click", (event) => {
    const button = event.target.closest("button");

    if (!button) return;

    const action = button.dataset.action;
    const value = button.dataset.value;

    if (action === "clear") {
        expression = "";
        updateDisplay();
        return;
    }

    if (action === "delete") {
        expression = expression.slice(0, -1);
        updateDisplay();
        return;
    }

    if (action === "calculate") {
        calculate();
        return;
    }

    if (value) {
        if (expression.length >= 40) return;

        expression += value;
        updateDisplay();
    }
});

document.addEventListener("keydown", (event) => {
    const key = event.key;

    if (/^[0-9+\-*/%.()]$/.test(key)) {
        if (expression.length >= 40) return;

        expression += key;
        updateDisplay();
    }

    if (key === "Enter" || key === "=") {
        calculate();
    }

    if (key === "Backspace") {
        expression = expression.slice(0, -1);
        updateDisplay();
    }

    if (key === "Escape") {
        expression = "";
        updateDisplay();
    }
});

themeToggle.addEventListener("click", () => {
    document.body.classList.toggle("light-mode");

    themeToggle.textContent =
        document.body.classList.contains("light-mode")
        ? "☀️"
        : "🌙";
});

updateDisplay();
