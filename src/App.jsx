import { useState, useEffect, useMemo, useRef } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Legend } from 'recharts';
import './index.css';
import { getEtRotationDayNumber } from './dailyRefresh.js';

function useViewport() {
  const [state, setState] = useState(() => ({
    narrow: typeof window !== 'undefined' ? window.matchMedia('(max-width: 768px)').matches : false,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const sync = () => setState({ narrow: mq.matches, height: window.innerHeight });
    mq.addEventListener('change', sync);
    window.addEventListener('resize', sync);
    sync();
    return () => {
      mq.removeEventListener('change', sync);
      window.removeEventListener('resize', sync);
    };
  }, []);
  return state;
}

const LOADING_COPY = {
  en: {
    title: 'Your slave is working hard',
    steps: ['Fetching live prices', 'Converting FX rates', 'Updating loan balances', 'Counting your money'],
  },
  zh: {
    title: '你的小幫手正在努力中',
    steps: ['抓取即時股價', '換算匯率', '更新貸款餘額', '幫你數錢中'],
  },
};

const LOADING_BARS = [
  { x: 8, h: 22 },
  { x: 20, h: 32 },
  { x: 32, h: 26 },
  { x: 44, h: 40 },
];

/** How long the iris-out reveal runs; must match `loading-iris-out` in index.css. */
const SPLASH_EXIT_MS = 750;

function LoadingScreen({ language, leaving = false }) {
  const copy = LOADING_COPY[language] || LOADING_COPY.en;
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setStep((s) => (s + 1) % copy.steps.length), 1400);
    return () => clearInterval(id);
  }, [copy.steps.length]);
  return (
    <div
      className={`loading-screen-root${leaving ? ' loading-screen-root--leaving' : ''}`}
      role="status"
      aria-busy={!leaving}
    >
      <div className="loading-glow" aria-hidden="true" />
      <div className="loading-grid" aria-hidden="true" />
      <div className="loading-stage">
        <div className="loading-emblem" aria-hidden="true">
          <div className="loading-ring" />
          <div className="loading-ring loading-ring--inner" />
          <svg className="loading-chart" viewBox="0 0 56 56">
            {LOADING_BARS.map((b, i) => (
              <rect key={b.x} className="loading-bar" x={b.x} y={52 - b.h} width="7" height={b.h} rx="2" style={{ '--i': i }} />
            ))}
            <path className="loading-line" d="M6 40 L18 30 L30 35 L42 18 L50 10" />
            <circle className="loading-dot" cx="50" cy="10" r="3" />
          </svg>
        </div>
        <h2 className="loading-title">{copy.title}</h2>
        <div className="loading-progress" aria-hidden="true"><span /></div>
        <p className="loading-step" key={step}>{copy.steps[step]}</p>
      </div>
    </div>
  );
}

const API_URL = 'https://script.google.com/macros/s/AKfycbyfNl53aUdseOlPdl-6ffWlZotHqwQmw6tPZJCMO8veRLnUWVaGNasy4jLCNdhkAexf0w/exec';

/** Same workbook as Code.gs `SPREADSHEET_ID_` — open in browser to edit the sheet. */
const SPREADSHEET_URL =
  'https://docs.google.com/spreadsheets/d/1CEpGfVGioL5dphTxNxAJD-UyzrMo7HuxtZZBtPOeI_U/edit';

/** Yellow / white / amber / gray so neighbouring slices stay distinct on each theme's card colour. */
const PIE_COLORS_DARK = ['#facc15', '#f5f5f5', '#f97316', '#737373', '#fde68a', '#b45309', '#a3a3a3', '#854d0e'];
const PIE_COLORS_LIGHT = ['#eab308', '#171717', '#f97316', '#737373', '#fde047', '#b45309', '#a3a3a3', '#854d0e'];

const CHART_TOOLTIP_STYLE = {
  borderRadius: 12,
  border: '1px solid rgba(250, 204, 21, 0.35)',
  background: '#0f0f0f',
  color: '#fafafa',
  boxShadow: '0 10px 30px -6px rgba(0,0,0,0.7)',
};

/** Fallback before first API load; server sends live GOOGLEFINANCE rates in `fx`. */
const DEFAULT_FX = { twdPerUsd: 32, jpyPerUsd: 150 };

const CURRENCY_SYMBOLS = { USD: '$', NTD: 'NT$', JPY: '¥' };

const RADIAN = Math.PI / 180;

