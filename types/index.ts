/**
 * Shared types.
 *
 * `types/cmc.*` mirror the raw CoinMarketCap payloads we read.
 * `AssetSnapshot` is the normalized shape the rest of the app uses — nothing
 * downstream of `services/coinmarketcap.ts` should touch a raw CMC object.
 */

/* ------------------------------------------------------------------ *
 * CoinMarketCap raw payloads (only the fields we actually consume)
 * ------------------------------------------------------------------ */

export interface CmcStatus {
  timestamp: string;
  error_code: number;
  error_message: string | null;
  credit_count?: number;
}

export interface CmcQuote {
  price: number | null;
  volume_24h: number | null;
  volume_change_24h: number | null;
  percent_change_1h: number | null;
  percent_change_24h: number | null;
  percent_change_7d: number | null;
  percent_change_30d: number | null;
  market_cap: number | null;
  market_cap_dominance: number | null;
  fully_diluted_market_cap: number | null;
  last_updated: string | null;
}

export interface CmcPlatform {
  id?: number;
  name: string | null;
  symbol: string | null;
  slug?: string | null;
  token_address: string | null;
}

export interface CmcQuoteItem {
  id: number;
  name: string;
  symbol: string;
  slug: string;
  cmc_rank: number | null;
  num_market_pairs: number | null;
  circulating_supply: number | null;
  total_supply: number | null;
  max_supply: number | null;
  infinite_supply?: boolean;
  is_active?: number;
  platform: CmcPlatform | null;
  last_updated: string | null;
  quote: Record<string, CmcQuote>;
}

export interface CmcInfoItem {
  id: number;
  name: string;
  symbol: string;
  slug: string;
  category?: string;
  description?: string | null;
  logo?: string | null;
  platform: CmcPlatform | null;
  contract_address?: Array<{
    contract_address: string;
    platform?: { name?: string; coin?: { id?: string; name?: string; symbol?: string; slug?: string } };
  }>;
  urls?: Record<string, string[]>;
}

export interface CmcMapItem {
  id: number;
  name: string;
  symbol: string;
  slug: string;
  rank: number | null;
  is_active: number;
  platform: CmcPlatform | null;
}

/** Minimal shape of /v1/global-metrics/quotes/latest — only fields we use. */
export interface CmcGlobalMetrics {
  btc_dominance: number | null;
  eth_dominance: number | null;
  quote: {
    USD: {
      total_market_cap: number | null;
      total_volume_24h: number | null;
      total_market_cap_yesterday_percentage_change?: number | null;
      total_volume_24h_yesterday_percentage_change?: number | null;
    };
  };
}

/* ------------------------------------------------------------------ *
 * Normalized application shapes
 * ------------------------------------------------------------------ */

export interface ContractRef {
  address: string;
  platform: string | null;
  explorerUrl: string | null;
}

export interface AssetSnapshot {
  id: number;
  name: string;
  symbol: string;
  slug: string;
  rank: number | null;
  logoUrl: string | null;
  category: string | null;

  /** Chain the token lives on, when it is a token rather than a native coin. */
  chain: string | null;
  primaryContract: ContractRef | null;
  contracts: ContractRef[];
  websiteUrl: string | null;

  price: number | null;
  percentChange1h: number | null;
  percentChange24h: number | null;
  percentChange7d: number | null;
  percentChange30d: number | null;

  marketCap: number | null;
  fullyDilutedMarketCap: number | null;
  marketCapDominance: number | null;
  /** Derived, not reported by CMC. See normalize.ts. */
  marketCapChange24h: number | null;
  marketCapChangeIsDerived: boolean;

  volume24h: number | null;
  volumeChange24h: number | null;
  volumeToMarketCap: number | null;

  /**
   * CEX/DEX volume split. The CMC Basic-plan quotes endpoint this app uses
   * does not return these fields, so normalize.ts always sets them to null.
   * They exist on the type so the CEX_VS_DEX question can be wired up
   * end-to-end and will activate automatically if a future data source
   * populates them — never invented, never assumed present.
   */
  cexVolume24h: number | null;
  dexVolume24h: number | null;

  circulatingSupply: number | null;
  totalSupply: number | null;
  maxSupply: number | null;
  numMarketPairs: number | null;

  currency: string;
  lastUpdated: string | null;
  /** Provider used for the normalized snapshot. Optional for legacy fixtures. */
  dataSource?: 'CoinMarketCap' | 'DexScreener';
  /** Direct market/pair URL for transparency, when the provider exposes one. */
  dataSourceUrl?: string | null;
  /**
   * Pool-level detail, present only when the snapshot came from DexScreener.
   * Describes the single selected pool, never an aggregate across pools.
   * Display-only: the analysis engine does not score against it.
   */
  dex?: DexPoolDetail | null;
}

