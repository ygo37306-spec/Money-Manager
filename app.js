const STORAGE_KEY = "moa-money-manager-v1";
const CURRENCY = new Intl.NumberFormat("ko-KR", {
  style: "currency",
  currency: "KRW",
  maximumFractionDigits: 0,
});
const DATE_FORMAT = new Intl.DateTimeFormat("ko-KR", {
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "short",
});
const SHORT_DATE_FORMAT = new Intl.DateTimeFormat("ko-KR", {
  month: "long",
  day: "numeric",
});
const JAR_EMOJIS = ["🌱", "✈️", "🎧", "🏠", "🐷", "🌼"];
const VIRTUAL_CAPITAL = 10_000_000;
const STOCKS = [
  { symbol: "005930", name: "삼성전자", sector: "반도체", price: 72_000 },
  { symbol: "000660", name: "SK하이닉스", sector: "반도체", price: 185_000 },
  { symbol: "035420", name: "NAVER", sector: "인터넷", price: 218_000 },
  { symbol: "035720", name: "카카오", sector: "인터넷", price: 42_000 },
  { symbol: "005380", name: "현대차", sector: "자동차", price: 245_000 },
  { symbol: "051910", name: "LG화학", sector: "화학", price: 345_000 },
];

const elements = {
  totalAssets: document.querySelector("#total-assets"),
  totalIncome: document.querySelector("#total-income"),
  totalExpenses: document.querySelector("#total-expenses"),
  totalSavings: document.querySelector("#total-savings"),
  recordsList: document.querySelector("#records-list"),
  recordCount: document.querySelector("#record-count"),
  recordFilter: document.querySelector("#record-filter"),
  jarsList: document.querySelector("#jars-list"),
  jarCount: document.querySelector("#jar-count"),
  dialog: document.querySelector("#entry-dialog"),
  form: document.querySelector("#entry-form"),
  recordFields: document.querySelector("#record-fields"),
  jarFields: document.querySelector("#jar-fields"),
  contributionFields: document.querySelector("#contribution-fields"),
  stockFields: document.querySelector("#stock-fields"),
  dialogTitle: document.querySelector("#dialog-title"),
  dialogKicker: document.querySelector("#dialog-kicker"),
  submitEntry: document.querySelector("#submit-entry"),
  toast: document.querySelector("#toast"),
  virtualCash: document.querySelector("#virtual-cash"),
  stockValuation: document.querySelector("#stock-valuation"),
  virtualTotal: document.querySelector("#virtual-total"),
  marketList: document.querySelector("#market-list"),
  portfolioList: document.querySelector("#portfolio-list"),
  holdingCount: document.querySelector("#holding-count"),
  tradeHistory: document.querySelector("#trade-history"),
};

let state = loadState();
let activeDialog = null;
let activeJarId = null;
let activeStockSymbol = null;
let toastTimeout;

function isValidState(value) {
  return value
    && Array.isArray(value.records)
    && Array.isArray(value.jars)
    && value.records.every((record) =>
      typeof record.id === "string"
      && (record.type === "income" || record.type === "expense")
      && typeof record.title === "string"
      && Number.isFinite(record.amount)
      && record.amount > 0
      && typeof record.date === "string")
    && value.jars.every((jar) =>
      typeof jar.id === "string"
      && typeof jar.name === "string"
      && Number.isFinite(jar.balance)
      && jar.balance >= 0
      && (jar.goal === null || (Number.isFinite(jar.goal) && jar.goal >= 0)))
    && (value.virtualCash === undefined || (Number.isSafeInteger(value.virtualCash) && value.virtualCash >= 0))
    && (value.holdings === undefined || (Array.isArray(value.holdings) && value.holdings.every((holding) =>
      typeof holding.symbol === "string"
      && Number.isSafeInteger(holding.quantity)
      && holding.quantity > 0
      && Number.isSafeInteger(holding.averagePrice)
      && holding.averagePrice > 0)))
    && (value.stockTrades === undefined || (Array.isArray(value.stockTrades) && value.stockTrades.every((trade) =>
      typeof trade.symbol === "string"
      && (trade.side === "buy" || trade.side === "sell")
      && Number.isSafeInteger(trade.quantity)
      && trade.quantity > 0
      && Number.isSafeInteger(trade.price)
      && trade.price > 0)));
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return createInitialState();
    const parsed = JSON.parse(saved);
    if (isValidState(parsed)) {
      return {
        ...parsed,
        virtualCash: parsed.virtualCash ?? VIRTUAL_CAPITAL,
        holdings: parsed.holdings ?? [],
        stockTrades: parsed.stockTrades ?? [],
      };
    }
    window.setTimeout(() => showToast("저장된 자산 기록을 읽을 수 없어 새 기록으로 시작합니다."), 0);
  } catch (error) {
    window.setTimeout(() => showToast("저장된 기록을 불러오지 못했습니다. 브라우저 저장 공간을 확인해 주세요."), 0);
  }
  return createInitialState();
}