/** Stroke icons (Lucide-style paths, 24×24 grid). */
const ICON_PATHS = {
  dashboard: ['M3 3h7v9H3z', 'M14 3h7v5h-7z', 'M14 12h7v9h-7z', 'M3 16h7v5H3z'],
  lightbulb: ['M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5', 'M9 18h6', 'M10 22h4'],
  pie: ['M21.21 15.89A10 10 0 1 1 8 2.83', 'M22 12A10 10 0 0 0 12 2v10z'],
  plus: ['M5 12h14', 'M12 5v14'],
  landmark: ['M3 22h18', 'M6 18v-7', 'M10 18v-7', 'M14 18v-7', 'M18 18v-7', 'M12 2 20 7H4z'],
  wallet: ['M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1', 'M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4'],
  sheet: ['M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', 'M3 9h18', 'M3 15h18', 'M9 3v18'],
  sun: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M12 2v2', 'M12 20v2', 'm4.93 4.93 1.41 1.41', 'm17.66 17.66 1.41 1.41', 'M2 12h2', 'M20 12h2', 'm6.34 17.66-1.41 1.41', 'm19.07 4.93-1.41 1.41'],
  moon: ['M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z'],
  trendingUp: ['M22 7 13.5 15.5 8.5 10.5 2 17', 'M16 7h6v6'],
  trendingDown: ['M22 17 13.5 8.5 8.5 13.5 2 7', 'M16 17h6v-6'],
  coins: ['M8 14a6 6 0 1 0 0-12 6 6 0 0 0 0 12z', 'M18.09 10.37A6 6 0 1 1 10.34 18', 'M7 6h1v4', 'm16.71 13.88.7.71-2.82 2.82'],
  external: ['M15 3h6v6', 'M10 14 21 3', 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'],
};

function Icon({ name, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICON_PATHS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

const NAV_TABS = [
  { key: 'overview', icon: 'dashboard' },
  { key: 'advice', icon: 'lightbulb' },
  { key: 'holdings', icon: 'pie' },
];

const UI_TEXT = {
  en: {
    appTitle: "Yarin's Accounting Slave",
    appSubtitle: 'Real-time Portfolio Tracking & Analytics',
    languageZh: '中文',
    languageEn: 'ENG',
    sheet: 'Google Sheet',
    editCash: 'Edit Cash',
    loans: 'Loans',
    addStock: 'Add Stock',
    tabs: { overview: 'Overview', advice: 'Portfolio Advice', holdings: 'Stock Holdings' },
    investmentSuggestions: 'Investment Suggestions',
    suggestionHint:
      'Suggestion templates rotate and news refreshes daily at 12:00 p.m. Eastern Time. Suggestions use your spreadsheet holdings; they are not live AI recommendations.',
    buyAccumulate: 'Buy / Accumulate',
    sellTrim: 'Sell / Trim',
    netEquity: 'Net Equity',
    totalAssets: 'Total Assets',
    remainingDebt: 'Remaining Debt',
    equityHistory: 'Equity History',
    noHistory: 'No historical data yet. It will appear once portfolio snapshots are recorded.',
    totalValueDistribution: 'Total Value Distribution',
    assetAllocation: 'Asset Allocation',
    roiTracking: 'ROI Tracking',
    noRoiStocks: 'No {market} stocks to track.',
    aiAdvisorTitle: 'Market Watch',
    equityPortfolioBreakdown: 'Equity Portfolio Breakdown',
    usStocksTitle: 'US Stocks (USD)',
    twStocksTitle: 'Taiwan Stocks (NTD)',
    noUsStocks: 'No US Stocks logged.',
    noTwStocks: 'No Taiwan Stocks logged.',
    navigation: 'Navigation',
    actions: 'Actions',
    preferences: 'Preferences',
    themeDark: 'Dark',
    themeLight: 'Light',
    dashboard: 'Dashboard',
    vsLastMonth: 'vs last month',
    assetsMinusDebt: 'Assets minus debt',
    equityPlusDebt: 'Equity + debt',
    debtRatio: 'Debt ratio',
    manageLoans: 'Manage loans',
  },
  zh: {
    appTitle: 'Yarin 財務小助手',
    appSubtitle: '即時投資組合追蹤與分析',
    languageZh: '中文',
    languageEn: 'ENG',
    sheet: '試算表',
    editCash: '編輯現金',
    loans: '貸款',
    addStock: '新增股票',
    tabs: { overview: '總覽', advice: '投資建議', holdings: '持股明細' },
    investmentSuggestions: '投資建議',
    suggestionHint:
      '建議範本與新聞每天於美東時間中午 12:00 更新（自動配合夏令時間）。建議會帶入試算表持股，並非即時 AI 建議。',
    buyAccumulate: '買進 / 加碼',
    sellTrim: '賣出 / 減碼',
    netEquity: '淨資產',
    totalAssets: '總資產',
    remainingDebt: '剩餘負債',
    equityHistory: '資產歷史',
    noHistory: '目前還沒有歷史資料，記錄後會自動顯示。',
    totalValueDistribution: '總價值分布',
    assetAllocation: '資產配置',
    roiTracking: '報酬率追蹤',
    noRoiStocks: '目前沒有可追蹤的 {market} 股票。',
    aiAdvisorTitle: '市場觀察',
    equityPortfolioBreakdown: '股票持倉拆解',
    usStocksTitle: '美股（USD）',
    twStocksTitle: '台股（NTD）',
    noUsStocks: '目前沒有美股持倉。',
    noTwStocks: '目前沒有台股持倉。',
    navigation: '導覽',
    actions: '操作',
    preferences: '偏好設定',
    themeDark: '深色',
    themeLight: '淺色',
    dashboard: '儀表板',
    vsLastMonth: '較上月',
    assetsMinusDebt: '資產減負債',
    equityPlusDebt: '淨資產＋負債',
    debtRatio: '負債比',
    manageLoans: '管理貸款',
  },
};



function makePieLabel(expanded) {
  return function PieLabel({ cx, cy, midAngle, outerRadius, name, percent, index }) {
    if (percent < 0.01) return null;
    const gap = expanded ? 34 : 24;
    const dotR = expanded ? 3 : 2;
    const fontSize = expanded ? '0.82rem' : '0.65rem';
    const cosA = Math.cos(-midAngle * RADIAN);
    const sinA = Math.sin(-midAngle * RADIAN);
    const maxXRadius = Math.max(outerRadius + 8, (cx - 12) / Math.max(Math.abs(cosA), 0.0001));
    const maxYRadius = Math.max(outerRadius + 8, (cy - 12) / Math.max(Math.abs(sinA), 0.0001));
    const maxRadius = Math.min(maxXRadius, maxYRadius);
    const lineEnd = Math.max(outerRadius + 6, Math.min(outerRadius + gap, maxRadius - 8));
    const labelR = Math.max(lineEnd + 4, Math.min(lineEnd + 8, maxRadius));
    const sx = cx + outerRadius * cosA;
    const sy = cy + outerRadius * sinA;
    const ex = cx + lineEnd * cosA;
    const ey = cy + lineEnd * sinA;
    const lx = cx + labelR * cosA;
    const ly = cy + labelR * sinA;
    const textAnchor = lx > cx ? 'start' : 'end';
    const pct = `${(percent * 100).toFixed(0)}%`;
    return (
      <g key={`label-${index}`}>
        <line x1={sx} y1={sy} x2={ex} y2={ey} stroke="var(--text-tertiary)" strokeWidth={expanded ? 1.5 : 1} />
        <circle cx={ex} cy={ey} r={dotR} fill="var(--text-tertiary)" />
        <text x={lx + (lx > cx ? 5 : -5)} y={ly} textAnchor={textAnchor} dominantBaseline="central"
          style={{ fontSize, fill: 'var(--text-secondary)', fontWeight: 600 }}>
          {name} {pct}
        </text>
      </g>
    );
  };
}

/** Pie leader lines (stock holdings): `Apple · 3.8% (14sh)` — name, one-decimal %, shares. */
function makeHoldingsPieLabel(expanded) {
  return function HoldingsPieLabel({ cx, cy, midAngle, outerRadius, percent, index, payload }) {
    if (percent < 0.01) return null;
    const p = payload || {};
    const legName = pieLegendStockName(p.ticker, p.displayName);
    const qty = Number(p.qty);
    const pctStr = `${Number((percent * 100).toFixed(1))}%`;
    const sharePart = Number.isFinite(qty) ? ` (${pieLegendShareSuffix(qty)})` : '';
    const labelText = `${legName} · ${pctStr}${sharePart}`;
    const gap = expanded ? 34 : 24;
    const dotR = expanded ? 3 : 2;
    const fontSize = expanded ? '0.82rem' : '0.65rem';
    const cosA = Math.cos(-midAngle * RADIAN);
    const sinA = Math.sin(-midAngle * RADIAN);
    const maxXRadius = Math.max(outerRadius + 8, (cx - 12) / Math.max(Math.abs(cosA), 0.0001));
    const maxYRadius = Math.max(outerRadius + 8, (cy - 12) / Math.max(Math.abs(sinA), 0.0001));
    const maxRadius = Math.min(maxXRadius, maxYRadius);
    const lineEnd = Math.max(outerRadius + 6, Math.min(outerRadius + gap, maxRadius - 8));
    const labelR = Math.max(lineEnd + 4, Math.min(lineEnd + 8, maxRadius));
    const sx = cx + outerRadius * cosA;
    const sy = cy + outerRadius * sinA;
    const ex = cx + lineEnd * cosA;
    const ey = cy + lineEnd * sinA;
    const lx = cx + labelR * cosA;
    const ly = cy + labelR * sinA;
    const textAnchor = lx > cx ? 'start' : 'end';
    return (
      <g key={`hlabel-${index}`}>
        <line x1={sx} y1={sy} x2={ex} y2={ey} stroke="var(--text-tertiary)" strokeWidth={expanded ? 1.5 : 1} />
        <circle cx={ex} cy={ey} r={dotR} fill="var(--text-tertiary)" />
        <text x={lx + (lx > cx ? 5 : -5)} y={ly} textAnchor={textAnchor} dominantBaseline="central"
          style={{ fontSize, fill: 'var(--text-secondary)', fontWeight: 600 }}>
          {labelText}
        </text>
      </g>
    );
  };
}

/** Pie stores wedge size in TWD-equivalent; convert to selected display currency. */
function pieNtdEquivToDisplay(ntdEquiv, currency, fx) {
  const twd = fx.twdPerUsd > 0 ? fx.twdPerUsd : DEFAULT_FX.twdPerUsd;
  const jpy = fx.jpyPerUsd > 0 ? fx.jpyPerUsd : DEFAULT_FX.jpyPerUsd;
  if (currency === 'NTD') return ntdEquiv;
  const usd = ntdEquiv / twd;
  if (currency === 'USD') return usd;
  return usd * jpy;
}

// Friendly ticker name mappings
const TICKER_NAMES = {
  // US Stocks
  'AAPL': 'Apple', 'ABAT': 'ABAT', 'AMD': 'AMD', 'AMZN': 'Amazon',
  'EBAY': 'eBay', 'EVGO': 'EVgo', 'GLW': 'Corning', 'GOOGL': 'Google',
  'LAC': 'Lithium Americas', 'LAAC': 'Lithium Argentina', 'LEU': 'Centrus',
  'META': 'Meta', 'MSFT': 'Microsoft', 'NEE': 'NextEra', 'NVDA': 'NVIDIA',
  'PLTR': 'Palantir', 'PLUG': 'Plug Power', 'TSLA': 'Tesla', 'VRT': 'Vertiv',
  // Taiwan Stocks
  '2330': 'TSMC', '2890': 'SinoPac',
  '00687B': 'CTBC Bond ETF', '00719B': 'Yuanta Bond ETF',
  '2887E': 'Taishin Fin (Pfd)', '2882A': 'Cathay Fin (Pfd)',
};
/** TWSE + TPEx code → Chinese name, lazy-loaded from twStockNames.json (regenerate from the exchanges' open data for new listings). */
let twStockNames = {};
const loadTwStockNames = () =>
  import('./twStockNames.json').then((m) => {
    twStockNames = m.default || {};
  });

/** Sheets can turn "0050" into 50; TW codes are at least 4 characters. */
const twCodeKey = (ticker) => {
  const s = String(ticker ?? '').trim().toUpperCase();
  return /^\d{1,3}$/.test(s) ? s.padStart(4, '0') : s;
};

const STOCK_MARKETS = [
  { key: 'NTD Stock', label: 'Taiwan 台股' },
  { key: 'USD Stock', label: 'US 美股' },
];

/** TW codes start with a digit (2330, 00687B); US tickers start with a letter. */
const marketForTicker = (ticker, current) => {
  const s = String(ticker).trim();
  if (/^\d/.test(s)) return 'NTD Stock';
  if (/^[A-Za-z]/.test(s)) return 'USD Stock';
  return current;
};

const fallbackStockName = (ticker) => TICKER_NAMES[ticker] || twStockNames[twCodeKey(ticker)] || '';

const tickerLabel = (ticker) => {
  const name = fallbackStockName(ticker);
  return name ? `${name} · ${ticker}` : String(ticker);
};

/** Sheet DisplayName + symbol/code; else mapped name · code. */
const twDisplayLabel = (ticker, displayName) => {
  const d = displayName && String(displayName).trim();
  if (d) return `${d} · ${ticker}`;
  return tickerLabel(ticker);
};

const usDisplayLabel = (ticker, displayName) => {
  const d = displayName && String(displayName).trim();
  if (d) return `${d} · ${ticker}`;
  return tickerLabel(ticker);
};

/** Pie legend: company name only (sheet name, else map, else ticker). */
function pieLegendStockName(ticker, displayName) {
  const d = displayName && String(displayName).trim();
  if (d) return d;
  return fallbackStockName(ticker) || String(ticker);
}

const emptyLoanForm = () => ({
  loanType: 'Installment',
  loanName: '',
  principalNtd: '',
  annualRatePct: '',
  periodValue: '',
  periodUnit: 'years',
  startDate: new Date().toISOString().split('T')[0],
  monthlyPaymentNtd: '',
  notes: '',
});

/** Same fixed-rate amortization as Code.gs `monthlyPaymentNtd_`. */
function estimateMonthlyPayment(principal, annualRatePct, termMonths) {
  const P = Number(principal);
  const n = Math.floor(Number(termMonths));
  if (!(P > 0) || !(n > 0)) return 0;
  const r = (Number(annualRatePct) || 0) / 100 / 12;
  if (r <= 0) return P / n;
  const A = Math.pow(1 + r, n);
  return (P * r * A) / (A - 1);
}

const formatNtd = (v) => `NT$${Math.round(Number(v) || 0).toLocaleString()}`;

function pieLegendShareSuffix(qty) {
  const n = Number(qty) || 0;
  const s = Number.isInteger(n) ? String(n) : String(n.toLocaleString(undefined, { maximumFractionDigits: 4 }));
  return `${s}sh`;
}

export default function App() {
  const [portfolio, setPortfolio] = useState([]);       // OVERVIEW-level 6-category summary
  const [portfolioItems, setPortfolioItems] = useState([]); // Individual stock/cash/debt rows
  const [historyData, setHistoryData] = useState([]);    // Historical gross/debt/net snapshots
  const [isLoading, setIsLoading] = useState(true);
  const [splashPhase, setSplashPhase] = useState('visible'); // visible → leaving → hidden
  useEffect(() => {
    if (isLoading) {
      setSplashPhase('visible');
      return;
    }
    setSplashPhase('leaving');
    const timer = setTimeout(() => setSplashPhase('hidden'), SPLASH_EXIT_MS);
    return () => clearTimeout(timer);
  }, [isLoading]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCashModalOpen, setIsCashModalOpen] = useState(false);
  const [isLoanModalOpen, setIsLoanModalOpen] = useState(false);
  const [isLoansListOpen, setIsLoansListOpen] = useState(false);
  const [loans, setLoans] = useState([]);
  const [loanForm, setLoanForm] = useState(emptyLoanForm);
  const [loanError, setLoanError] = useState('');
  const [loanAdjustAmounts, setLoanAdjustAmounts] = useState({});
  const [adjustingLoan, setAdjustingLoan] = useState(null);
  const [poppedCard, setPoppedCard] = useState(null);
  const [timeFilter, setTimeFilter] = useState('All');
  const [currency, setCurrency] = useState('USD');
  const [activeTab, setActiveTab] = useState('overview');
  const [roiTab, setRoiTab] = useState('US');
  
  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    category: 'NTD Stock',
    ticker: '',
    stockName: '',
    amount: '',
    type: 'Buy',
    price: '',
  });
  const [, setTwNamesLoaded] = useState(false);
  useEffect(() => {
    loadTwStockNames().then(() => setTwNamesLoaded(true)).catch(() => {});
  }, []);
  const [twNameLookup, setTwNameLookup] = useState({ status: 'idle', name: '' });
  const autoFilledStockName = useRef('');
  const [cashEdits, setCashEdits] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [addError, setAddError] = useState('');
  const [newsTick, setNewsTick] = useState(() => Date.now());
  const refreshDay = getEtRotationDayNumber(new Date(newsTick));
  const [newsRetry, setNewsRetry] = useState(0);
  const [newsUpdatedAt, setNewsUpdatedAt] = useState(null);
  const [liveNews, setLiveNews] = useState([]);
  const [newsLoading, setNewsLoading] = useState(true);
  const [fxRates, setFxRates] = useState(DEFAULT_FX);
  const [theme, setTheme] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'
  );
  const [language, setLanguage] = useState(() => {
    try {
      return localStorage.getItem('language') === 'zh' ? 'zh' : 'en';
    } catch {
      return 'en';
    }
  });
  const t = UI_TEXT[language];
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('theme', theme);
    } catch {
      void 0;
    }
  }, [theme]);
  useEffect(() => {
    try {
      localStorage.setItem('language', language);
    } catch {
      void 0;
    }
  }, [language]);
  const chartTooltipStyle = useMemo(
    () =>
      theme === 'light'
        ? { borderRadius: 12, border: '1px solid #e5e5e5', background: '#fff', color: '#0a0a0a', boxShadow: '0 10px 15px -3px rgba(0,0,0,0.12)' }
        : CHART_TOOLTIP_STYLE,
    [theme]
  );
  const pieColors = theme === 'light' ? PIE_COLORS_LIGHT : PIE_COLORS_DARK;
  const chartInk = theme === 'light' ? '#171717' : '#fafafa';
  const chartAccent = theme === 'light' ? '#ca8a04' : '#facc15';
  const displayMult = useMemo(
    () => ({
      USD: 1,
      NTD: fxRates.twdPerUsd > 0 ? fxRates.twdPerUsd : DEFAULT_FX.twdPerUsd,
      JPY: fxRates.jpyPerUsd > 0 ? fxRates.jpyPerUsd : DEFAULT_FX.jpyPerUsd,
    }),
    [fxRates.twdPerUsd, fxRates.jpyPerUsd]
  );

  const { narrow: isNarrow, height: viewportH } = useViewport();
  const poppedChartHeight = isNarrow ? Math.min(400, Math.round(viewportH * 0.52)) : 500;
  const collapsedChartHeight = isNarrow ? 300 : 320;
  const pieRadii = (popped) =>
    popped
      ? { inner: isNarrow ? '22%' : '30%', outer: isNarrow ? '42%' : '55%' }
      : { inner: isNarrow ? '26%' : '30%', outer: isNarrow ? '48%' : '52%' };

  const addFormCategory = formData.category.trim();
  const isUsdStockCat = addFormCategory === 'USD Stock';
  const isTwStockCat = addFormCategory === 'NTD Stock' || addFormCategory === 'NTD Preferred';
  const twLookupCode = isModalOpen && isTwStockCat ? formData.ticker.trim().toUpperCase() : '';
  const tradeTicker = twCodeKey(formData.ticker);
  const heldPosition = tradeTicker
    ? portfolioItems.find((p) => p.category === addFormCategory && twCodeKey(p.ticker) === tradeTicker)
    : null;
  const heldQty = heldPosition ? Number(heldPosition.qty) || 0 : 0;
  const tradeQty = Number(formData.amount) || 0;
  let sellError = '';
  if (formData.type === 'Sell' && tradeTicker) {
    if (heldQty <= 0) sellError = `You don't hold any ${tradeTicker} in ${addFormCategory === 'USD Stock' ? 'US' : 'Taiwan'} stocks.`;
    else if (tradeQty > heldQty) sellError = `You only hold ${heldQty.toLocaleString()} shares of ${tradeTicker}.`;
  }

  useEffect(() => {
    if (!/^[0-9A-Z]{4,6}$/.test(twLookupCode)) {
      setTwNameLookup({ status: 'idle', name: '' });
      return;
    }
    let cancelled = false;
    setTwNameLookup({ status: 'loading', name: '' });
    const timer = setTimeout(async () => {
      try {
        let name = twStockNames[twCodeKey(twLookupCode)] || '';
        if (!name) {
          const res = await fetch(`${API_URL}?action=tw_name&code=${encodeURIComponent(twLookupCode)}`);
          const json = await res.json();
          name = json && typeof json.name === 'string' ? json.name.trim() : '';
        }
        if (cancelled) return;
        setTwNameLookup({ status: name ? 'found' : 'missing', name });
        if (!name) return;
        setFormData((prev) => {
          const current = prev.stockName.trim();
          if (current && current !== autoFilledStockName.current) return prev;
          autoFilledStockName.current = name;
          return { ...prev, stockName: name };
        });
      } catch {
        if (!cancelled) setTwNameLookup({ status: 'missing', name: '' });
      }
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [twLookupCode]);

  useEffect(() => {
    fetchPortfolio();
  }, [refreshDay]);

  useEffect(() => {
    let timer;
    const sync = () => {
      clearTimeout(timer);
      setNewsTick(Date.now());
      timer = setTimeout(sync, 60000 - (Date.now() % 60000));
    };
    sync();
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let retryTimer;
    let timeout;
    const controller = new AbortController();
    const FEEDS = [
      { url: 'https://finance.yahoo.com/news/rssindex', source: 'Yahoo Finance' },
      { url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html', source: 'CNBC' },
    ];
    const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
    const cutoff = Date.now() - ONE_WEEK_MS;

    const fetchFeed = async ({ url, source }) => {
      const api = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(url)}`;
      const res = await fetch(api, { cache: 'no-store', signal: controller.signal });
      if (!res.ok) throw new Error(`News request failed: ${res.status}`);
      const data = await res.json();
      if (data.status !== 'ok') return null;
      const recent = (data.items || []).find(
        (item) => new Date(item.pubDate).getTime() > cutoff
      );
      if (!recent) return null;
      return {
        text: `${source} · ${recent.title}`,
        url: recent.link,
        summary: (recent.description || '').replace(/<[^>]+>/g, '').slice(0, 160).trim() || recent.title,
        pubDate: recent.pubDate,
      };
    };

    const refresh = async () => {
      if (cancelled) return;
      setNewsLoading(true);
      timeout = setTimeout(() => controller.abort(), 20000);
      const results = await Promise.allSettled(FEEDS.map(fetchFeed));
      clearTimeout(timeout);
      if (cancelled) return;
      const articles = results
        .filter((r) => r.status === 'fulfilled' && r.value)
        .map((r) => r.value);
      setLiveNews(articles);
      setNewsUpdatedAt(articles.length ? Date.now() : null);
      setNewsLoading(false);
      if (!articles.length) {
        retryTimer = setTimeout(() => setNewsRetry(value => value + 1), 5 * 60000);
      }
    };
    refresh();
    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(retryTimer);
      clearTimeout(timeout);
    };
  }, [refreshDay, newsRetry]);

  useEffect(() => {
    if (!poppedCard) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setPoppedCard(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [poppedCard]);

  const fetchPortfolio = async ({ silent = false } = {}) => {
    try {
      if (!silent) setIsLoading(true);
      const res = await fetch(API_URL);
      const json = await res.json();
      
      if (json.fx && typeof json.fx.twdPerUsd === 'number' && typeof json.fx.jpyPerUsd === 'number') {
        setFxRates({
          twdPerUsd: json.fx.twdPerUsd > 0 ? json.fx.twdPerUsd : DEFAULT_FX.twdPerUsd,
          jpyPerUsd: json.fx.jpyPerUsd > 0 ? json.fx.jpyPerUsd : DEFAULT_FX.jpyPerUsd,
        });
      }

      if (json.status === 'success' && json.data) {
        // Map backend summary data (6 categories + Loan)
        const formatted = json.data.map(item => ({
          category: item.category,
          amount: item.category.startsWith('USD') || item.category === 'Loan' ? item.currentUsd : item.currentNtd,
          percentage: item.percentage,
          currentNtd: item.currentNtd,
          currentUsd: item.currentUsd
        }));
        setPortfolio(formatted);
      }

      // Individual portfolio rows (stocks with tickers, cash accounts, debt)
      if (json.portfolio) {
        setPortfolioItems(json.portfolio);
      }

      // Historical snapshots for chart
      if (json.history) {
        setHistoryData(json.history);
      }

      if (Array.isArray(json.loans)) {
        setLoans(json.loans);
      }

    } catch (err) {
      console.error('Failed to fetch portfolio data', err);
    } finally {
      setIsLoading(false);
    }
  };


  const twdPerUsdSafe = fxRates.twdPerUsd > 0 ? fxRates.twdPerUsd : DEFAULT_FX.twdPerUsd;

  const totalUsdGross = portfolio.reduce((acc, curr) => {
    const isUsd = curr.category.startsWith('USD') || curr.category === 'Loan';
    const val = isUsd ? curr.amount : curr.amount / twdPerUsdSafe;
    return val > 0 ? acc + val : acc;
  }, 0);

  const totalUsdDebt = portfolio.reduce((acc, curr) => {
    const isUsd = curr.category.startsWith('USD') || curr.category === 'Loan';
    const val = isUsd ? curr.amount : curr.amount / twdPerUsdSafe;
    return val < 0 ? acc + Math.abs(val) : acc;
  }, 0);

  const totalUsdNet = totalUsdGross - totalUsdDebt;

  const fmt = (usdVal) => {
    const converted = usdVal * displayMult[currency];
    return `${CURRENCY_SYMBOLS[currency]}${converted.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
  };

  // Calculate base for percentage display based strictly on gross positive assets
  const totalGrossUsd = portfolio.reduce((acc, c) => (c.currentUsd > 0 && c.category !== 'Loan') ? acc + c.currentUsd : acc, 0);

  const enrichedPortfolio = portfolio.map(asset => {
    const valObj = Math.abs(asset.currentUsd);
    const pct = totalGrossUsd > 0 ? (valObj / totalGrossUsd) * 100 : 0;
    return {
      ...asset,
      percentage: pct
    };
  });

  // Pie Chart Data (Absolute magnitude mapping Gross Assets + Gross Liabilities)
  // so debts are visualized distinctly in the chart
  const pieData = enrichedPortfolio.map(a => ({
    name: a.category + (a.amount < 0 ? " (Debt)" : ""),
    rawAmount: a.amount,
    value: Math.abs(
      a.category.startsWith('NTD') ? a.amount : a.amount * twdPerUsdSafe
    ),
    fill: a.amount < 0 ? '#ef4444' : undefined // Custom fill hook for later versions, defaulting via pie mapping below
  }));

  // Sheet may have daily snapshots; chart shows one point per calendar month (latest snapshot in that month).
  const historyLatestPerMonth = (() => {
    const byMonth = new Map();
    for (const h of historyData) {
      const d = new Date(h.date);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const prev = byMonth.get(key);
      if (!prev || d > new Date(prev.date)) byMonth.set(key, h);
    }
    return Array.from(byMonth.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([, row]) => row);
  })();

  const historicalChartData = historyLatestPerMonth.map((h) => {
    const d = new Date(h.date);
    const label = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return {
      name: label,
      gross: Math.round((h.gross || 0) * displayMult[currency]),
      net: Math.round((h.net || 0) * displayMult[currency]),
      debt: Math.round((h.debt || 0) * displayMult[currency]),
    };
  });

  let displayChartData = historicalChartData;
  if (timeFilter === '6M') {
    displayChartData = historicalChartData.slice(-6);
  } else if (timeFilter === '1Y') {
    displayChartData = historicalChartData.slice(-12);
  }


  // Investment suggestion templates (daily noon ET rotation; personalized with holdings)
  const generateInvestmentSuggestions = (dayNumber) => {
    const usHoldings = portfolioItems.filter(a => a.category === 'USD Stock');

    const buySets = [
      [
        { ticker: 'NVDA', action: 'BUY', reason: 'AI infrastructure demand continues to accelerate. Your position ($' + Math.round(usHoldings.find(h => h.ticker === 'NVDA')?.usdValue || 0).toLocaleString() + ') is strong but NVDA remains the foundational AI compute play with expanding margins. Consider adding on any dips below $120.' },
        { ticker: 'GOOGL', action: 'BUY', reason: 'Alphabet is undervalued relative to its AI capabilities (Gemini) and cloud growth. Your ' + (usHoldings.find(h => h.ticker === 'GOOGL')?.qty || 0) + ' shares give you exposure but the P/E ratio suggests room for accumulation.' },
        { ticker: 'TSMC (2330)', action: 'HOLD', reason: 'Your largest TW position. TSMC dominates advanced chip manufacturing with 90%+ market share in sub-7nm. Geopolitical risk is the main concern — hold but do not add aggressively.' },
      ],
      [
        { ticker: 'MSFT', action: 'BUY', reason: 'Azure + Copilot monetization continues to support earnings quality. Use pullbacks to add gradually if weighting is still below your core target.' },
        { ticker: 'AMZN', action: 'BUY', reason: 'AWS AI workloads and ad margin expansion support medium-term upside. A disciplined DCA approach can reduce timing risk.' },
        { ticker: 'TSMC (2330)', action: 'HOLD', reason: 'Keep as semiconductor core exposure. Maintain position sizing discipline because geopolitics can still create sudden volatility.' },
      ],
    ];

    const sellSets = [
      [
        { ticker: 'PLUG', action: 'TRIM', reason: 'Plug Power continues burning cash with no clear path to profitability. Your 120 shares at ~$' + Math.round(usHoldings.find(h => h.ticker === 'PLUG')?.usdValue || 0).toLocaleString() + ' is a high-risk bet. Consider trimming to 50 shares and reallocating to profitable companies.' },
        { ticker: 'EVGO', action: 'TRIM', reason: 'EV charging is a tough business with slow returns. Your 50 shares carry high risk. Consider cutting to 20 and rotating into energy infrastructure (VRT, NEE).' },
      ],
      [
        { ticker: 'PLTR', action: 'TRIM', reason: 'If position weight rises too quickly after momentum runs, trim partial gains and rebalance into lower-volatility core names.' },
        { ticker: 'High-beta small caps', action: 'TRIM', reason: 'When real yields rise, high-beta speculative names often re-rate first. Reduce exposure if macro conditions tighten.' },
      ],
    ];

    const buys = buySets[((dayNumber % buySets.length) + buySets.length) % buySets.length];
    const sells = sellSets[((dayNumber % sellSets.length) + sellSets.length) % sellSets.length];

    return { buys, sells };
  };
  const suggestionDayNumber = useMemo(() => getEtRotationDayNumber(new Date(newsTick)), [newsTick]);
  const suggestions = useMemo(
    () => generateInvestmentSuggestions(suggestionDayNumber),
    [suggestionDayNumber, portfolioItems]
  );


  const analyzePortfolio = () => {
    const sections = [];

    const industryItems = [
      '🧠 AI & data centers — Optical interconnect and power/cooling for hyperscale clusters remain key. Watch: COHR, VRT.',
      '⚡ Rates & liquidity — Fed path and real yields drive US equity multiples; check yields when sizing risk.',
      '🏭 Semis & Taiwan — Equipment demand (ASML, AMAT) and TAIEX breadth matter for your US + TW book.',
    ];

    const newsItems = liveNews;
    const marketNewsLinks = [
      {
        text: 'S&P 500 (US broad market)',
        url: 'https://finance.yahoo.com/quote/%5EGSPC/',
        summary: 'Large-cap US benchmark index — use level, trend, and volatility as context for USD stocks.',
      },
      {
        text: 'TAIEX (Taiwan broad market)',
        url: 'https://finance.yahoo.com/quote/%5ETWII/',
        summary: 'Taiwan Weighted Index — overall local market tone vs your NTD / Taiwan listings.',
      },
      ...newsItems,
    ];

    sections.push({
      title: 'Industries to Monitor',
      icon: '🔭',
      color: 'var(--accent-yellow)',
      items: industryItems,
    });

    sections.push({
      title: newsLoading ? 'News to Keep an Eye On (loading…)' : liveNews.length > 0 ? 'News to Keep an Eye On (past 7 days)' : 'News unavailable — retrying automatically',
      icon: '📰',
      color: 'var(--text-tertiary)',
      links: marketNewsLinks,
    });

    return sections;
  };
  const advice = analyzePortfolio();

  // Build pie chart data from individual portfolio items (using tickers)
  const usStocksData = portfolioItems
      .filter(a => a.category === 'USD Stock' && (Number(a.usdValue) || 0) > 0)
      .map(a => ({
        ticker: a.ticker,
        displayName: a.displayName,
        name: usDisplayLabel(a.ticker, a.displayName),
        value: Number(a.usdValue) || 0,
        qty: Number(a.qty) || 0,
      }));

  const twStocksData = portfolioItems
      .filter(a => a.category === 'NTD Stock' && (Number(a.ntdValue) || 0) > 0)
      .map(a => ({
        ticker: a.ticker,
        displayName: a.displayName,
        name: twDisplayLabel(a.ticker, a.displayName),
        value: Number(a.ntdValue) || 0,
        qty: Number(a.qty) || 0,
      }));

  // Cash accounts for the edit modal (loans: Add Loan + sheet sync in backend)
  const cashAccounts = portfolioItems.filter(a =>
    a.category === 'USD Cash' || a.category === 'NTD Cash' ||
    a.category === 'USD Preferred'
  );

  const handleSaveAllCash = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      for (const [ticker, amount] of Object.entries(cashEdits)) {
        if (amount === '') continue;
        const acct = cashAccounts.find(a => a.ticker === ticker);
        if (!acct || acct.category === 'Loan') continue;
        const cur = acct.category.startsWith('NTD') ? 'NTD' : 'USD';
        await fetch(API_URL, {
          method: 'POST',
          body: JSON.stringify({ action: 'update_cash', ticker, amount: Number(amount), currency: cur }),
        });
      }
      fetchPortfolio();
    } catch (err) {
      console.error('Failed to update cash', err);
    } finally {
      setIsSaving(false);
      setIsCashModalOpen(false);
      setCashEdits({});
    }
  };

  const isPledgeForm = loanForm.loanType === 'Pledge';
  const loanFormTermMonths = Math.round(
    (Number(loanForm.periodValue) || 0) * (loanForm.periodUnit === 'years' ? 12 : 1)
  );
  const loanFormMonthlyEstimate = isPledgeForm
    ? ((Number(loanForm.principalNtd) || 0) * (Number(loanForm.annualRatePct) || 0)) / 100 / 12
    : estimateMonthlyPayment(loanForm.principalNtd, loanForm.annualRatePct, loanFormTermMonths);

  const postJson = async (payload) => {
    const res = await fetch(API_URL, { method: 'POST', body: JSON.stringify(payload) });
    return res.json().catch(() => null);
  };

  const handleAddLoan = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setLoanError('');
    const name = loanForm.loanName.trim();
    try {
      const result = await postJson({
        action: 'add_loan',
        loanType: loanForm.loanType,
        loanName: name,
        portfolioTicker: name,
        principalNtd: Number(loanForm.principalNtd),
        annualRatePct: Number(loanForm.annualRatePct) || 0,
        termMonths: isPledgeForm ? '' : loanFormTermMonths,
        startDate: loanForm.startDate,
        monthlyPaymentNtd: isPledgeForm || loanForm.monthlyPaymentNtd === '' ? '' : Number(loanForm.monthlyPaymentNtd),
        notes: loanForm.notes,
      });
      if (result && result.status !== 'success') {
        setLoanError(result.message || 'Could not save the loan.');
        return;
      }
      setIsLoanModalOpen(false);
      setLoanForm(emptyLoanForm());
      fetchPortfolio();
    } catch (err) {
      console.error('Failed to add loan', err);
      setLoanError('Could not reach the spreadsheet. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAdjustLoan = async (loan, mode) => {
    const raw = loanAdjustAmounts[loan.portfolioTicker] ?? '';
    const amount = Number(raw);
    if (raw === '' || !(amount >= 0)) return;
    setAdjustingLoan(loan.portfolioTicker);
    setLoanError('');
    try {
      const result = await postJson({
        action: 'adjust_loan',
        portfolioTicker: loan.portfolioTicker,
        mode,
        amountNtd: amount,
      });
      if (result && result.status !== 'success') {
        setLoanError(result.message || 'Could not update the loan.');
        return;
      }
      if (result) {
        setLoans((prev) => prev.map((l) => (l.portfolioTicker === loan.portfolioTicker
          ? { ...l, remainingNtd: result.remainingNtd, monthlyPaymentNtd: (result.remainingNtd * l.annualRatePct) / 1200 }
          : l)));
      }
      setLoanAdjustAmounts((prev) => ({ ...prev, [loan.portfolioTicker]: '' }));
      fetchPortfolio({ silent: true });
    } catch (err) {
      console.error('Failed to adjust loan', err);
      setLoanError('Could not reach the spreadsheet. Please try again.');
    } finally {
      setAdjustingLoan(null);
    }
  };

  const openTradeModal = () => {
    setAddError('');
    setIsModalOpen(true);
  };

  const handleAddAsset = async (e) => {
    e.preventDefault();
    if (sellError) {
      setAddError(sellError);
      return;
    }
    setAddError('');
    setIsSaving(true);
    const qty = Number(formData.amount);
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        body: JSON.stringify({ 
          action: 'update_ledger', 
          date: formData.date, 
          category: formData.category, 
          ticker: formData.ticker, 
          qty,
          type: formData.type,
          price: Number(formData.price) || 0,
          displayName: formData.stockName.trim(),
        }),
      });
      const json = await res.json().catch(() => null);
      if (json && json.error) {
        setAddError(json.error);
        return;
      }

      setIsModalOpen(false);
      autoFilledStockName.current = '';
      setFormData({
        date: new Date().toISOString().split('T')[0],
        category: formData.category,
        ticker: '',
        stockName: '',
        amount: '',
        type: 'Buy',
        price: '',
      });
      fetchPortfolio();
    } catch (err) {
      console.error('Failed to update asset', err);
      setAddError('Could not reach the spreadsheet. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };



  const latestSnap = historyData.length > 0 ? historyData[historyData.length - 1] : null;
  const kpiNet = latestSnap ? latestSnap.net : totalUsdNet;
  const kpiGross = latestSnap ? latestSnap.gross : totalUsdGross;
  const kpiDebt = latestSnap ? latestSnap.debt : totalUsdDebt;
  const prevMonthSnap = historyLatestPerMonth.length > 1 ? historyLatestPerMonth[historyLatestPerMonth.length - 2] : null;
  const netChangePct = prevMonthSnap && prevMonthSnap.net ? ((kpiNet - prevMonthSnap.net) / Math.abs(prevMonthSnap.net)) * 100 : null;
  const debtRatioPct = kpiGross > 0 ? (kpiDebt / kpiGross) * 100 : 0;
  const todayLabel = new Intl.DateTimeFormat(language === 'zh' ? 'zh-TW' : 'en-US', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  }).format(new Date(newsTick));

  const splash = splashPhase !== 'hidden' && (
    <LoadingScreen language={language} leaving={splashPhase === 'leaving'} />
  );

  return (
    <>
    {splash}
    {!isLoading && (
    <div className="app-shell">
      <aside className="sidebar" aria-label={t.navigation}>
        <div className="brand">
          <img className="brand__logo" src="/favicon.jpg" alt="" />
          <div style={{ minWidth: 0 }}>
            <div className="brand__name">{t.appTitle}</div>
            <div className="brand__tagline">{t.appSubtitle}</div>
          </div>
        </div>

        <nav className="sidebar__section">
          <div className="sidebar__label">{t.navigation}</div>
          {NAV_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`nav-item${activeTab === tab.key ? ' nav-item--active' : ''}`}
              aria-current={activeTab === tab.key ? 'page' : undefined}
              onClick={() => setActiveTab(tab.key)}
            >
              <span className="nav-item__icon"><Icon name={tab.icon} /></span>
              {t.tabs[tab.key]}
            </button>
          ))}
        </nav>

        <div className="sidebar__section">
          <div className="sidebar__label">{t.actions}</div>
          <button type="button" className="nav-item" onClick={() => { setLoanError(''); setIsLoansListOpen(true); }}>
            <span className="nav-item__icon"><Icon name="landmark" /></span>
            {t.loans}
          </button>
          <button type="button" className="nav-item" onClick={() => { setCashEdits({}); setIsCashModalOpen(true); }}>
            <span className="nav-item__icon"><Icon name="wallet" /></span>
            {t.editCash}
          </button>
          <a className="nav-item" href={SPREADSHEET_URL} target="_blank" rel="noopener noreferrer">
            <span className="nav-item__icon"><Icon name="sheet" /></span>
            {t.sheet}
            <span className="nav-item__trail"><Icon name="external" size={14} /></span>
          </a>
        </div>

        <div className="sidebar__footer">
          <div className="sidebar__label">{t.preferences}</div>
          <div className="segmented" role="group" aria-label="Language">
            {[{ key: 'zh', label: t.languageZh }, { key: 'en', label: t.languageEn }].map((lang) => (
              <button
                key={lang.key}
                type="button"
                className={`segmented__btn${language === lang.key ? ' segmented__btn--active' : ''}`}
                onClick={() => setLanguage(lang.key)}
              >
                {lang.label}
              </button>
            ))}
          </div>
          <div className="segmented" role="group" aria-label="Theme">
            {[{ key: 'dark', icon: 'moon', label: t.themeDark }, { key: 'light', icon: 'sun', label: t.themeLight }].map((opt) => (
              <button
                key={opt.key}
                type="button"
                className={`segmented__btn${theme === opt.key ? ' segmented__btn--active' : ''}`}
                onClick={() => setTheme(opt.key)}
              >
                <Icon name={opt.icon} size={14} />
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </aside>

      <main className="main">
      {poppedCard && <div className="popped-out-backdrop" onClick={() => setPoppedCard(null)} />}

      <div className="mobile-header">
        <div className="brand">
          <img className="brand__logo" src="/favicon.jpg" alt="" />
          <div style={{ minWidth: 0 }}>
            <div className="brand__name">{t.appTitle}</div>
            <div className="brand__tagline">{t.appSubtitle}</div>
          </div>
        </div>
        <div className="mobile-header__controls">
          <div className="segmented" role="group" aria-label="Language">
            {[{ key: 'zh', label: '中' }, { key: 'en', label: 'EN' }].map((lang) => (
              <button
                key={lang.key}
                type="button"
                className={`segmented__btn${language === lang.key ? ' segmented__btn--active' : ''}`}
                onClick={() => setLanguage(lang.key)}
              >
                {lang.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setTheme((v) => (v === 'dark' ? 'light' : 'dark'))}
            aria-label={theme === 'dark' ? t.themeLight : t.themeDark}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
        </div>
      </div>

      <header className="topbar">
        <div>
          <div className="topbar__eyebrow">{todayLabel}</div>
          <h1 className="topbar__title">{t.tabs[activeTab]}</h1>
          <div className="topbar__meta">
            1 USD = NT${twdPerUsdSafe.toFixed(2)} · ¥{(fxRates.jpyPerUsd > 0 ? fxRates.jpyPerUsd : DEFAULT_FX.jpyPerUsd).toFixed(1)}
          </div>
        </div>
        <div className="topbar__actions">
          <div className="segmented" role="group" aria-label="Display currency">
            {['USD', 'NTD', 'JPY'].map((c) => (
              <button
                key={c}
                type="button"
                className={`segmented__btn${currency === c ? ' segmented__btn--active' : ''}`}
                onClick={() => setCurrency(c)}
              >
                {c}
              </button>
            ))}
          </div>
          <button type="button" className="primary-btn topbar__add" onClick={openTradeModal}>
            <Icon name="plus" />
            {t.addStock}
          </button>
        </div>
      </header>

      <div className="quick-actions">
        <button type="button" className="quick-action quick-action--primary" onClick={openTradeModal}>
          <Icon name="plus" size={20} />
          {t.addStock}
        </button>
        <button type="button" className="quick-action" onClick={() => { setLoanError(''); setIsLoansListOpen(true); }}>
          <Icon name="landmark" size={20} />
          {t.loans}
        </button>
        <button type="button" className="quick-action" onClick={() => { setCashEdits({}); setIsCashModalOpen(true); }}>
          <Icon name="wallet" size={20} />
          {t.editCash}
        </button>
        <a className="quick-action" href={SPREADSHEET_URL} target="_blank" rel="noopener noreferrer">
          <Icon name="sheet" size={20} />
          {t.sheet}
        </a>
      </div>

      {activeTab === 'overview' && (
      <>
      <div className="kpi-grid">
        <div className="glass-card kpi-card kpi-card--accent">
          <div className="kpi-card__head">
            <span className="stat-label">{t.netEquity}</span>
            <span className="kpi-card__icon"><Icon name="trendingUp" /></span>
          </div>
          <div className="kpi-card__value" style={{ color: 'var(--accent-yellow)' }}>{fmt(kpiNet)}</div>
          <div className="kpi-card__meta">
            {netChangePct != null && (
              <span className={`delta ${netChangePct >= 0 ? 'delta--up' : 'delta--down'}`}>
                {netChangePct >= 0 ? '▲' : '▼'} {Math.abs(netChangePct).toFixed(1)}%
              </span>
            )}
            <span>{netChangePct != null ? t.vsLastMonth : t.assetsMinusDebt}</span>
          </div>
        </div>

        <div className="glass-card kpi-card">
          <div className="kpi-card__head">
            <span className="stat-label">{t.totalAssets}</span>
            <span className="kpi-card__icon"><Icon name="coins" /></span>
          </div>
          <div className="kpi-card__value">{fmt(kpiGross)}</div>
          <div className="kpi-card__meta">{t.equityPlusDebt}</div>
        </div>

        <button
          type="button"
          className="glass-card kpi-card kpi-card--button"
          onClick={() => { setLoanError(''); setIsLoansListOpen(true); }}
          title={t.manageLoans}
        >
          <div className="kpi-card__head">
            <span className="stat-label">{t.remainingDebt}</span>
            <span className="kpi-card__icon kpi-card__icon--danger"><Icon name="trendingDown" /></span>
          </div>
          <div className="kpi-card__value" style={{ color: 'var(--danger)' }}>{fmt(kpiDebt)}</div>
          <div className="kpi-card__meta">
            <span>{t.debtRatio} {debtRatioPct.toFixed(1)}%</span>
            <span>·</span>
            <span style={{ color: 'var(--accent-yellow)', fontWeight: 700 }}>{t.manageLoans} ›</span>
          </div>
        </button>
      </div>

      <div className="dashboard-grid">

        <div className={`glass-card insight-card ${poppedCard === 'history' ? 'popped-out' : ''}`} style={{ gridColumn: '1 / -1', minHeight: '300px' }}>
          <div onClick={() => setPoppedCard(p => p === 'history' ? null : 'history')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', cursor: 'pointer' }}>
            <h2 style={{ fontWeight: 600, margin: 0 }}>{t.equityHistory} ({currency})</h2>
            <span style={{ fontSize: '1.5rem', color: 'var(--text-tertiary)' }}>{poppedCard === 'history' ? '✕' : '⤢'}</span>
          </div>
          
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
              {['6M', '1Y', 'All'].map(tf => (
                <button 
                  key={tf}
                  onClick={() => setTimeFilter(tf)}
                  style={{ 
                    padding: '0.25rem 0.75rem', 
                    borderRadius: '20px', 
                    border: '1px solid rgba(234, 179, 8, 0.25)', 
                    background: timeFilter === tf ? '#facc15' : 'transparent',
                    color: timeFilter === tf ? '#0a0a0a' : 'var(--text-tertiary)',
                    fontWeight: 600,
                    cursor: 'pointer',
                    fontSize: '0.85rem'
                  }}
                >
                  {tf}
                </button>
              ))}
            </div>
          {displayChartData.length > 0 ? (
             <div className="chart-wrap" style={{ width: '100%', height: poppedCard === 'history' ? (isNarrow ? Math.min(380, Math.round(viewportH * 0.55)) : Math.round(viewportH * 0.65)) : 280 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={displayChartData} margin={{ top: 8, right: 8, left: 4, bottom: 28 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis
                      dataKey="name"
                      stroke="#737373"
                      interval={0}
                      angle={-32}
                      textAnchor="end"
                      height={48}
                      tick={{ fontSize: 10, fill: '#737373' }}
                    />
                    <YAxis stroke="#737373" />
                    <Tooltip contentStyle={chartTooltipStyle} formatter={(val) => `${CURRENCY_SYMBOLS[currency]}${val.toLocaleString()}`} />
                    <Legend />
                    <Line type="monotone" dataKey="gross" name={`Gross Assets (${currency})`} stroke={chartInk} strokeWidth={2} strokeOpacity={0.85} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                    <Line type="monotone" dataKey="net" name={`Net Equity (${currency})`} stroke={chartAccent} strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                    <Line type="monotone" dataKey="debt" name={`Debt (${currency})`} stroke="#ef4444" strokeWidth={2} strokeDasharray="5 5" dot={{ r: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
             </div>
          ) : (
            <p style={{ color: 'var(--text-tertiary)' }}>{t.noHistory}</p>
          )}
          
        </div>
      </div>

      <div className="dashboard-grid">
        <div className={`glass-card ${poppedCard === 'distribution' ? 'popped-out' : ''}`}>
          <div onClick={() => setPoppedCard(p => p === 'distribution' ? null : 'distribution')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', marginBottom: '1rem' }}>
            <h2 style={{ fontWeight: 600, margin: 0 }}>{t.totalValueDistribution}</h2>
            <span style={{ fontSize: '1.5rem', color: 'var(--text-tertiary)' }}>{poppedCard === 'distribution' ? '✕' : '⤢'}</span>
          </div>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'stretch' }}>
            <div
              className="chart-wrap"
              style={{
                width: '100%',
                minWidth: 0,
                height: poppedCard === 'distribution' ? poppedChartHeight : collapsedChartHeight,
                minHeight: poppedCard === 'distribution' ? poppedChartHeight : collapsedChartHeight,
              }}
            >
              <ResponsiveContainer width="100%" height={poppedCard === 'distribution' ? poppedChartHeight : collapsedChartHeight}>
                <PieChart>
                  <Pie 
                    data={pieData} 
                    dataKey="value" 
                    nameKey="name" 
                    cx="48%" 
                    cy="50%" 
                    innerRadius={pieRadii(poppedCard === 'distribution').inner}
                    outerRadius={pieRadii(poppedCard === 'distribution').outer}
                    paddingAngle={4}
                    label={makePieLabel(poppedCard === 'distribution' && !isNarrow)}
                    labelLine={false}
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.fill || pieColors[index % pieColors.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(value) =>
                      `${CURRENCY_SYMBOLS[currency]}${pieNtdEquivToDisplay(value, currency, fxRates).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
                    } 
                    contentStyle={chartTooltipStyle}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="pie-legend">
              {pieData.map((entry, index) => (
                <div key={entry.name} className="pie-legend-item">
                  <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: entry.fill || pieColors[index % pieColors.length], flexShrink: 0 }}></span>
                  <span>{entry.name}</span>
                </div>
              ))}
            </div>
          </div>
          
        </div>

        {/* Allocation List Card */}
        <div className={`glass-card ${poppedCard === 'allocation' ? 'popped-out' : ''}`}>
          <div onClick={() => setPoppedCard(p => p === 'allocation' ? null : 'allocation')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', marginBottom: '1.5rem' }}>
            <h2 style={{ fontWeight: 600, margin: 0 }}>{t.assetAllocation}</h2>
            <span style={{ fontSize: '1.5rem', color: 'var(--text-tertiary)' }}>{poppedCard === 'allocation' ? '✕' : '⤢'}</span>
          </div>
          
          <div className="card-scroll" style={{ maxHeight: poppedCard === 'allocation' ? 'none' : '300px', overflowY: 'auto', paddingRight: '0.5rem' }}>
            {enrichedPortfolio.map((asset) => (
               <div key={asset.category} className="allocation-item">
                 <div className="allocation-header">
                   <span style={{ fontWeight: '700', color: asset.amount < 0 ? 'var(--danger)' : 'var(--text-primary)' }}>{asset.category} {asset.amount < 0 && '(Liability)'}</span>
                   {asset.amount > 0 && (
                     <span style={{ color: 'var(--text-secondary)', fontWeight: '600', fontSize: '0.9rem' }}>
                        {(asset.percentage || 0).toFixed(1)}%
                     </span>
                   )}
                 </div>
                 {asset.amount > 0 && (
                   <div className="progress-track" style={{ height: '6px' }}>
                     <div 
                       className="progress-fill" 
                       style={{ width: `${Math.min(100, asset.percentage || 0)}%`, background: 'var(--success)' }}
                     ></div>
                   </div>
                 )}
                 <div style={{ marginTop: '0.5rem', fontSize: '0.95rem', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                    <span>{fmt(asset.currentUsd)}</span>
                 </div>
               </div>
            ))}
          </div>
        </div>

        {/* ROI Tracking Card */}
        <div className={`glass-card ${poppedCard === 'roi' ? 'popped-out' : ''}`}>
          <div onClick={() => setPoppedCard(p => p === 'roi' ? null : 'roi')} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', marginBottom: '1.5rem' }}>
            <h2 style={{ fontWeight: 600, margin: 0 }}>{t.roiTracking}</h2>
            <span style={{ fontSize: '1.5rem', color: 'var(--text-tertiary)' }}>{poppedCard === 'roi' ? '✕' : '⤢'}</span>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
            <button
              onClick={(e) => { e.stopPropagation(); setRoiTab('US'); }}
              style={{
                flex: 1,
                padding: '0.4rem',
                background: roiTab === 'US' ? '#facc15' : 'var(--surface-input)',
                color: roiTab === 'US' ? '#0a0a0a' : 'var(--text-secondary)',
                border: roiTab === 'US' ? '1px solid transparent' : '1px solid var(--surface-input-border)',
                borderRadius: '8px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >🇺🇸 US</button>
            <button
              onClick={(e) => { e.stopPropagation(); setRoiTab('TW'); }}
              style={{
                flex: 1,
                padding: '0.4rem',
                background: roiTab === 'TW' ? '#facc15' : 'var(--surface-input)',
                color: roiTab === 'TW' ? '#0a0a0a' : 'var(--text-secondary)',
                border: roiTab === 'TW' ? '1px solid transparent' : '1px solid var(--surface-input-border)',
                borderRadius: '8px',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
            >🇹🇼 TW</button>
          </div>
          
          <div className="card-scroll" style={{ maxHeight: poppedCard === 'roi' ? 'none' : '300px', overflowY: 'auto', paddingRight: '0.5rem' }}>
             {portfolioItems.filter(i => {
                const targetCategory = roiTab === 'US' ? 'USD Stock' : 'NTD Stock';
                const isTarget = i.category === targetCategory || (targetCategory === 'NTD Stock' && i.category === 'NTD Preferred');
                return isTarget && Number(i.usdValue) !== 0;
             }).length === 0 && (
                <p style={{ color: 'var(--text-tertiary)', fontSize: '0.9rem', textAlign: 'center', marginTop: '1rem' }}>
                  {t.noRoiStocks.replace('{market}', roiTab)}
                </p>
             )}
             {portfolioItems.filter(i => {
                const targetCategory = roiTab === 'US' ? 'USD Stock' : 'NTD Stock';
                const isTarget = i.category === targetCategory || (targetCategory === 'NTD Stock' && i.category === 'NTD Preferred');
                return isTarget && Number(i.usdValue) !== 0;
             }).map(item => {
               const histPrice = Number(item.histPrice) || 0;
               const qty = Number(item.qty) || 1;
               const isNtd = item.category === 'NTD Stock' || item.category === 'NTD Preferred';
               
               const curPriceUsd = Number(item.usdValue) / qty;
               const curPriceNtd = Number(item.ntdValue) / qty;
               const currentPrice = isNtd ? curPriceNtd : curPriceUsd;
               
               const roi = histPrice > 0 ? ((currentPrice / histPrice) - 1) * 100 : 0;
               const isPositive = roi >= 0;
               
               return (
                 <div key={item.ticker} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.75rem 0', borderBottom: '1px solid var(--divider)', alignItems: 'center' }}>
                   <div>
                     <strong style={{ fontSize: '1rem', color: 'var(--text-primary)' }}>
                       {item.category === 'USD Stock'
                         ? usDisplayLabel(item.ticker, item.displayName)
                         : twDisplayLabel(item.ticker, item.displayName)}
                     </strong>
                     <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginTop: '0.1rem' }}>Qty: {qty}</div>
                   </div>
                   <div style={{ textAlign: 'right' }}>
                     <div style={{ color: isPositive ? 'var(--success)' : 'var(--danger)', fontWeight: 700, fontSize: '1.1rem' }}>
                       {histPrice > 0 ? `${isPositive ? '+' : ''}${roi.toFixed(2)}%` : 'TBD'}
                     </div>
                     <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.1rem' }}>
                       {isNtd ? 'NT$' : '$'}{currentPrice.toFixed(2)} / {histPrice > 0 ? `${isNtd ? 'NT$' : '$'}${histPrice.toFixed(2)}` : 'Wait'}
                     </div>
                   </div>
                 </div>
               );
             })}
          </div>
        </div>
      </div>
      </>
      )}

      {activeTab === 'advice' && (
        <div className="dashboard-grid">
          <div className="glass-card portfolio-advice-card" style={{ gridColumn: '1 / -1' }}>
            <div className="advice-main-head">
              <h3 className="advice-card-title">{t.investmentSuggestions}</h3>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '1.5rem', lineHeight: 1.55 }}>
              {t.suggestionHint}
              {newsUpdatedAt && <span style={{ display: 'block', marginTop: '0.5rem' }}>
                {language === 'zh' ? '新聞更新時間：' : 'News refreshed: '}
                {new Intl.DateTimeFormat(language === 'zh' ? 'zh-TW' : 'en-US', {
                  timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short',
                }).format(new Date(newsUpdatedAt))} ET
              </span>}
            </p>
            <div className="advice-suggestion-columns">
              <div className="advice-suggestion-panel advice-suggestion-panel--buy">
                <h3 className="advice-suggestion-panel__heading">{t.buyAccumulate}</h3>
                {suggestions.buys.map((s, i) => (
                  <div
                    key={i}
                    className={`advice-suggestion-row advice-suggestion-row--buy${i < suggestions.buys.length - 1 ? ' advice-suggestion-row--border-buy' : ''}`}
                  >
                    <div className="advice-suggestion-row__meta">
                      <span className={`advice-suggestion-badge ${s.action === 'BUY' ? 'advice-suggestion-badge--buy' : 'advice-suggestion-badge--hold'}`}>{s.action}</span>
                      <strong className="advice-suggestion-ticker advice-suggestion-ticker--buy">{s.ticker}</strong>
                    </div>
                    <p className="advice-suggestion-reason advice-suggestion-reason--buy">{s.reason}</p>
                  </div>
                ))}
              </div>
              <div className="advice-suggestion-panel advice-suggestion-panel--sell">
                <h3 className="advice-suggestion-panel__heading">{t.sellTrim}</h3>
                {suggestions.sells.map((s, i) => (
                  <div
                    key={i}
                    className={`advice-suggestion-row advice-suggestion-row--sell${i < suggestions.sells.length - 1 ? ' advice-suggestion-row--border-sell' : ''}`}
                  >
                    <div className="advice-suggestion-row__meta">
                      <span className={`advice-suggestion-badge ${s.action === 'SELL' ? 'advice-suggestion-badge--sell' : 'advice-suggestion-badge--trim'}`}>{s.action}</span>
                      <strong className="advice-suggestion-ticker advice-suggestion-ticker--sell">{s.ticker}</strong>
                    </div>
                    <p className="advice-suggestion-reason advice-suggestion-reason--sell">{s.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="glass-card insight-card portfolio-advice-card" style={{ gridColumn: '1 / -1', minHeight: '300px' }}>
            <div className="advice-main-head">
              <h3 className="advice-card-title">
                {t.aiAdvisorTitle}
              </h3>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', marginTop: '1rem' }}>
              {advice.map((section, idx) => (
                 <div key={idx} className="advisor-section-card" style={{ borderLeft: `6px solid ${section.color}` }}>
                   <div className="advice-section-head">
                     <span style={{ fontSize: '1.3rem', flexShrink: 0 }}>{section.icon}</span>
                     <h3 className="advice-card-title" style={{ margin: 0 }}>{section.title}</h3>
                   </div>
                   {section.items && section.items.map((item, i) => (
                     <p key={i} style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', fontWeight: 500, lineHeight: '1.7', margin: '0 0 0.5rem 0', paddingLeft: '0.5rem', borderLeft: '2px solid var(--divider)' }}>{item}</p>
                   ))}
                   {section.links && (
                     <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                       {section.links.map((link, i) => (
                         <li key={i} style={{ marginBottom: '1rem' }}>
                           <a 
                             href={link.url} 
                             target="_blank" 
                             rel="noopener noreferrer" 
                             className="advice-market-link"
                             style={{ fontWeight: 600, fontSize: '0.95rem', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                           >
                             🔗 {link.text}
                           </a>
                           {link.summary && (
                             <p style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)', margin: '0.25rem 0 0 1.5rem', lineHeight: '1.5', fontWeight: 400 }}>{link.summary}</p>
                           )}
                         </li>
                       ))}
                     </ul>
                   )}
                 </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'holdings' && (
        <div className="dashboard-grid">
          <div className="holdings-section">
            <h2 style={{ fontWeight: 600, marginBottom: '2rem' }}>{t.equityPortfolioBreakdown}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '2rem' }}>
              
              <div className={`glass-card ${poppedCard === 'us' ? 'popped-out' : ''}`}>
                <div
                  className="expand-card-hit"
                  onClick={() => setPoppedCard(p => p === 'us' ? null : 'us')}
                  style={{ justifyContent: 'space-between', cursor: 'pointer', marginBottom: '1rem' }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPoppedCard(p => p === 'us' ? null : 'us'); } }}
                >
                  <h3 style={{ color: 'var(--accent-yellow)', margin: 0 }}>{t.usStocksTitle} — ${usStocksData.reduce((s, e) => s + e.value, 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}</h3>
                  <span style={{ fontSize: '1.5rem', color: 'var(--text-tertiary)' }}>{poppedCard === 'us' ? '✕' : '⤢'}</span>
                </div>
                {usStocksData.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'stretch' }}>
                    <div
                      className="chart-wrap"
                      style={{
                        width: '100%',
                        minWidth: 0,
                        height: poppedCard === 'us' ? poppedChartHeight : collapsedChartHeight,
                        minHeight: poppedCard === 'us' ? poppedChartHeight : collapsedChartHeight,
                      }}
                    >
                      <ResponsiveContainer width="100%" height={poppedCard === 'us' ? poppedChartHeight : collapsedChartHeight}>
                        <PieChart>
                          <Pie 
                            data={usStocksData} 
                            dataKey="value" 
                            nameKey="name" 
                            cx="50%" 
                            cy="50%" 
                            innerRadius={pieRadii(poppedCard === 'us').inner}
                            outerRadius={pieRadii(poppedCard === 'us').outer}
                            paddingAngle={4}
                            label={makeHoldingsPieLabel(poppedCard === 'us' && !isNarrow)}
                            labelLine={false}
                            isAnimationActive={false}
                            activeIndex={-1}
                            activeShape={null}
                          >
                            {usStocksData.map((e, index) => <Cell key={e.ticker} fill={pieColors[index % pieColors.length]} />)}
                          </Pie>
                          <Tooltip formatter={(val) => `${CURRENCY_SYMBOLS.USD}${(val).toLocaleString()}`} contentStyle={chartTooltipStyle} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="pie-legend pie-legend--two-rows">
                      {usStocksData.map((e, index) => {
                        const total = usStocksData.reduce((s, i) => s + i.value, 0);
                        const pctNum = total > 0 ? (e.value / total) * 100 : 0;
                        const pctStr = `${Number(pctNum.toFixed(1))}%`;
                        const legName = pieLegendStockName(e.ticker, e.displayName);
                        return (
                          <div key={e.ticker} className="pie-legend-item">
                            <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: pieColors[index % pieColors.length], flexShrink: 0 }}></span>
                            <span>{legName} · {e.ticker} · {pctStr} ({pieLegendShareSuffix(e.qty)})</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : <p style={{ color: 'var(--text-tertiary)' }}>{t.noUsStocks}</p>}
              </div>

              <div className={`glass-card ${poppedCard === 'tw' ? 'popped-out' : ''}`}>
                <div
                  className="expand-card-hit"
                  onClick={() => setPoppedCard(p => p === 'tw' ? null : 'tw')}
                  style={{ justifyContent: 'space-between', cursor: 'pointer', marginBottom: '1rem' }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPoppedCard(p => p === 'tw' ? null : 'tw'); } }}
                >
                  <h3 style={{ color: 'var(--accent-yellow)', margin: 0 }}>{t.twStocksTitle} — NT${twStocksData.reduce((s, e) => s + e.value, 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}</h3>
                  <span style={{ fontSize: '1.5rem', color: 'var(--text-tertiary)' }}>{poppedCard === 'tw' ? '✕' : '⤢'}</span>
                </div>
                {twStocksData.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'stretch' }}>
                    <div
                      className="chart-wrap"
                      style={{
                        width: '100%',
                        minWidth: 0,
                        height: poppedCard === 'tw' ? poppedChartHeight : collapsedChartHeight,
                        minHeight: poppedCard === 'tw' ? poppedChartHeight : collapsedChartHeight,
                      }}
                    >
                      <ResponsiveContainer width="100%" height={poppedCard === 'tw' ? poppedChartHeight : collapsedChartHeight}>
                        <PieChart>
                          <Pie 
                            data={twStocksData} 
                            dataKey="value" 
                            nameKey="name" 
                            cx="50%" 
                            cy="50%" 
                            innerRadius={pieRadii(poppedCard === 'tw').inner}
                            outerRadius={pieRadii(poppedCard === 'tw').outer}
                            paddingAngle={4}
                            label={makeHoldingsPieLabel(poppedCard === 'tw' && !isNarrow)}
                            labelLine={false}
                            isAnimationActive={false}
                            activeIndex={-1}
                            activeShape={null}
                          >
                            {twStocksData.map((e, index) => <Cell key={e.ticker} fill={pieColors[(index + 4) % pieColors.length]} />)}
                          </Pie>
                          <Tooltip formatter={(val) => `${CURRENCY_SYMBOLS.NTD}${(val).toLocaleString()}`} contentStyle={chartTooltipStyle} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="pie-legend pie-legend--one-column">
                      {twStocksData.map((e, index) => {
                        const total = twStocksData.reduce((s, i) => s + i.value, 0);
                        const pctNum = total > 0 ? (e.value / total) * 100 : 0;
                        const pctStr = `${Number(pctNum.toFixed(1))}%`;
                        const legName = pieLegendStockName(e.ticker, e.displayName);
                        return (
                          <div key={e.ticker} className="pie-legend-item">
                            <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: pieColors[(index + 4) % pieColors.length], flexShrink: 0 }}></span>
                            <span>{legName} · {e.ticker} · {pctStr} ({pieLegendShareSuffix(e.qty)})</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : <p style={{ color: 'var(--text-tertiary)' }}>{t.noTwStocks}</p>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* UPDATE ASSET MODAL */}
      <div className={`modal-overlay ${isModalOpen ? 'active' : ''}`} onClick={() => setIsModalOpen(false)} role="presentation">
        <div className="modal-content" onClick={e => e.stopPropagation()}>
          <h2 style={{ marginBottom: '1.25rem' }}>Add Stock</h2>
          <form onSubmit={handleAddAsset}>
            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label>Date</label>
              <input 
                type="date" 
                className="form-control" 
                value={formData.date}
                onChange={e => setFormData({...formData, date: e.target.value})}
                required
              />
            </div>
            
            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label>Market</label>
              <div className="segmented segmented--block" role="group" aria-label="Market">
                {STOCK_MARKETS.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    className={`segmented__btn${addFormCategory === m.key ? ' segmented__btn--active' : ''}`}
                    onClick={() => setFormData({ ...formData, category: m.key })}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: '1rem' }}>
              <label>
                {isUsdStockCat
                  ? 'US ticker (exchange symbol)'
                  : isTwStockCat
                    ? 'Taiwan stock code (numeric / letter suffix)'
                    : 'Ticker / account identifier'}
              </label>
              <input 
                type="text"
                className="form-control" 
                placeholder={
                  isUsdStockCat
                    ? 'e.g. AAPL, MSFT'
                    : isTwStockCat
                      ? 'e.g. 2330, 00687B, 2887E'
                      : 'Pick category first (e.g. USD Stock or NTD Stock)'
                }
                value={formData.ticker}
                onChange={e => setFormData({
                  ...formData,
                  ticker: e.target.value,
                  category: marketForTicker(e.target.value, formData.category),
                  stockName: formData.stockName === autoFilledStockName.current ? '' : formData.stockName,
                })}
                required
              />
            </div>

            {(isUsdStockCat || isTwStockCat) && (
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label>Stock name {isTwStockCat ? '(auto-filled)' : '(optional)'}</label>
                <input
                  type="text"
                  className="form-control"
                  placeholder={isTwStockCat ? 'e.g. 元大台灣50 — filled in from TWSE / TPEx' : 'e.g. Apple'}
                  value={formData.stockName}
                  onChange={e => setFormData({ ...formData, stockName: e.target.value })}
                />
                <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '0.35rem', marginBottom: 0 }}>
                  {isTwStockCat && twNameLookup.status === 'loading' && 'Looking up name…'}
                  {isTwStockCat && twNameLookup.status === 'found' && `Found: ${twNameLookup.name}. `}
                  {isTwStockCat && twNameLookup.status === 'missing' && 'Name not found. Type it in, or leave blank. '}
                  {twNameLookup.status !== 'loading' && (
                    <>Saved to the <strong>DisplayName</strong> column (C) of the Portfolio sheet. <strong>Ticker</strong> stays in column B for prices.</>
                  )}
                </p>
              </div>
            )}

            <div className="form-group" style={{ marginBottom: '1rem', display: 'flex', gap: '1rem' }}>
              <div style={{ flex: 1 }}>
                <label>Type</label>
                <select 
                  className="form-control"
                  value={formData.type}
                  onChange={e => setFormData({...formData, type: e.target.value})}
                >
                  <option value="Buy">Buy</option>
                  <option value="Sell">Sell</option>
                </select>
              </div>
              <div style={{ flex: 1 }}>
                <label>Price (Per Share) *Optional</label>
                <input 
                  type="number"
                  className="form-control"
                  placeholder="e.g. 150.00"
                  value={formData.price}
                  onChange={e => setFormData({...formData, price: e.target.value})}
                  step="0.01"
                  min="0"
                />
              </div>
            </div>
            
            <div className="form-group" style={{ marginBottom: '1.25rem' }}>
              <label>Quantity</label>
              <input 
                type="number" 
                className="form-control" 
                placeholder="e.g. 50 (shares)"
                value={formData.amount}
                onChange={e => setFormData({...formData, amount: e.target.value})}
                min="0"
                required
              />
              {tradeTicker && !sellError && (
                <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '0.35rem', marginBottom: 0 }}>
                  {heldQty > 0
                    ? `Currently holding ${heldQty.toLocaleString()} shares` +
                      (tradeQty > 0 ? ` → ${(formData.type === 'Sell' ? heldQty - tradeQty : heldQty + tradeQty).toLocaleString()} after this trade` : '')
                    : 'New position'}
                </p>
              )}
            </div>
            {(sellError || addError) && <p className="loan-error">{sellError || addError}</p>}
            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={() => setIsModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary-btn" disabled={isSaving || !!sellError}>
                {isSaving ? 'Saving...' : formData.type === 'Sell' ? 'Record Sell' : 'Record Buy'}
              </button>
            </div>
          </form>
        </div>
      </div>



      {/* LOANS LIST MODAL */}
      <div className={`modal-overlay ${isLoansListOpen ? 'active' : ''}`} onClick={() => setIsLoansListOpen(false)} role="presentation">
        <div className="modal-content" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
          <h2 style={{ marginBottom: '0.5rem' }}>📉 Loans</h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)', marginBottom: '1rem' }}>
            Installment loans pay down automatically every month. For stock-pledge loans (股票質押), enter an amount below and tap Borrow, Repay, or Set balance.
          </p>
          {loanError && <p className="loan-error">{loanError}</p>}
          {loans.length === 0 && (
            <p style={{ color: 'var(--text-tertiary)' }}>No loans yet.</p>
          )}
          {loans.map((loan) => {
            const isPledge = loan.loanType === 'Pledge';
            const busy = adjustingLoan === loan.portfolioTicker;
            const amountRaw = loanAdjustAmounts[loan.portfolioTicker] ?? '';
            const canAdjust = !busy && amountRaw !== '' && Number(amountRaw) >= 0;
            return (
              <div key={loan.portfolioTicker} className="loan-row">
                <div className="loan-row__head">
                  <strong>{loan.loanName}</strong>
                  <span className={`loan-badge${isPledge ? ' loan-badge--pledge' : ''}`}>
                    {isPledge ? 'Stock pledge 質押' : 'Installment 分期'}
                  </span>
                </div>
                <div className="loan-row__balance">{formatNtd(loan.remainingNtd)}</div>
                <div className="loan-row__meta">
                  {Number(loan.annualRatePct) || 0}% / yr ·{' '}
                  {isPledge
                    ? `Interest ≈ ${formatNtd(loan.monthlyPaymentNtd)} / mo`
                    : `${formatNtd(loan.monthlyPaymentNtd)} / mo · ${loan.paymentsApplied}/${loan.termMonths} payments made`}
                </div>
                {isPledge && (
                  <div className="loan-adjust">
                    <input
                      type="number"
                      className="form-control"
                      min="0"
                      step="1"
                      inputMode="numeric"
                      placeholder="Amount (NTD)"
                      value={amountRaw}
                      onChange={e => setLoanAdjustAmounts(prev => ({ ...prev, [loan.portfolioTicker]: e.target.value }))}
                    />
                    <div className="loan-adjust__buttons">
                      <button type="button" className="loan-adjust__btn loan-adjust__btn--borrow" disabled={!canAdjust} onClick={() => handleAdjustLoan(loan, 'borrow')}>+ Borrow</button>
                      <button type="button" className="loan-adjust__btn loan-adjust__btn--repay" disabled={!canAdjust} onClick={() => handleAdjustLoan(loan, 'repay')}>− Repay</button>
                      <button type="button" className="loan-adjust__btn" disabled={!canAdjust} onClick={() => handleAdjustLoan(loan, 'set')}>Set balance</button>
                    </div>
                    {busy && <div className="loan-row__meta">Saving…</div>}
                  </div>
                )}
              </div>
            );
          })}
          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={() => setIsLoansListOpen(false)}>Close</button>
            <button
              type="button"
              className="primary-btn"
              onClick={() => { setLoanError(''); setIsLoansListOpen(false); setIsLoanModalOpen(true); }}
            >
              + Add loan
            </button>
          </div>
        </div>
      </div>

      {/* ADD LOAN MODAL */}
      <div className={`modal-overlay ${isLoanModalOpen ? 'active' : ''}`} onClick={() => setIsLoanModalOpen(false)} role="presentation">
        <div className="modal-content" style={{ maxWidth: 480 }} onClick={e => e.stopPropagation()}>
          <h2 style={{ marginBottom: '1rem' }}>📉 Add Loan</h2>
          <form onSubmit={handleAddLoan}>
            <div className="form-group">
              <label>Loan type</label>
              <div className="currency-tabs loan-type-tabs" role="group" aria-label="Loan type">
                {[
                  { key: 'Installment', label: 'Installment 分期' },
                  { key: 'Pledge', label: 'Stock pledge 股票質押' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={`currency-tabs__btn${loanForm.loanType === opt.key ? ' currency-tabs__btn--active' : ''}`}
                    onClick={() => setLoanForm({ ...loanForm, loanType: opt.key })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: '0.35rem', marginBottom: 0 }}>
                {isPledgeForm
                  ? 'Balance changes whenever you borrow or repay. Adjust it any time from the Loans list.'
                  : 'Fixed monthly payments. The remaining balance is recalculated every month.'}
              </p>
            </div>
            <div className="form-group">
              <label>Name</label>
              <input
                className="form-control"
                placeholder={isPledgeForm ? 'e.g. 元大 質押' : 'e.g. NTD Student Loan'}
                value={loanForm.loanName}
                onChange={e => setLoanForm({ ...loanForm, loanName: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label>{isPledgeForm ? 'Amount borrowed now (NTD)' : 'Total amount (NTD)'}</label>
              <input
                type="number"
                className="form-control"
                min={isPledgeForm ? '0' : '1'}
                step="1"
                inputMode="numeric"
                value={loanForm.principalNtd}
                onChange={e => setLoanForm({ ...loanForm, principalNtd: e.target.value })}
                required
              />
            </div>
            <div className="form-group" style={{ display: 'flex', gap: '1rem' }}>
              <div style={{ flex: 1 }}>
                <label>Rate (% per year)</label>
                <input
                  type="number"
                  className="form-control"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  value={loanForm.annualRatePct}
                  onChange={e => setLoanForm({ ...loanForm, annualRatePct: e.target.value })}
                  required
                />
              </div>
              {!isPledgeForm && (
                <div style={{ flex: 1 }}>
                  <label>Period</label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                      type="number"
                      className="form-control"
                      min="1"
                      step="1"
                      inputMode="numeric"
                      value={loanForm.periodValue}
                      onChange={e => setLoanForm({ ...loanForm, periodValue: e.target.value })}
                      required
                    />
                    <select
                      className="form-control"
                      style={{ width: 'auto' }}
                      value={loanForm.periodUnit}
                      onChange={e => setLoanForm({ ...loanForm, periodUnit: e.target.value })}
                    >
                      <option value="years">years</option>
                      <option value="months">months</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
            {!isPledgeForm && (
              <div className="form-group">
                <label>First payment month</label>
                <input
                  type="date"
                  className="form-control"
                  value={loanForm.startDate}
                  onChange={e => setLoanForm({ ...loanForm, startDate: e.target.value })}
                  required
                />
              </div>
            )}
            {loanFormMonthlyEstimate > 0 && (
              <p className="loan-estimate">
                {isPledgeForm ? 'Monthly interest' : 'Estimated monthly payment'}: <strong>{formatNtd(loanFormMonthlyEstimate)}</strong>
              </p>
            )}
            {!isPledgeForm && (
              <div className="form-group">
                <label>Actual monthly payment (NTD, optional)</label>
                <input
                  type="number"
                  className="form-control"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  placeholder="Only if your bank's amount differs from the estimate"
                  value={loanForm.monthlyPaymentNtd}
                  onChange={e => setLoanForm({ ...loanForm, monthlyPaymentNtd: e.target.value })}
                />
              </div>
            )}
            <div className="form-group">
              <label>Notes (optional)</label>
              <input
                className="form-control"
                value={loanForm.notes}
                onChange={e => setLoanForm({ ...loanForm, notes: e.target.value })}
              />
            </div>
            {loanError && <p className="loan-error">{loanError}</p>}
            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={() => setIsLoanModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary-btn" disabled={isSaving}>
                {isSaving ? 'Saving...' : 'Save loan'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* EDIT CASH / ACCOUNTS MODAL */}
      <div className={`modal-overlay ${isCashModalOpen ? 'active' : ''}`} onClick={() => setIsCashModalOpen(false)} role="presentation">
        <div className="modal-content" onClick={e => e.stopPropagation()}>
          <h2 style={{ marginBottom: '1.25rem' }}>💰 Edit Cash & Account Balances</h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-tertiary)', marginBottom: '1rem' }}>
            Loan balances live on the <strong style={{ color: 'var(--accent-yellow)' }}>Loans</strong> sheet. Use 📉 Loans to add a loan or adjust a stock-pledge balance.
          </p>
          <form onSubmit={handleSaveAllCash}>
            <div style={{ maxHeight: '400px', overflowY: 'auto', paddingRight: '0.5rem' }}>
              {cashAccounts.map(acct => {
                const isNtd = acct.category.startsWith('NTD');
                const currentVal = isNtd ? (Number(acct.ntdValue) || 0) : (Number(acct.usdValue) || 0);
                const symbol = isNtd ? 'NT$' : '$';
                return (
                  <div key={acct.ticker} className="form-group" style={{ marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                      <label style={{ margin: 0, fontWeight: 600, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                        🏦 {acct.ticker}
                        <span style={{ color: 'var(--text-tertiary)', fontWeight: 400, marginLeft: '0.5rem', fontSize: '0.8rem' }}>({acct.category})</span>
                      </label>
                      <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-tertiary)' }}>
                        Current: {symbol}{Math.abs(currentVal).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                      </span>
                    </div>
                    <input
                      type="number"
                      className="form-control"
                      placeholder={`New balance in ${isNtd ? 'NTD' : 'USD'}`}
                      value={cashEdits[acct.ticker] ?? ''}
                      onChange={e => setCashEdits(prev => ({...prev, [acct.ticker]: e.target.value}))}
                    />
                  </div>
                );
              })}
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginTop: '0.75rem' }}>Leave blank to keep current value. Only changed fields will be updated.</p>
            <div className="modal-actions">
              <button type="button" className="btn-secondary" onClick={() => setIsCashModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary-btn" disabled={isSaving || Object.keys(cashEdits).filter(k => cashEdits[k] !== '').length === 0}>
                {isSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      </div>
      </main>

      <nav className="bottom-nav" aria-label={t.navigation}>
        {NAV_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`bottom-nav__btn${activeTab === tab.key ? ' bottom-nav__btn--active' : ''}`}
            aria-current={activeTab === tab.key ? 'page' : undefined}
            onClick={() => { setActiveTab(tab.key); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
          >
            <Icon name={tab.icon} size={20} />
            {t.tabs[tab.key]}
          </button>
        ))}
      </nav>
    </div>
    )}
    </>
  );
}