export interface DexWindowSet {
  m5: number | null;
  h1: number | null;
  h6: number | null;
  h24: number | null;
}

export interface DexTxnCount {
  buys: number;
  sells: number;
}

export interface DexPoolDetail {
  chainId: string;
  dexId: string | null;
  pairAddress: string | null;
  quoteSymbol: string | null;
  liquidityUsd: number | null;
  /** ISO timestamp of pool creation as reported by DexScreener. */
  pairCreatedAt: string | null;
  priceChange: DexWindowSet;
  volume: DexWindowSet;
  txns: { h1: DexTxnCount | null; h24: DexTxnCount | null };
}

/* ------------------------------------------------------------------ *
 * Price history (keyless, identity-verified providers)
 * ------------------------------------------------------------------ */

export type HistoryRange = '1D' | '7D' | '30D';

export type HistorySource =
  | { provider: 'coinbase'; product: string }
  | { provider: 'geckoterminal'; network: string; pool: string };

export interface Candle {
  /** Unix seconds, start of the interval. */
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  /** Interval volume in USD (approximate for Coinbase: base volume × close). */
  v: number | null;
}

export type HistoryStatus = 'verified' | 'mismatch' | 'stale' | 'unavailable';

export interface HistoryResponse {
  status: HistoryStatus;
  range: HistoryRange;
  /** Human label for the venue the candles describe. */
  venue: string;
  /** Candle width in seconds. */
  interval: number;
  candles: Candle[];
  /** Relative gap between the venue's last close and MOVING's quote, when checked. */
  priceGap: number | null;
  sourceUrl: string | null;
  fetchedAt: string;
}

/* ------------------------------------------------------------------ *
 * Search suggestions
 * ------------------------------------------------------------------ */

export interface AssetSuggestion {
  id: number;
  name: string;
  symbol: string;
  rank: number | null;
  /** Text to submit so the resolver lands on exactly this asset. */
  query: string;
  /** Why this matched: exact ticker, name prefix, etc. */
  match: 'symbol' | 'symbol-prefix' | 'slug' | 'name' | 'name-prefix' | 'name-contains';
}

/* ------------------------------------------------------------------ *
 * Discovery (computed from the shared top-100 pool)
 * ------------------------------------------------------------------ */

export interface FieldPoint {
  id: number;
  symbol: string;
  name: string;
  rank: number | null;
  price: number | null;
  priceChange24h: number;
  volumeChange24h: number;
  turnover: number | null;
  marketCap: number | null;
}

export interface BoardEntry {
  id: number;
  symbol: string;
  name: string;
  rank: number | null;
  priceChange24h: number | null;
  /** Plain-language, number-backed reason this asset is on the board. */
  reason: string;
}

export interface DiscoveryBoard {
  key: 'biggest-moves' | 'volume-surge' | 'unconfirmed-moves' | 'heavy-turnover';
  title: string;
  /** The exact screening rule, shown to the user. */
  criterion: string;
  entries: BoardEntry[];
}

/** Normalized global market snapshot, used only by CONTEXT questions. */
export interface GlobalSnapshot {
  totalMarketCap: number | null;
  totalVolume24h: number | null;
  btcDominance: number | null;
  marketCapChange24h: number | null;
}

/**
 * Everything the question engine can draw on beyond the primary asset.
 * Each field is independently optional — a failure fetching one must never
 * block the others or the core analysis.
 */
export interface MarketContext {
  btc: AssetSnapshot | null;
  global: GlobalSnapshot | null;
  movers: AssetSnapshot[] | null;
}

/* ------------------------------------------------------------------ *
 * Analysis
 * ------------------------------------------------------------------ */

export type Direction = 'up' | 'down' | 'flat';
export type MoveSize = 'quiet' | 'modest' | 'strong' | 'extreme';
export type VolumeTrend = 'contracting' | 'flat' | 'expanding' | 'surging' | 'unknown';
export type TurnoverLevel = 'dormant' | 'normal' | 'elevated' | 'extreme' | 'unknown';
export type Confidence = 'limited' | 'moderate' | 'high';
export type DriverTone = 'positive' | 'caution' | 'negative' | 'neutral';