function createInitialState() {
  return {
    records: [],
    jars: [],
    virtualCash: VIRTUAL_CAPITAL,
    holdings: [],
    stockTrades: [],
  };
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    showToast("브라우저에 기록을 저장하지 못했습니다. 저장 공간을 확인해 주세요.");
    return false;
  }
}

function formatCurrency(amount) {
  return CURRENCY.format(amount);
}

function getLocalDate() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function getTotals() {
  const income = state.records
    .filter((record) => record.type === "income")
    .reduce((sum, record) => sum + record.amount, 0);
  const expenses = state.records
    .filter((record) => record.type === "expense")
    .reduce((sum, record) => sum + record.amount, 0);
  const savings = state.jars.reduce((sum, jar) => sum + jar.balance, 0);
  return { income, expenses, savings, assets: income - expenses };
}

function render() {
  const totals = getTotals();
  elements.totalAssets.textContent = formatCurrency(totals.assets);
  elements.totalIncome.textContent = formatCurrency(totals.income);
  elements.totalExpenses.textContent = formatCurrency(totals.expenses);
  elements.totalSavings.textContent = formatCurrency(totals.savings);
  renderRecords();
  renderJars(totals);
  renderStocks();
}

function renderRecords() {
  const filter = elements.recordFilter.value;
  const records = [...state.records]
    .filter((record) => filter === "all" || record.type === filter)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  elements.recordCount.textContent = state.records.length;

  if (!records.length) {
    const hasRecords = state.records.length > 0;
    elements.recordsList.innerHTML = `
      <div class="empty-state">
        <span class="empty-icon" aria-hidden="true">${hasRecords ? "⌕" : "↗"}</span>
        <strong>${hasRecords ? "조건에 맞는 기록이 없어요" : "아직 자산 기록이 없어요"}</strong>
        <p>${hasRecords ? "다른 기록 종류를 선택해 보세요." : "수입이나 지출을 기록하면 이곳에 모아볼 수 있어요."}</p>
      </div>`;
    return;
  }

  elements.recordsList.innerHTML = records.slice(0, 8).map((record) => {
    const isIncome = record.type === "income";
    const date = new Date(`${record.date}T00:00:00`);
    const formattedDate = Number.isNaN(date.getTime()) ? record.date : SHORT_DATE_FORMAT.format(date);
    return `
      <div class="record-row">
        <span class="record-symbol ${record.type}" aria-hidden="true">${isIncome ? "↙" : "↗"}</span>
        <div class="record-info">
          <strong>${escapeHtml(record.title)}</strong>
          <span>${escapeHtml(record.category || "기타")} · ${escapeHtml(formattedDate)}</span>
        </div>
        <span class="record-value ${record.type}">${isIncome ? "+" : "−"}${formatCurrency(record.amount)}</span>
      </div>`;
  }).join("");
}

function renderJars(totals) {
  elements.jarCount.textContent = state.jars.length;
  if (!state.jars.length) {
    elements.jarsList.innerHTML = `
      <div class="empty-state jar-empty">
        <span class="empty-icon" aria-hidden="true">▤</span>
        <strong>첫 저금통을 만들어볼까요?</strong>
        <p>여행, 갖고 싶은 물건처럼<br />목표를 정하고 차근차근 모아봐요.</p>
      </div>`;
    return;
  }

  elements.jarsList.innerHTML = state.jars.map((jar, index) => {
    const progress = jar.goal > 0 ? Math.min((jar.balance / jar.goal) * 100, 100) : 0;
    const remaining = jar.goal > 0 ? Math.max(jar.goal - jar.balance, 0) : null;
    const available = Math.max(totals.assets - totals.savings, 0);
    return `
      <div class="jar-row">
        <div class="jar-top">
          <div class="jar-name"><span class="jar-emoji" aria-hidden="true">${JAR_EMOJIS[index % JAR_EMOJIS.length]}</span><strong>${escapeHtml(jar.name)}</strong></div>
          <span class="jar-balance">${formatCurrency(jar.balance)}</span>
        </div>
        ${jar.goal > 0 ? `<div class="jar-progress" role="progressbar" aria-label="${escapeHtml(jar.name)} 목표 달성률" aria-valuenow="${Math.round(progress)}" aria-valuemin="0" aria-valuemax="100"><span style="width:${progress}%"></span></div>` : ""}
        <div class="jar-bottom">
          <span>${remaining === null ? "목표 금액 없음" : remaining > 0 ? `목표까지 ${formatCurrency(remaining)}` : "목표 달성!"}</span>
          <span class="jar-actions">
            <button class="jar-action" type="button" data-jar-action="deposit" data-jar-id="${escapeHtml(jar.id)}" ${available < 1 ? "disabled" : ""}>＋ 넣기</button>
            <button class="jar-action withdraw" type="button" data-jar-action="withdraw" data-jar-id="${escapeHtml(jar.id)}" ${jar.balance < 1 ? "disabled" : ""}>− 꺼내기</button>
          </span>
        </div>
      </div>`;
  }).join("");

  elements.jarsList.querySelectorAll(".jar-action:disabled").forEach((button) => {
    button.style.opacity = "0.4";
    button.style.cursor = "not-allowed";
  });
}

function renderStocks() {
  const positions = state.holdings
    .map((holding) => ({ ...holding, stock: STOCKS.find((stock) => stock.symbol === holding.symbol) }))
    .filter((holding) => holding.stock);
  const valuation = positions.reduce((sum, holding) => sum + holding.stock.price * holding.quantity, 0);
  elements.virtualCash.textContent = formatCurrency(state.virtualCash);
  elements.stockValuation.textContent = formatCurrency(valuation);
  elements.virtualTotal.textContent = formatCurrency(state.virtualCash + valuation);

  elements.marketList.innerHTML = STOCKS.map((stock, index) => {
    const sharesAvailable = Math.floor(state.virtualCash / stock.price);
    return `
      <article class="market-card">
        <div class="market-card-top">
          <span class="stock-monogram monogram-${index % 6}" aria-hidden="true">${escapeHtml(stock.name.slice(0, 1))}</span>
          <span class="stock-sector">${escapeHtml(stock.sector)}</span>
        </div>
        <strong class="market-name">${escapeHtml(stock.name)}</strong>
        <span class="market-symbol">${escapeHtml(stock.symbol)} · KRX</span>
        <strong class="market-price">${formatCurrency(stock.price)}</strong>
        <button class="stock-buy-button" type="button" data-stock-action="buy" data-stock-symbol="${stock.symbol}" ${sharesAvailable < 1 ? "disabled" : ""}>가상 매수</button>
      </article>`;
  }).join("");

  elements.holdingCount.textContent = positions.length;
  if (!positions.length) {
    elements.portfolioList.innerHTML = `
      <div class="portfolio-empty">
        <span class="portfolio-empty-icon" aria-hidden="true">▥</span>
        <strong>아직 보유한 종목이 없어요</strong>
        <span>종목을 골라 가상 매수를 시작해 보세요.</span>
      </div>`;
  } else {
    elements.portfolioList.innerHTML = positions.map((holding) => `
      <div class="holding-row">
        <div class="holding-info">
          <strong>${escapeHtml(holding.stock.name)}</strong>
          <span>${holding.quantity}주 · 매입 평균 ${formatCurrency(holding.averagePrice)}</span>
        </div>
        <div class="holding-value">
          <strong>${formatCurrency(holding.stock.price * holding.quantity)}</strong>
          <button type="button" data-stock-action="sell" data-stock-symbol="${holding.symbol}">매도</button>
        </div>
      </div>`).join("");
  }

  const trades = [...state.stockTrades].sort((a, b) => b.createdAt - a.createdAt).slice(0, 4);
  elements.tradeHistory.innerHTML = trades.length
    ? `<div class="trade-history-heading">최근 모의 거래</div>${trades.map((trade) => {
      const stock = STOCKS.find((item) => item.symbol === trade.symbol);
      if (!stock) return "";
      const sideLabel = trade.side === "buy" ? "매수" : "매도";
      const signedAmount = trade.side === "buy" ? "−" : "+";
      return `
        <div class="trade-history-row">
          <span><strong>${sideLabel}</strong> ${escapeHtml(stock.name)} · ${trade.quantity}주</span>
          <span>${signedAmount}${formatCurrency(trade.price * trade.quantity)}</span>
        </div>`;
    }).join("")}`
    : "";
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("visible");
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => elements.toast.classList.remove("visible"), 3000);
}