export interface Signals {
  direction: Direction;
  moveSize: MoveSize;
  /** 0–1. How big the 24h move is relative to a reference move. */
  momentumStrength: number;
  volumeTrend: VolumeTrend;
  /** 0–1. How strongly volume growth backs the price move. Null when unknown. */
  volumeConfirmation: number | null;
  /** volume_24h / market_cap. */
  turnover: number | null;
  turnoverLevel: TurnoverLevel;
  /** |volumeChange| / |priceChange|. How much louder volume is than price. */
  amplification: number | null;
  /** -1..1. Agreement between 1h, 24h and 7d direction. */
  trendAlignment: number;
  /** True when the last hour points against the 24h move. */
  shortTermReversal: boolean;
  liquidityBreadth: 'thin' | 'moderate' | 'deep' | 'unknown';
  missing: string[];
}

export interface Driver {
  key: string;
  /** Drivers in the same group never fill both primary and secondary. */
  group: string;
  title: string;
  explanation: string;
  tone: DriverTone;
  score: number;
}

export interface MarketStructure {
  title: string;
  explanation: string;
  tone: DriverTone;
}

export interface DataPoint {
  label: string;
  value: string;
  note?: string;
}

export interface Analysis {
  primary: Driver;
  secondary: Driver | null;
  structure: MarketStructure;
  verdict: string;
  confidence: Confidence;
  dataUsed: DataPoint[];
  missing: string[];
  signals: Signals;
}

export interface AnalyzeResponse {
  asset: AssetSnapshot;
  analysis: Analysis;
  /** ISO timestamp of when this payload was assembled. */
  generatedAt: string;
  /** Where verified price history can be requested, if anywhere. Additive. */
  history?: HistorySource | null;
}

/* ------------------------------------------------------------------ *
 * Evidence ledger (presentation of existing analysis — no new scoring)
 * ------------------------------------------------------------------ */

export interface EvidenceFact {
  label: string;
  value: string;
  tone: DriverTone;
}

export interface EvidenceReport {
  observed: EvidenceFact[];
  supporting: string[];
  opposing: string[];
  /** Observations that would weaken the current reading. */
  invalidation: string;
  watchNext: string[];
  outsideData: string[];
}

export type ApiErrorCode =
  | 'NOT_FOUND'
  | 'INVALID_INPUT'
  | 'INVALID_CONTRACT'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR'
  | 'MISSING_DATA'
  | 'CONFIG_ERROR';

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    hint?: string;
  };
}

/* ------------------------------------------------------------------ *
 * Question engine (V1 investigation loop)
 * ------------------------------------------------------------------ */

export type QuestionCategory = 'WHY' | 'STRENGTH' | 'CHANGE' | 'CONTEXT' | 'DISCOVERY';

/** What a question needs before it can even be considered. */
export type QuestionRequirement = 'base' | 'btc' | 'global' | 'movers' | 'cexdex';

export interface QuestionAnswer {
  id: string;
  title: string;
  summary: string;
  /** label/value pairs — the numbers behind the answer, shown expandable. */
  dataUsed: DataPoint[];
  tone: DriverTone;
}

export interface QuestionDefinition {
  id: string;
  category: QuestionCategory;
  label: string;
  requires: QuestionRequirement[];
  /** Returns true if this question is eligible to be offered right now. */
  isEligible: (ctx: QuestionEngineContext) => boolean;
  /** Higher scores are preferred by the selector. */
  priority: (ctx: QuestionEngineContext) => number;
  /** Produces the deterministic answer. Only called when eligible. */
  answer: (ctx: QuestionEngineContext) => QuestionAnswer;
}

/** Everything a question's trigger/priority/handler can read. */
export interface QuestionEngineContext {
  asset: AssetSnapshot;
  analysis: Analysis;
  /** What moved it, once the five-minute record has been read. */
  why?: WhyReport | null;
  context: MarketContext;
  answeredIds: string[];
}

/* ------------------------------------------------------------------ *
 * Watchlist (additive; stored only in the reader's browser)
 * ------------------------------------------------------------------ */

/** "cmc:<id>" or "dex:<chainId>:<pairAddress>". */
export type WatchKey = string;

export interface WatchEntry {
  key: WatchKey;
  symbol: string;
  name: string;
  /** Resolver-safe query that reopens the same asset's dossier. */
  query: string;
  addedAt: string;
}

/** What the reader last marked as seen, per asset. Provider figures only. */
export interface WatchBaseline {
  price: number | null;
  readingKey: string | null;
  readingTitle: string | null;
  /** Provider quote time of the baseline figure when known, else when it was stored. */
  at: string;
}