function setDialogMode(mode, target = null) {
  activeDialog = mode;
  const isJarMove = mode === "deposit" || mode === "withdraw";
  const isStockTrade = mode === "stock-buy" || mode === "stock-sell";
  const jar = isJarMove ? target : null;
  const stock = isStockTrade ? target : null;
  activeJarId = jar?.id ?? null;
  activeStockSymbol = stock?.symbol ?? null;
  elements.recordFields.classList.toggle("hidden", mode !== "record");
  elements.jarFields.classList.toggle("hidden", mode !== "jar");
  elements.contributionFields.classList.toggle("hidden", !isJarMove);
  elements.stockFields.classList.toggle("hidden", !isStockTrade);
  elements.recordFields.querySelectorAll("input, select").forEach((input) => {
    input.disabled = mode !== "record";
  });
  elements.jarFields.querySelectorAll("input, select").forEach((input) => {
    input.disabled = mode !== "jar";
  });
  elements.contributionFields.querySelectorAll("input, select").forEach((input) => {
    input.disabled = !isJarMove;
  });
  elements.stockFields.querySelectorAll("input, select").forEach((input) => {
    input.disabled = !isStockTrade;
  });

  const modes = {
    record: ["NEW RECORD", "자산 기록 추가", "기록 저장"],
    jar: ["NEW SAVINGS JAR", "새 저금통 만들기", "저금통 만들기"],
    deposit: ["SAVE MONEY", "저금통에 돈 넣기", "저금하기"],
    withdraw: ["TAKE MONEY", "저금통에서 돈 꺼내기", "꺼내기"],
    "stock-buy": ["PAPER BUY ORDER", "가상 주식 매수", "가상 매수"],
    "stock-sell": ["PAPER SELL ORDER", "가상 주식 매도", "가상 매도"],
  };
  const [kicker, title, button] = modes[mode];
  elements.dialogKicker.textContent = kicker;
  elements.dialogTitle.textContent = title;
  elements.submitEntry.textContent = button;

  if (isJarMove && jar) {
    const totals = getTotals();
    const amount = mode === "deposit"
      ? Math.max(totals.assets - totals.savings, 0)
      : jar.balance;
    document.querySelector("#contribution-note").textContent =
      `${jar.name} · ${mode === "deposit" ? `저금 가능한 금액 ${formatCurrency(amount)}` : `저금통 잔액 ${formatCurrency(amount)}`}`;
    document.querySelector("#contribution-amount").max = String(amount);
  }
  if (isStockTrade && stock) {
    const holding = state.holdings.find((item) => item.symbol === stock.symbol);
    const availableQuantity = mode === "stock-buy"
      ? Math.floor(state.virtualCash / stock.price)
      : holding?.quantity ?? 0;
    document.querySelector("#stock-order-note").textContent =
      `${stock.name} (${stock.symbol}) · 1주 ${formatCurrency(stock.price)} · 주문 가능 ${availableQuantity}주`;
    document.querySelector("#stock-quantity").max = String(availableQuantity);
  }
  elements.form.reset();
  if (mode === "record") {
    document.querySelector("#record-date").value = getLocalDate();
  }
  if (mode === "jar") {
    document.querySelector("#jar-goal").value = "";
  }
  if (isStockTrade) {
    document.querySelector("#stock-quantity").value = "1";
  }
  elements.dialog.showModal();
  const focusTarget = mode === "record"
    ? document.querySelector("#record-title")
    : mode === "jar"
      ? document.querySelector("#jar-name")
      : isJarMove
        ? document.querySelector("#contribution-amount")
        : document.querySelector("#stock-quantity");
  focusTarget.focus();
}