export interface WatchReading {
  key: WatchKey;
  symbol: string;
  name: string;
  source: 'CoinMarketCap' | 'DexScreener';
  price: number | null;
  change1h: number | null;
  change24h: number | null;
  change7d: number | null;
  volume24h: number | null;
  /** Provider quote time; null when the provider does not report one. */
  lastUpdated: string | null;
  reading: { key: string; title: string; tone: DriverTone };
  confidence: Confidence;
}

export interface WatchResponse {
  readings: WatchReading[];
  /** Keys that were requested but could not be refreshed. */
  unavailable: WatchKey[];
  generatedAt: string;
}

/* ------------------------------------------------------------------ *
 * Bias signal (lib/signal.ts) and its walk-forward backtest
 * ------------------------------------------------------------------ */

export type Bias = 'bullish' | 'lean-bullish' | 'neutral' | 'lean-bearish' | 'bearish';

export interface SignalComponent {
  key: 'trend' | 'momentum' | 'strength' | 'volume';
  label: string;
  /** -1 (bearish) … +1 (bullish). */
  value: number;
  /** Relative weight before renormalisation. */
  weight: number;
  detail: string;
}

export interface SignalLevels {
  price: number;
  /** Lowest low of the last `windowDays` daily candles. */
  support: number;
  /** Highest high of the last `windowDays` daily candles. */
  resistance: number;
  /** Price ± 2 × ATR(14) on the side that would contradict the bias; null when neutral. */
  invalidation: number | null;
  atr: number;
  atrPct: number;
  windowDays: number;
}

export interface SignalReading {
  /** -100 … +100. */
  score: number;
  bias: Bias;
  label: string;
  components: SignalComponent[];
  agreement: { agreeing: number; total: number };
  stretched: 'overbought' | 'oversold' | null;
  levels: SignalLevels;
  /** Unix seconds of the newest daily candle used. */
  asOf: number;
}

export interface BacktestBucket {
  /** Days the rule read this side. */
  n: number;
  /** n divided by the horizon: how many non-overlapping windows that is. */
  effective: number;
  hitRate: number | null;
  /** Mean forward return in percent. */
  avgReturn: number | null;
}

export interface Backtest {
  horizonDays: number;
  days: number;
  bullish: BacktestBucket;
  bearish: BacktestBucket;
  neutral: BacktestBucket;
  baseline: { upShare: number; avgReturn: number };
  currentSide: 'bullish' | 'bearish' | 'neutral';
  /** True when the current side has enough independent windows to mean something. */
  reliable: boolean;
}

export type BiasSide = 'bullish' | 'bearish' | 'neutral';

/** One day of the bias history. */
export interface TimelinePoint {
  t: number;
  score: number;
  side: BiasSide;
  close: number;
}

/** A day on which the side of the bias changed. */
export interface BiasChange {
  t: number;
  from: BiasSide;
  to: BiasSide;
  close: number;
  /** Price change over the following 7 days, or null while they have not passed. */
  after: number | null;
}

export interface BiasTimeline {
  points: TimelinePoint[];
  /** Newest first. */
  changes: BiasChange[];
}

export type SignalStatus = 'ok' | 'insufficient' | 'mismatch' | 'stale' | 'unavailable';

export interface SignalResponse {
  status: SignalStatus;
  venue: string;
  sourceUrl: string | null;
  candles: number;
  reading: SignalReading | null;
  backtest: Backtest | null;
  timeline: BiasTimeline | null;
  /** Standard deviation of the last 30 closed daily returns (0.03 = 3%). */
  volatility: number | null;
  /** [day start, log return] for the last 90 closed days. */
  returns: Array<[number, number]>;
  /** Null for DEX pools, thin pairs and anything without a full month. */
  odds: OddsReading | null;
  fetchedAt: string;
}

/* ------------------------------------------------------------------ *
 * Resilience (lib/resilience.ts): calmness against the most traded coins
 * ------------------------------------------------------------------ */

export type ResilienceBand = 'calm' | 'middle' | 'wild';

export interface GroupCoin {
  symbol: string;
  volatility: number;
  /** Rolling 24h change in percent, refreshed every couple of minutes. */
  change24h: number | null;
  returns: Array<[number, number]>;
}

export interface MarketLink {
  beta: number;
  /** Share of the coin's daily swings that move with the market, 0 to 1. */
  r2: number;
  days: number;
}

export interface ResilienceBoard {
  /** The reference group, calmest first. */
  coins: GroupCoin[];
  fetchedAt: string;
}

export interface ResiliencePlace {
  /** 1 = calmest. */
  rank: number;
  total: number;
  /** Coins in the group that swing more than this one. */
  wilder: number;
  /** Coins it was compared with. */
  others: number;
  band: ResilienceBand;
  /** False when the coin is not one of the most traded, which the record covers. */
  inGroup: boolean;
}