function closeDialog() {
  elements.dialog.close();
  activeDialog = null;
  activeJarId = null;
  activeStockSymbol = null;
}

function addRecord(formData) {
  const amount = Number(formData.get("amount"));
  const title = String(formData.get("title") || "").trim();
  if (!title || !Number.isSafeInteger(amount) || amount < 1) {
    showToast("내용과 올바른 금액을 입력해 주세요.");
    return false;
  }
  const record = {
    id: crypto.randomUUID(),
    type: String(formData.get("type")),
    title,
    amount,
    date: String(formData.get("date")),
    category: String(formData.get("category") || "기타"),
    createdAt: Date.now(),
  };
  if (!record.date || !["income", "expense"].includes(record.type)) {
    showToast("기록 종류와 날짜를 확인해 주세요.");
    return false;
  }
  state.records.push(record);
  const saved = saveState();
  render();
  if (saved) showToast(record.type === "income" ? "수입 기록을 추가했어요." : "지출 기록을 추가했어요.");
  return true;
}

function addJar(formData) {
  const name = String(formData.get("jarName") || "").trim();
  const goalValue = formData.get("goal");
  const goal = goalValue === "" ? null : Number(goalValue);
  if (!name || (goal !== null && (!Number.isSafeInteger(goal) || goal < 0))) {
    showToast("저금통 이름과 목표 금액을 확인해 주세요.");
    return false;
  }
  state.jars.push({
    id: crypto.randomUUID(),
    name,
    goal,
    balance: 0,
  });
  const saved = saveState();
  render();
  if (saved) showToast(`${name} 저금통을 만들었어요.`);
  return true;
}

function moveJarMoney(formData) {
  const jar = state.jars.find((item) => item.id === activeJarId);
  const amount = Number(formData.get("contribution"));
  if (!jar || !Number.isSafeInteger(amount) || amount < 1) {
    showToast("저금통과 올바른 금액을 확인해 주세요.");
    return false;
  }
  const totals = getTotals();
  if (activeDialog === "deposit") {
    const available = Math.max(totals.assets - totals.savings, 0);
    if (amount > available) {
      showToast(`저금할 수 있는 금액은 ${formatCurrency(available)}이에요.`);
      return false;
    }
    jar.balance += amount;
  } else {
    if (amount > jar.balance) {
      showToast("저금통 잔액보다 큰 금액은 꺼낼 수 없어요.");
      return false;
    }
    jar.balance -= amount;
  }
  const saved = saveState();
  render();
  if (saved) {
    showToast(activeDialog === "deposit"
      ? `${jar.name} 저금통에 ${formatCurrency(amount)}을 모았어요.`
      : `${jar.name} 저금통에서 ${formatCurrency(amount)}을 꺼냈어요.`);
  }
  return true;
}