/* ------------------------------------------------------------------ *
 * Price-level alerts (browser only)
 * ------------------------------------------------------------------ */

export interface PriceAlert {
  id: string;
  /** Same key space as the watchlist, so /api/watch can price it. */
  key: WatchKey;
  symbol: string;
  name: string;
  level: number;
  direction: 'above' | 'below';
  /** What the level is: "Resistance", "Support", "Invalidation", or "Custom". */
  label: string;
  createdAt: string;
  triggeredAt: string | null;
  triggeredPrice: number | null;
}

/* ------------------------------------------------------------------ *
 * Why it moved
 * ------------------------------------------------------------------ */

export type WhyCause = 'quiet' | 'release' | 'market' | 'sector' | 'wallet' | 'leverage' | 'both' | 'own';

export interface WhyFinding {
  id: string;
  /** Measured in market data, or only a match in time. */
  grade: 'measured' | 'timing';
  title: string;
  detail: string;
  source?: { label: string; url: string };
}

export interface WhyMove {
  /** Unix seconds. */
  start: number;
  end: number;
  pct: number;
  /** The typical large coin over the same minutes. */
  marketPct: number | null;
  /** Volume per bar inside the move against the rest of the day. */
  volume: number | null;
  /** Share of the move still in place; negative when it was more than undone. */
  kept: number;
  isRunning: boolean;
  /** It stands out from the day's noise, so its start time means something. */
  isDistinct: boolean;
}

export interface WhyReport {
  status: 'ok';
  symbol: string;
  venue: string;
  venueUrl: string;
  /** End of the newest bar, unix seconds. */
  asOf: number;
  lastPrice: number;
  t0: number;
  step: number;
  dayPct: number;
  /** Percent from the start of the 24 hours, one value per bar. */
  line: number[];
  marketLine: number[] | null;
  cause: WhyCause;
  /** A few words, for tight places. */
  short: string;
  headline: string;
  summary: string;
  move: WhyMove | null;
  findings: WhyFinding[];
  /** What was looked for and not found. */
  checked: string[];
}

export type WhyResponse = WhyReport | { status: 'unavailable' };

/** One coin's move on the front page, cut down from its full report. */
export interface Story {
  symbol: string;
  name: string;
  /** CoinMarketCap id, for the logo. Null when the coin list was unavailable. */
  id: number | null;
  price: number;
  dayPct: number;
  headline: string;
  /** Percent from the start of the 24 hours, thinned for a small chart. */
  line: number[];
  /** The one stretch that stands out, when there is one. */
  move: { start: number; end: number; pct: number; marketPct: number | null } | null;
}

export interface StoriesResponse {
  stories: Story[];
  /** Coins the leaders were chosen from. */
  from: number;
  asOf: number;
}

/* ------------------------------------------------------------------ *
 * Odds (lib/odds.ts): how often coins like this one moved 10% in a week
 * ------------------------------------------------------------------ */

/** What the last seven closed days did. */
export type OddsWeek = 'surge' | 'slide' | 'usual';

export interface OddsReading {
  week: OddsWeek;
  /** Change over the last seven closed days, percent. */
  weekPct: number;
  /** Share of past cases, percent, that traded 10% lower at some point in the next seven days. */
  drop: number;
  /** The same for 10% higher. */
  rise: number;
  /** Past weeks behind the two figures. */
  cases: number;
  /** The same coins after an ordinary week, when this one was not. */
  usual: { drop: number; rise: number } | null;
}

/* ------------------------------------------------------------------ *
 * Market mood (services/mood-report.ts)
 * ------------------------------------------------------------------ */

export interface FearGreed {
  /** 0 is extreme fear, 100 extreme greed. */
  value: number;
  label: string;
  weekAgo: number | null;
  /** Up to 30 daily readings, oldest first. */
  line: number[];
  updatedAt: string;
}

export interface FundingRate {
  symbol: string;
  /** What long positions pay over a year at the current rate, percent. Negative: shorts pay. */
  yearly: number;
}

export interface Funding {
  /** Weighted by open positions. */
  yearly: number;
  /** Open positions covered, dollars. */
  open: number;
  /** Furthest from the resting rate, largest gap first. */
  extremes: FundingRate[];
  markets: number;
}

export interface AltSeason {
  /** Coins ahead of Bitcoin over the window. */
  ahead: number;
  of: number;
  days: number;
  best: { symbol: string; pct: number } | null;
}

export interface MoodResponse {
  fearGreed: FearGreed | null;
  funding: Funding | null;
  altSeason: AltSeason | null;
}