function tradeStock(formData) {
  const stock = STOCKS.find((item) => item.symbol === activeStockSymbol);
  const quantity = Number(formData.get("quantity"));
  if (!stock || !Number.isSafeInteger(quantity) || quantity < 1) {
    showToast("종목과 올바른 주문 수량을 확인해 주세요.");
    return false;
  }
  const orderTotal = stock.price * quantity;
  if (!Number.isSafeInteger(orderTotal)) {
    showToast("주문 금액이 너무 큽니다.");
    return false;
  }

  const holdingIndex = state.holdings.findIndex((item) => item.symbol === stock.symbol);
  const holding = state.holdings[holdingIndex];
  if (activeDialog === "stock-buy") {
    if (orderTotal > state.virtualCash) {
      showToast(`가상 예수금이 부족해요. 현재 잔액은 ${formatCurrency(state.virtualCash)}입니다.`);
      return false;
    }
    state.virtualCash -= orderTotal;
    if (holding) {
      const newQuantity = holding.quantity + quantity;
      holding.averagePrice = Math.round(
        (holding.averagePrice * holding.quantity + orderTotal) / newQuantity,
      );
      holding.quantity = newQuantity;
    } else {
      state.holdings.push({
        symbol: stock.symbol,
        quantity,
        averagePrice: stock.price,
      });
    }
  } else {
    if (!holding || quantity > holding.quantity) {
      showToast("보유 수량보다 많이 매도할 수 없어요.");
      return false;
    }
    state.virtualCash += orderTotal;
    holding.quantity -= quantity;
    if (holding.quantity === 0) state.holdings.splice(holdingIndex, 1);
  }

  const side = activeDialog === "stock-buy" ? "buy" : "sell";
  state.stockTrades.push({
    symbol: stock.symbol,
    side,
    quantity,
    price: stock.price,
    createdAt: Date.now(),
  });
  state.stockTrades = state.stockTrades.slice(-100);
  const saved = saveState();
  render();
  if (saved) {
    showToast(`${stock.name} ${quantity}주를 가상 ${side === "buy" ? "매수" : "매도"}했어요.`);
  }
  return true;
}

document.querySelector("#today-date").textContent = DATE_FORMAT.format(new Date());
document.querySelectorAll("[data-open-record]").forEach((button) => {
  button.addEventListener("click", () => setDialogMode("record"));
});
document.querySelectorAll("[data-open-jar]").forEach((button) => {
  button.addEventListener("click", () => setDialogMode("jar"));
});
document.querySelectorAll("[data-close-dialog]").forEach((button) => {
  button.addEventListener("click", closeDialog);
});
elements.recordFilter.addEventListener("change", renderRecords);
elements.jarsList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-jar-action]");
  if (!button || button.disabled) return;
  const jar = state.jars.find((item) => item.id === button.dataset.jarId);
  if (jar) setDialogMode(button.dataset.jarAction, jar);
});
elements.marketList.addEventListener("click", (event) => {
  const button = event.target.closest('[data-stock-action="buy"]');
  if (!button || button.disabled) return;
  const stock = STOCKS.find((item) => item.symbol === button.dataset.stockSymbol);
  if (stock) setDialogMode("stock-buy", stock);
});
elements.portfolioList.addEventListener("click", (event) => {
  const button = event.target.closest('[data-stock-action="sell"]');
  if (!button) return;
  const stock = STOCKS.find((item) => item.symbol === button.dataset.stockSymbol);
  if (stock) setDialogMode("stock-sell", stock);
});
elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(elements.form);
  let saved = false;
  if (activeDialog === "record") saved = addRecord(formData);
  else if (activeDialog === "jar") saved = addJar(formData);
  else if (activeDialog === "deposit" || activeDialog === "withdraw") saved = moveJarMoney(formData);
  else if (activeDialog === "stock-buy" || activeDialog === "stock-sell") saved = tradeStock(formData);
  if (saved) closeDialog();
});
elements.dialog.addEventListener("click", (event) => {
  if (event.target === elements.dialog) closeDialog();
});
elements.dialog.addEventListener("close", () => {
  activeDialog = null;
  activeJarId = null;
});

render();
