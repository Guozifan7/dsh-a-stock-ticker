/**
 * Self-contained test suite for the A-share ticker bundle.
 *
 * It loads the shipped `client.js` with an injected module table (a tiny React
 * runtime, a fake DOM and a fake `fetch`), exposes the module internals through
 * a temporary `__test` hook, and drives the real components end to end.
 *
 * Run from the package root:
 *
 *   node test/harness.mjs
 *
 * Exit code 0 means every assertion passed.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const PACKAGE_DIR = fileURLToPath(new URL('..', import.meta.url));
const SOURCE = fs.readFileSync(PACKAGE_DIR + 'client.js', 'utf8');

const EXPOSE = 'return {\n      __test: {\n'
  + '        parseTarget, parseMany, normalizeSettings, readQuotes, toQuote, missingQuote,\n'
  + '        marketPhase, fmtPrice, fmtChange, fmtPercent, fmtMagnitude, fmtFlow, fmtVolume, flowTone, directionOf,\n'
  + '        shownPrice, digitsOf, targetsOf, createSettingsStore, createQuoteFeed,\n'
  + '        Ticker, SettingsSection, readSettings, STORAGE_KEY, DICT_ZH, DICT_EN,\n'
  + '        readSectors, requestSectors, sectorUrl, SectorColumn, sectorRow, OverseasColumn, overseasRow, useOverseasBoard,\n'
  + '        MarketOverview, useMarketOverview, readMarketFlow, marketFlowUrl, requestMarketFlow,\n'
  + '        searchSymbols, symbolTableOf, createPreviewStore, suggestionRow, venueLabel, useSymbolSearch,\n'
  + '        readIntraday, bucketBars, klineUrl, candleSvg, IntradayChart, panelRow, sessionSlot, timeShareSeries,\n'
  + '        intradayViewFor, timeShareSvg,\n'
  + '        historyUrl, requestHistory, readHistory, movingAverage, niceStep, historySvg,\n'
  + '        overseasMarketOpen, anyMarketOpen, OVERSEAS_INDICES, OVERSEAS_GROUPS, OVERSEAS_SESSIONS, DEFAULT_OVERSEAS\n'
  + '      },\n      inject: [\'slots\', \'locale\'],\n      apply: apply\n    };';

if (!SOURCE.includes("return {\n      inject: ['slots', 'locale'],")) {
  throw new Error('could not find the plugin return statement to instrument');
}
const instrumented = SOURCE.replace("return {\n      inject: ['slots', 'locale'],\n      apply: apply\n    };", EXPOSE);

//#region fake React
/** Minimal React replacement: hooks state + one-pass render with effect flushing. */
function createFakeReact() {
  let stack = { hooks: [], index: 0, effects: [] };

  function createElement(type, props, ...children) {
    const flat = [];
    const push = (value) => {
      if (Array.isArray(value)) {
        for (const entry of value) push(entry);
        return;
      }
      flat.push(value);
    };
    for (const child of children) push(child);
    return { type, props: props === null || props === undefined ? {} : props, children: flat };
  }

  function slot() {
    const index = stack.index++;
    if (stack.hooks[index] === undefined) stack.hooks[index] = {};
    return { index, cell: stack.hooks[index] };
  }

  function useState(initial) {
    const { cell } = slot();
    if (!('value' in cell)) cell.value = typeof initial === 'function' ? initial() : initial;
    return [cell.value, (next) => {
      cell.value = typeof next === 'function' ? next(cell.value) : next;
      cell.dirty = true;
    }];
  }

  function useEffect(effect, deps) {
    const { cell } = slot();
    const changed = !('deps' in cell) || !sameDeps(cell.deps, deps);
    if (!changed) return;
    cell.deps = deps;
    stack.effects.push(effect);
  }

  function useRef(initial) {
    const { cell } = slot();
    if (!('current' in cell)) cell.current = initial;
    return cell;
  }

  function useMemo(factory, deps) {
    const { cell } = slot();
    if (!('deps' in cell) || !sameDeps(cell.deps, deps)) {
      cell.value = factory();
      cell.deps = deps;
    }
    return cell.value;
  }

  function useCallback(callback, deps) {
    return useMemo(() => callback, deps);
  }

  function sameDeps(previous, next) {
    if (!Array.isArray(previous) || !Array.isArray(next) || previous.length !== next.length) return false;
    return previous.every((value, index) => Object.is(value, next[index]));
  }

  /** Run one component, returning the host tree and the pending effects. */
  function render(component, props) {
    stack = { hooks: [], index: 0, effects: [] };
    const tree = walk(createElement(component, props), undefined);
    return { tree, effects: stack.effects };
  }

  function walk(node, props) {
    if (node === null || node === undefined || node === false || node === true) return null;
    if (typeof node === 'string' || typeof node === 'number') return { text: String(node) };
    if (Array.isArray(node)) return { children: node.map((entry) => walk(entry)) };
    if (typeof node.type === 'function') return walk(node.type(node.props), undefined);
    return {
      tag: node.type,
      props: node.props,
      children: node.children.map((child) => walk(child)).filter((child) => child !== null)
    };
  }

  function collectText(tree) {
    const out = [];
    const visit = (node) => {
      if (node === null || node === undefined) return;
      if (node.text !== undefined) {
        out.push(node.text);
        return;
      }
      if (node.children !== undefined) {
        for (const child of node.children) visit(child);
        return;
      }
      if (node.tag !== undefined) {
        for (const child of node.children) visit(child);
      }
    };
    visit(tree);
    return out.join('');
  }

  /** Find the first host node whose className contains `needle`. */
  function findClass(tree, needle) {
    let found = null;
    const visit = (node) => {
      if (found !== null || node === null || node === undefined) return;
      if (node.tag !== undefined) {
        const className = typeof node.props.className === 'string' ? node.props.className : '';
        if (className.split(/\s+/).includes(needle)) {
          found = node;
          return;
        }
        for (const child of node.children) visit(child);
        return;
      }
      if (node.children !== undefined) for (const child of node.children) visit(child);
    };
    visit(tree);
    return found;
  }

  /** Count host nodes whose className contains `needle`. */
  function countClass(tree, needle) {
    let count = 0;
    const visit = (node) => {
      if (node === null || node === undefined) return;
      if (node.tag !== undefined) {
        const className = typeof node.props.className === 'string' ? node.props.className : '';
        if (className.split(/\s+/).includes(needle)) count += 1;
        for (const child of node.children) visit(child);
        return;
      }
      if (node.children !== undefined) for (const child of node.children) visit(child);
    };
    visit(tree);
    return count;
  }

  return {
    React: {
      createElement,
      useState,
      useEffect,
      useRef,
      useMemo,
      useCallback
    },
    render,
    collectText,
    findClass,
    countClass,
    resetStack() {
      stack = { hooks: [], index: 0, effects: [] };
    }
  };
}
//#endregion

//#region fake DOM and network
const styleElements = [];
const documentStub = {
  hidden: false,
  head: {
    appendChild(element) {
      styleElements.push(element);
      return element;
    },
    removeChild(element) {
      const index = styleElements.indexOf(element);
      if (index >= 0) styleElements.splice(index, 1);
    }
  },
  createElement(tag) {
    return {
      tag,
      attributes: {},
      textContent: '',
      setAttribute(name, value) {
        this.attributes[name] = value;
      },
      remove() {
        const index = styleElements.indexOf(this);
        if (index >= 0) styleElements.splice(index, 1);
      }
    };
  },
  addEventListener() {},
  removeEventListener() {}
};

const storage = new Map();
const localStorageStub = {
  getItem(key) {
    return storage.has(key) ? storage.get(key) : null;
  },
  setItem(key, value) {
    storage.set(key, String(value));
  }
};

const PAYLOAD = {
  rc: 0,
  data: {
    total: 4,
    diff: [
      { f1: 2, f2: '-', f3: '-', f4: '-', f5: '-', f6: '-', f7: '-', f8: 0.0, f9: 21.12, f12: '600519', f13: 1, f14: '\u8d35\u5dde\u8305\u53f0', f15: '-', f16: '-', f17: '-', f18: 1452.0, f20: 1815118484652, f21: 1815118484652, f23: 6.69, f62: -25465536, f184: -1.99, f66: 26926208, f69: 2.1, f72: -52391744, f75: -4.09, f78: 25465536, f81: 1.99, f84: 0, f87: 0 },
      { f1: 2, f2: 11.98, f3: 2.92, f4: 0.34, f5: 1234567, f6: 1478000000, f7: 3.11, f8: 1.24, f9: 4.32, f12: '000001', f13: 0, f14: '\u5e73\u5b89\u94f6\u884c', f15: 12.1, f16: 11.6, f17: 11.7, f18: 11.64, f20: 225884887825, f21: 225882173295, f62: -5432679, f184: -1.76, f66: -12732474, f69: -4.13, f72: 7299795, f75: 2.37, f78: 1969869, f81: 0.64, f84: 3462812, f87: 1.12 },
      { f1: 2, f2: 264.06, f3: -1.24, f4: -3.31, f5: 98765, f6: 2610000000, f7: 2.5, f8: 0.68, f9: 14.2, f12: '300750', f13: 0, f14: '\u5b81\u5fb7\u65f6\u4ee3', f15: 268.2, f16: 262.0, f17: 266.0, f18: 267.37, f62: 123456789, f184: 2.5, f66: 80000000, f69: 1.6, f72: 43456789, f75: 0.9, f78: -50000000, f81: -1, f84: -73456789, f87: -1.5 },
      { f1: 2, f2: 6.1, f3: 0.0, f4: 0.0, f5: 100, f6: 610000, f7: 0.0, f8: 0.0, f9: '-', f12: '601398', f13: 1, f14: '\u5de5\u5546\u94f6\u884c', f15: 6.1, f16: 6.1, f17: 6.1, f18: 6.1 }
    ]
  }
};

/** Overseas-index quote rows, in the same `market 100` shape the upstream returns. */
const OVERSEAS_PAYLOAD = {
  rc: 0,
  data: {
    total: 3,
    diff: [
      { f1: 2, f2: 47916.42, f3: 0.43, f4: 202.91, f5: 735075536, f6: '-', f7: 1.22, f8: '-', f9: '-', f12: 'DJIA', f13: 100, f14: '\u9053\u743c\u65af', f15: 48094.78, f16: 47513.97, f17: 47767.64, f18: 47713.51, f20: '-', f21: '-' },
      { f1: 2, f2: 59003.26, f3: 1.67, f4: 970.15, f5: 0, f6: '-', f7: 0.95, f8: '-', f9: '-', f12: 'N225', f13: 100, f14: '\u65e5\u7ecf225', f15: 59038.39, f16: 58485.15, f17: 58525.82, f18: 58033.11, f20: '-', f21: '-' },
      { f1: 2, f2: 5145.61, f3: 2.1, f4: 105.92, f5: 60550, f6: '-', f7: 1.54, f8: '-', f9: '-', f12: 'KS11', f13: 100, f14: '\u97e9\u56fdKOSPI', f15: 5192.3, f16: 5114.63, f17: 5192.3, f18: 5039.69, f20: '-', f21: '-' }
    ]
  }
};

/** E-mini Nasdaq-100 current-month continuous futures quote (market 103). */
const FUTURES_PAYLOAD = {
  rc: 0,
  data: {
    total: 1,
    diff: [
      { f1: 2, f2: 27380.0, f3: -1.04, f4: -288.0, f5: 0, f6: '-', f7: 0.64, f8: '-', f9: '-', f12: 'NQ00Y', f13: 103, f14: '\u5c0f\u578b\u7eb3\u6307\u5f53\u6708\u8fde\u7eed', f15: 27547.0, f16: 27371.0, f17: 27531.11, f18: 27668.0, f20: '-', f21: '-' }
    ]
  }
};

/** Whole-market (Shanghai + Shenzhen) minute fund-flow series, last row is 10:20. */
const MARKET_FLOW_PAYLOAD = {
  rc: 0,
  data: {
    code: '000001',
    market: 1,
    name: '上证指数',
    klines: [
      '2026-12-18 09:31,885016064.0,-633622016.0,-256691712.0,317715456.0,567300608.0',
      '2026-12-18 10:20,2138972672.0,-1383750912.0,-760519680.0,545433600.0,1593539072.0'
    ]
  }
};

/** The two benchmark indices whose volume / amount make up the whole-market turnover. */
const MARKET_QUOTES_PAYLOAD = {
  rc: 0,
  data: {
    total: 2,
    diff: [
      { f1: 2, f2: 3631.54, f3: 0.43, f4: 15.5, f5: 168361201, f6: 256714610721.0, f12: '000001', f13: 1, f14: '上证指数', f18: 3616.04 },
      { f1: 2, f2: 10838.82, f3: 0.24, f4: 26.1, f5: 232005348, f6: 325046345136.7184, f12: '399001', f13: 0, f14: '深证成指', f18: 10813.23 }
    ]
  }
};

const requests = [];
let fetchImpl = async (url) => {
  requests.push(url);
  if (String(url).includes('stockTicker')) {
    return { ok: true, status: 200, json: async () => ({ ok: true, payload: PAYLOAD }) };
  }
  return { ok: true, status: 200, json: async () => PAYLOAD };
};

const windowStub = { __ModuleLoader__: { load(spec) { windowStub.spec = spec; } } };
//#endregion

//#region load the module
const fake = createFakeReact();
const requireStub = (name) => {
  if (name === 'react') return fake.React;
  throw new Error('unexpected require: ' + name);
};

const run = new Function(
  'window', 'document', 'localStorage', 'fetch', 'ResizeObserver', 'AbortController', 'console',
  instrumented
);
run(windowStub, documentStub, localStorageStub, (url, options) => fetchImpl(url, options), undefined, AbortController, console);
const plugin = windowStub.spec.factory(requireStub);
const internals = plugin.__test;

let failures = 0;
function check(name, condition, detail) {
  if (condition) {
    console.log('  ok   ' + name);
    return;
  }
  failures += 1;
  console.log('  FAIL ' + name + (detail === undefined ? '' : ' -> ' + JSON.stringify(detail)));
}
function equal(name, actual, expected) {
  check(name, JSON.stringify(actual) === JSON.stringify(expected), { actual, expected });
}
//#endregion

//#region pure logic
console.log('\n[code parsing]');
equal('600519 -> sh', internals.parseTarget('600519').key, 'sh600519');
equal('000001 -> sz', internals.parseTarget('000001').key, 'sz000001');
equal('300750 -> sz', internals.parseTarget('300750').key, 'sz300750');
equal('430047 -> bj', internals.parseTarget('430047').key, 'bj430047');
equal('920002 -> bj', internals.parseTarget('920002').key, 'bj920002');
equal('900901 -> sh', internals.parseTarget('900901').key, 'sh900901');
equal('688981 -> sh', internals.parseTarget('688981').key, 'sh688981');
equal('sh000001 index -> sh', internals.parseTarget('sh000001').key, 'sh000001');
equal('600519.SH -> sh', internals.parseTarget('600519.SH').key, 'sh600519');
equal('bj prefix', internals.parseTarget('bj430047').secid, '0.430047');
equal('sh secid', internals.parseTarget('sh600519').secid, '1.600519');
check('garbage rejected', internals.parseTarget('hello') === null);
check('short code rejected', internals.parseTarget('60051') === null);
check('empty rejected', internals.parseTarget('  ') === null);
equal('bulk split', internals.parseMany('600519, 000001\uff1b300750\n430047 bad').targets.map((t) => t.key),
  ['sh600519', 'sz000001', 'sz300750', 'bj430047']);
equal('bulk invalid', internals.parseMany('600519 bad 1234567').invalid, ['bad', '1234567']);

console.log('\n[overseas indices]');
const osDow = internals.parseTarget('usDJIA');
equal('overseas key', osDow.key, 'usDJIA');
equal('overseas secid uses market 100', osDow.secid, '100.DJIA');
equal('overseas market', osDow.market, 100);
equal('overseas venue prefix', osDow.prefix, 'us');
check('overseas target flagged', osDow.overseas === true);
equal('raw Eastmoney secid accepted', internals.parseTarget('100.DJIA').key, 'usDJIA');
equal('bare overseas ticker accepted', internals.parseTarget('DJIA').key, 'usDJIA');
equal('separated lowercase key accepted', internals.parseTarget('jp.n225').key, 'jpN225');
equal('mixed-case ticker normalised', internals.parseTarget('KrKs11').secid, '100.KS11');
const osNq = internals.parseTarget('usNQ00Y');
equal('Nasdaq futures key', osNq.key, 'usNQ00Y');
equal('Nasdaq futures secid uses market 103', osNq.secid, '103.NQ00Y');
equal('Nasdaq futures market', osNq.market, 103);
equal('Nasdaq futures uses the futures session', osNq.session, 'us_futures');
equal('raw futures secid accepted', internals.parseTarget('103.NQ00Y').key, 'usNQ00Y');
equal('bare futures ticker accepted', internals.parseTarget('NQ00Y').key, 'usNQ00Y');
check('unknown overseas ticker rejected', internals.parseTarget('usFOO') === null);
equal('bulk parsing mixes A-shares and overseas',
  internals.parseMany('600519 usDJIA\uff0c\u65e5\u7ecf225 N225 100.KS11 bad').targets.map((t) => t.key),
  ['sh600519', 'usDJIA', 'jpN225', 'krKS11']);
equal('bulk parsing keeps the invalid list',
  internals.parseMany('600519 usDJIA\uff0c\u65e5\u7ecf225 N225 100.KS11 bad').invalid, ['\u65e5\u7ecf225', 'bad']);
const migratedOverseas = internals.normalizeSettings({ codes: ['usDJIA', '100.djia', 'jpN225', 'bad'] });
equal('overseas codes are removed from the watch list', migratedOverseas.codes, []);
equal('1.2.0 overseas watch-list picks move to the right-hand panel',
  migratedOverseas.overseas, ['usDJIA', 'usNQ00Y', 'jpN225']);
equal('overseas catalogue size', internals.OVERSEAS_INDICES.length, 19);
equal('all curated indices have a settings group',
  internals.OVERSEAS_GROUPS.reduce((sum, group) => sum + group.keys.length, 0), 19);
check('settings groups cover every curated index',
  internals.OVERSEAS_GROUPS.every((group) => group.keys.every((key) => internals.OVERSEAS_INDICES.some((item) => item.key === key))));

console.log('\n[settings]');
const defaults = internals.normalizeSettings(null);
equal('default codes', defaults.codes, ['sh600519', 'sz000001', 'sz300750', 'sh601398']);
equal('default overseas selection', defaults.overseas, ['usDJIA', 'usNDX', 'usSPX', 'usNQ00Y', 'jpN225', 'krKS11', 'hkHSI']);
equal('explicit empty overseas selection kept', internals.normalizeSettings({ overseas: [] }).overseas, []);
equal('overseas selection follows registry order',
  internals.normalizeSettings({ overseas: ['hkHSI', 'usDJIA', 'jpN225'] }).overseas, ['usDJIA', 'usNQ00Y', 'jpN225', 'hkHSI']);
equal('revision 1 non-empty selection gains Nasdaq futures once',
  internals.normalizeSettings({ overseas: ['usDJIA', 'jpN225'] }).overseas, ['usDJIA', 'usNQ00Y', 'jpN225']);
equal('removing Nasdaq futures after revision 2 is remembered',
  internals.normalizeSettings({ overseas: ['usDJIA', 'jpN225'], overseasRevision: 2 }).overseas, ['usDJIA', 'jpN225']);
equal('explicit empty selection stays empty across the revision bump',
  internals.normalizeSettings({ overseas: [], overseasRevision: 1 }).overseas, []);
check('normalisation stamps the current overseas revision', defaults.overseasRevision === 2, defaults.overseasRevision);
equal('overseas field rejects A-share codes',
  internals.normalizeSettings({ overseas: ['sh600519', 'bad', 'jpN225'], overseasRevision: 2 }).overseas, ['jpN225']);
equal('default interval', defaults.intervalSec, 5);
equal('default corner', defaults.corner, 'top-left');
equal('interval clamped high', internals.normalizeSettings({ intervalSec: 999 }).intervalSec, 60);
equal('interval clamped low', internals.normalizeSettings({ intervalSec: 0 }).intervalSec, 2);
equal('rotate default', internals.normalizeSettings(null).rotateSec, 3);
equal('rotate clamped high', internals.normalizeSettings({ rotateSec: 99 }).rotateSec, 15);
equal('rotate clamped low', internals.normalizeSettings({ rotateSec: 0 }).rotateSec, 1);
equal('legacy scrollSec ignored', internals.normalizeSettings({ scrollSec: 12 }).rotateSec, 3);
equal('bad corner replaced', internals.normalizeSettings({ corner: 'middle' }).corner, 'top-left');
equal('codes dedupe + normalise', internals.normalizeSettings({ codes: ['600519', 'sh600519', 'bad'] }).codes, ['sh600519']);
equal('explicit empty codes kept', internals.normalizeSettings({ codes: [] }).codes, []);

console.log('\n[formatting]');
equal('price', internals.fmtPrice(11.9812, 2), '11.98');
equal('price dash', internals.fmtPrice(null, 2), '--');
equal('change up', internals.fmtChange(0.34, 2), '+0.34');
equal('change down', internals.fmtChange(-3.31, 2), '-3.31');
equal('change flat', internals.fmtChange(0, 2), '0.00');
equal('pct up', internals.fmtPercent(2.92), '+2.92%');
equal('pct dash', internals.fmtPercent(null), '--');
equal('magnitude yi', internals.fmtMagnitude(2610000000), '26.10\u4ebf');
equal('magnitude large', internals.fmtMagnitude(1478000000), '14.78\u4ebf');
equal('magnitude small', internals.fmtMagnitude(1200), '1200');
equal('flow positive sign', internals.fmtFlow(26926208), '+2692.62\u4e07');
equal('flow negative sign', internals.fmtFlow(-52391744), '-5239.17\u4e07');
equal('flow yi scale', internals.fmtFlow(1374473216), '+13.74\u4ebf');
equal('flow zero', internals.fmtFlow(0), '0');
equal('flow dash', internals.fmtFlow(null), '--');
equal('volume zero is a dash', internals.fmtVolume(0), '--');
equal('volume magnitude', internals.fmtVolume(735075536), '7.35\u4ebf');
equal('flow tone up', internals.flowTone(1), 'up');
equal('flow tone down', internals.flowTone(-1), 'down');
equal('flow tone flat', internals.flowTone(0), 'flat');
equal('direction up', internals.directionOf({ pct: 1, change: 1 }), 'up');
equal('direction down', internals.directionOf({ pct: -1, change: -1 }), 'down');
equal('direction flat', internals.directionOf({ pct: 0, change: 0 }), 'flat');
equal('shown price uses prev close pre-open', internals.shownPrice({ price: null, prevClose: 1452 }), 1452);

console.log('\n[payload parsing]');
const targets = internals.parseMany('600519 000001 300750 601398 999999').targets;
const quotes = internals.readQuotes(PAYLOAD, targets);
equal('quote count', quotes.length, 5);
equal('pre-open price falls back', [quotes[0].price, quotes[0].prevClose, quotes[0].preOpen], [null, 1452, true]);
equal('live price', quotes[1].price, 11.98);
equal('live pct', quotes[1].pct, 2.92);
equal('negative pct', quotes[2].pct, -1.24);
equal('missing code flagged', quotes[4].missing, true);
check('market phase string', ['open', 'closed', 'auction'].includes(internals.marketPhase()), internals.marketPhase());
equal('empty payload tolerated', internals.readQuotes(null, targets).length, 5);

const overseasTargets = internals.parseMany('usDJIA jpN225 krKS11').targets;
const overseasQuotes = internals.readQuotes(OVERSEAS_PAYLOAD, overseasTargets);
equal('overseas quote count', overseasQuotes.length, 3);
equal('overseas quote keys follow requested order', overseasQuotes.map((quote) => quote.key), ['usDJIA', 'jpN225', 'krKS11']);
equal('overseas codes from market 100 rows', overseasQuotes.map((quote) => quote.code), ['DJIA', 'N225', 'KS11']);
equal('overseas quote name', overseasQuotes[0].name, '\u9053\u743c\u65af');
equal('overseas quote price', overseasQuotes[0].price, 47916.42);
equal('overseas quote pct', overseasQuotes[0].pct, 0.43);
check('overseas dash fields become null', overseasQuotes[0].amount === null && overseasQuotes[0].turnover === null);
check('overseas quotes are not missing', overseasQuotes.every((quote) => quote.missing === false));
const missingOverseas = internals.readQuotes(PAYLOAD, [osDow]);
check('missing overseas quote keeps a friendly fallback name', missingOverseas[0].missing === true && missingOverseas[0].name === '\u9053\u743c\u65af');
const nasdaqFuturesQuote = internals.readQuotes(FUTURES_PAYLOAD, [osNq])[0];
equal('Nasdaq futures quote key follows the requested target', nasdaqFuturesQuote.key, 'usNQ00Y');
equal('Nasdaq futures quote code', nasdaqFuturesQuote.code, 'NQ00Y');
equal('Nasdaq futures quote price', nasdaqFuturesQuote.price, 27380);
equal('Nasdaq futures quote pct', nasdaqFuturesQuote.pct, -1.04);
check('Nasdaq futures quote is matched from market 103 row', nasdaqFuturesQuote.missing === false && nasdaqFuturesQuote.volume === 0);

console.log('\n[market sessions]');
check('Tokyo and Seoul open at their 10:00', internals.overseasMarketOpen('jp', new Date('2026-12-17T01:00:00Z'))
  && internals.overseasMarketOpen('kr', new Date('2026-12-17T01:00:00Z')));
check('New York closed during the Asian morning', !internals.overseasMarketOpen('us', new Date('2026-12-17T01:00:00Z')));
check('New York open at its 10:00', internals.overseasMarketOpen('us', new Date('2026-12-17T15:00:00Z')));
check('US session follows daylight saving', internals.overseasMarketOpen('us', new Date('2026-07-15T14:00:00Z')));
check('weekends are closed overseas', !internals.overseasMarketOpen('us', new Date('2026-12-19T15:00:00Z'))
  && !internals.overseasMarketOpen('jp', new Date('2026-12-19T01:00:00Z')));
check('any market open sees US at Beijing night', internals.anyMarketOpen(['usDJIA'], new Date('2026-12-17T15:00:00Z')));
check('any market open still uses the A-share clock', internals.anyMarketOpen(['sh600519'], new Date('2026-12-17T02:00:00Z'))
  && !internals.anyMarketOpen(['sh600519'], new Date('2026-12-17T15:00:00Z')));
check('mixed watchlist ignores closed venues', !internals.anyMarketOpen(['sh600519', 'usDJIA'], new Date('2026-12-17T01:00:00Z'))
  && internals.anyMarketOpen(['sh600519', 'jpN225'], new Date('2026-12-17T01:00:00Z')));
check('Nasdaq futures trade outside US cash hours', internals.overseasMarketOpen('us_futures', new Date('2026-12-18T06:00:00Z'))
  && !internals.overseasMarketOpen('us', new Date('2026-12-18T06:00:00Z')));
check('any market open sees Nasdaq futures overnight', internals.anyMarketOpen(['usNQ00Y'], new Date('2026-12-18T06:00:00Z')));
check('Nasdaq futures session still closes on weekends', !internals.overseasMarketOpen('us_futures', new Date('2026-12-19T06:00:00Z')));

console.log('\n[industry boards]');
const SECTOR_PAYLOAD = {
  rc: 0,
  data: {
    total: 496,
    diff: [
      { f2: 4255.3, f3: 5.71, f5: 13213716, f6: 75940290914, f12: 'BK1518', f13: 90, f14: '\u79cd\u5b50', f62: 1374473216, f184: 1.81, f66: 554289920, f69: 0.73, f72: 820183296, f75: 1.08, f78: -665723136, f81: -0.88, f84: -709457664, f87: -0.94 },
      { f2: 1662.5, f3: 4.91, f5: 1086713, f6: 6568183017, f12: 'BK1296', f13: 90, f14: '\u89c6\u9891\u5a92\u4f53', f62: 614368352, f184: 9.36, f66: 498537232, f69: 7.59, f72: 115831120, f75: 1.76, f78: -251380320, f81: -3.83, f84: -363017696, f87: -5.53 },
      { f2: 900, f3: '-', f12: 'BK0001', f13: 90, f14: '\u505c\u724c\u677f' }
    ]
  }
};
const sectors = internals.readSectors(SECTOR_PAYLOAD);
equal('sector rows', sectors.map((row) => row.name), ['\u79cd\u5b50', '\u89c6\u9891\u5a92\u4f53', '\u505c\u724c\u677f']);
equal('sector pct', sectors[0].pct, 5.71);
equal('sector dash pct is null', sectors[2].pct, null);
equal('sector code', sectors[0].code, 'BK1518');
equal('sector payload without data', internals.readSectors(null).length, 0);
check('sector url keeps the literal plus', internals.sectorUrl('up').includes('fs=m:90+t:2'), internals.sectorUrl('up'));
check('sector url direction desc', internals.sectorUrl('up').includes('po=1'));
check('sector url direction asc', internals.sectorUrl('down').includes('po=0'));
check('sector url stays on the compact board fields', internals.sectorUrl('up').endsWith('fields=f2,f3,f12,f13,f14'), internals.sectorUrl('up'));

console.log('\n[whole A-share market flow]');
check('market flow url combines Shanghai and Shenzhen',
  internals.marketFlowUrl().includes('secid=1.000001') && internals.marketFlowUrl().includes('secid2=0.399001')
    && internals.marketFlowUrl().includes('klt=1') && internals.marketFlowUrl().includes('f56'),
  internals.marketFlowUrl());
const marketFlow = internals.readMarketFlow(MARKET_FLOW_PAYLOAD);
equal('market flow uses the latest minute', marketFlow.time, '2026-12-18 10:20');
equal('market flow main net', marketFlow.mainNet, 2138972672);
equal('market flow super-large net', marketFlow.superNet, 1593539072);
equal('market flow large net', marketFlow.largeNet, 545433600);
equal('market flow medium net', marketFlow.mediumNet, -760519680);
equal('market flow small net', marketFlow.smallNet, -1383750912);
check('market flow null for empty payload', internals.readMarketFlow({ data: { klines: [] } }) === null);
check('market flow skips malformed rows', internals.readMarketFlow({ data: { klines: ['bad', '2026-12-18 10:20,1,2,3,4,5'] } }).mainNet === 1);
check('market flow tolerates no data', internals.readMarketFlow(null) === null);
//#endregion

//#region store and feed
console.log('\n[settings store]');
const store = internals.createSettingsStore();
equal('store reads defaults', store.get().codes.length, 4);
let notified = 0;
const unsubscribe = store.subscribe(() => { notified += 1; });
store.set({ intervalSec: 9 });
equal('store notifies', notified, 1);
equal('store updates', store.get().intervalSec, 9);
check('store persists', JSON.parse(localStorageStub.getItem(internals.STORAGE_KEY)).intervalSec === 9);
store.set({ codes: ['600519', '000001'] });
equal('store normalises codes', store.get().codes, ['sh600519', 'sz000001']);
unsubscribe();

console.log('\n[quote feed]');
async function feedTest() {
  requests.length = 0;
  const settings = internals.createSettingsStore();
  settings.set({ intervalSec: 5, codes: ['600519', '000001'] });
  const feed = internals.createQuoteFeed(settings);
  const unsubscribeFeed = feed.subscribe(() => {});
  await new Promise((resolve) => setTimeout(resolve, 30));
  const state = feed.getState();
  equal('feed requested through host route', requests[0].split('?')[0], 'api/stockTicker/quotes');
  equal('feed quotes', state.quotes.map((quote) => quote.key), ['sh600519', 'sz000001']);
  check('feed timestamp', typeof state.ts === 'number' && state.ts > 0, state.ts);
  equal('feed no error', state.error, null);
  check('feed not loading', state.loading === false);

  feed.refresh();
  await new Promise((resolve) => setTimeout(resolve, 20));
  check('refresh re-requested', requests.length >= 2, requests.length);

  settings.set({ codes: [] });
  await new Promise((resolve) => setTimeout(resolve, 20));
  equal('empty codes clear quotes', feed.getState().quotes.length, 0);

  unsubscribeFeed();

  // Fallback path: the host route fails, the public endpoint answers.
  requests.length = 0;
  fetchImpl = async (url) => {
    requests.push(url);
    if (String(url).includes('stockTicker')) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => PAYLOAD };
  };
  const settings2 = internals.createSettingsStore();
  settings2.set({ codes: ['600519'] });
  const feed2 = internals.createQuoteFeed(settings2);
  const unsubscribe2 = feed2.subscribe(() => {});
  await new Promise((resolve) => setTimeout(resolve, 30));
  equal('fallback used upstream', requests.length, 2);
  check('fallback reached eastmoney', String(requests[1]).startsWith('https://push2.eastmoney.com'));
  equal('fallback quotes', feed2.getState().quotes.length, 1);
  unsubscribe2();

  // Error path.
  fetchImpl = async () => { throw new Error('network down'); };
  const settings3 = internals.createSettingsStore();
  settings3.set({ codes: ['600519'] });
  const feed3 = internals.createQuoteFeed(settings3);
  const unsubscribe3 = feed3.subscribe(() => {});
  await new Promise((resolve) => setTimeout(resolve, 30));
  equal('error surfaced', feed3.getState().error, 'network down');
  equal('error keeps loading false', feed3.getState().loading, false);
  unsubscribe3();

  // Disabled settings must not poll.
  fetchImpl = async (url) => { requests.push(url); return { ok: true, status: 200, json: async () => ({ ok: true, payload: PAYLOAD }) }; };
  requests.length = 0;
  const settings4 = internals.createSettingsStore();
  settings4.set({ enabled: false, codes: ['600519'] });
  const feed4 = internals.createQuoteFeed(settings4);
  const unsubscribe4 = feed4.subscribe(() => {});
  await new Promise((resolve) => setTimeout(resolve, 20));
  equal('disabled does not poll', requests.length, 0);
  unsubscribe4();
}
//#endregion

//#region rendering
console.log('\n[rendering]');
function fakeCtx() {
  return {    locale: {
      bind: () => (key, vars) => {
        const dict = internals.DICT_ZH || {};
        const template = dict[key] === undefined ? key : dict[key];
        if (vars === undefined) return template;
        return template.replace(/\{(\w+)\}/g, (match, name) => (vars[name] === undefined ? match : vars[name]));
      }
    }
  };
}
function fakeFeed(state) {
  return {
    getState: () => state,
    subscribe: () => () => {},
    refresh: () => {}
  };
}
function fakeStore(values) {
  return {
    get: () => values,
    set: () => {},
    subscribe: () => () => {}
  };
}

const baseSettings = internals.normalizeSettings(null);
const previewStore = internals.createPreviewStore();
const renderQuotes = internals.readQuotes(PAYLOAD, internals.parseMany('600519 000001 300750 601398').targets);
const snapshot = { quotes: renderQuotes, previews: [], ts: Date.now(), error: null, loading: false, phase: 'open', wanted: 4 };

function renderComponent(component, props) {
  const first = fake.render(component, props);
  for (const effect of first.effects) {
    const cleanup = effect();
    if (typeof cleanup === 'function') cleanup();
  }
  return first.tree;
}

/** Translate against the shipped Chinese dictionary (with `{name}` substitution). */
const ZN = (key, vars) => {
  const template = internals.DICT_ZH[key] === undefined ? key : internals.DICT_ZH[key];
  if (vars === undefined) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) => (vars[name] === undefined ? match : vars[name]));
};

const tickerTree = renderComponent(internals.Ticker, {
  store: fakeStore(baseSettings),
  feed: fakeFeed(snapshot),
  previewStore: previewStore,
  ctx: fakeCtx()
});
const tickerText = fake.collectText(tickerTree);
check('ticker renders name', tickerText.includes('\u8d35\u5dde\u8305\u53f0'), tickerText.slice(0, 160));
check('ticker renders percent', tickerText.includes('+2.92%'), tickerText.slice(0, 160));
check('ticker renders panel title', tickerText.includes('A\u80a1\u5b9e\u65f6\u884c\u60c5'));
check('ticker renders all metrics', ['\u4eca\u5f00', '\u6700\u9ad8', '\u6700\u4f4e', '\u6628\u6536', '\u6210\u4ea4\u91cf', '\u6210\u4ea4\u989d', '\u632f\u5e45', '\u6362\u624b'].every((label) => tickerText.includes(label)));
check('ticker pill exists', fake.findClass(tickerTree, 'ast-pill') !== null);
check('ticker panel exists', fake.findClass(tickerTree, 'ast-panel-card') !== null);
check('ticker has 4 rows', fake.countClass(tickerTree, 'ast-row') === 4, fake.countClass(tickerTree, 'ast-row'));
check('reel has one extra loop row', fake.countClass(tickerTree, 'ast-reel-item') === 5, fake.countClass(tickerTree, 'ast-reel-item'));
check('reel starts at row 0', (() => {
  const track = fake.findClass(tickerTree, 'ast-reel-track');
  return track !== null && track.props.style.transform === 'translateY(0px)';
})());
check('reel track is not instant at rest', (() => {
  const track = fake.findClass(tickerTree, 'ast-reel-track');
  return track !== null && track.props['data-instant'] === 'false';
})());

const emptyTree = renderComponent(internals.Ticker, {
  store: fakeStore(baseSettings),
  feed: fakeFeed({ quotes: [], previews: [], ts: 0, error: null, loading: false, phase: 'closed', wanted: 0 }),
  previewStore: previewStore,
  ctx: fakeCtx()
});
check('empty ticker shows hint', fake.collectText(emptyTree).includes('\u672a\u914d\u7f6e\u80a1\u7968'));

const errorTree = renderComponent(internals.Ticker, {
  store: fakeStore(baseSettings),
  feed: fakeFeed({ quotes: [], previews: [], ts: 0, error: 'network down', loading: false, phase: 'open', wanted: 4 }),
  previewStore: previewStore,
  ctx: fakeCtx()
});
check('error ticker shows failure', fake.collectText(errorTree).includes('\u884c\u60c5\u83b7\u53d6\u5931\u8d25'));

const disabledTree = renderComponent(internals.Ticker, {
  store: fakeStore(internals.normalizeSettings({ enabled: false })),
  feed: fakeFeed(snapshot),
  previewStore: previewStore,
  ctx: fakeCtx()
});
check('disabled ticker renders nothing', disabledTree === null);

const settingsTree = renderComponent(internals.SettingsSection, {
  store: fakeStore(baseSettings),
  feed: fakeFeed(snapshot),
  ctx: fakeCtx()
});
const settingsText = fake.collectText(settingsTree);
check('settings renders title', settingsText.includes('A\u80a1\u5b9e\u65f6\u884c\u60c5'), settingsText.slice(0, 160));
check('settings renders chips', settingsText.includes('\u8d35\u5dde\u8305\u53f0'));
check('settings renders refresh rate', settingsText.includes('5 \u79d2'));
check('settings renders rotation label', settingsText.includes('\u8f6e\u64ad\u95f4\u9694'), settingsText.slice(0, 400));
check('settings renders rotation value', settingsText.includes('3 \u79d2/\u652f'), settingsText.slice(0, 400));
check('settings renders corners', ['\u5de6\u4e0a', '\u53f3\u4e0a', '\u5de6\u4e0b', '\u53f3\u4e0b'].every((label) => settingsText.includes(label)));
check('settings switch present', fake.findClass(settingsTree, 'ast-switch') !== null);
check('settings input present', fake.findClass(settingsTree, 'ast-input') !== null);
check('settings input is a combobox', (() => {
  const input = fake.findClass(settingsTree, 'ast-input');
  return input !== null && input.props.role === 'combobox';
})());
check('settings renders search tip', settingsText.includes('\u2191\u2193 \u9009\u62e9'), settingsText.slice(0, 400));
check('settings renders the overseas card', settingsText.includes('\u5916\u56f4\u6307\u6807'), settingsText.slice(0, 900));
check('settings renders featured overseas indices',
  ['\u9053\u743c\u65af', '\u7eb3\u65af\u8fbe\u514b', '\u6807\u666e500', '\u7eb3\u6307\u671f\u8d27', '\u65e5\u7ecf225', '\u97e9\u56fdKOSPI', '\u6052\u751f\u6307\u6570']
    .every((label) => settingsText.includes(label)), settingsText.slice(0, 1200));
check('all curated overseas toggles rendered', fake.countClass(settingsTree, 'ast-os-chip') === 19, fake.countClass(settingsTree, 'ast-os-chip'));
check('settings copy says overseas picks live in the right-hand panel',
  settingsText.includes('\u60ac\u6d6e\u9762\u677f\u53f3\u4fa7') && settingsText.includes('\u4e0d\u5360\u7528'), settingsText.slice(0, 900));

console.log('\n[symbol search]');
const byCode = internals.searchSymbols('600519', 5);
equal('exact code first', byCode[0].key, 'sh600519');
equal('code search name', byCode[0].name, '\u8d35\u5dde\u8305\u53f0');
check('name search finds the stock', internals.searchSymbols('\u8305\u53f0', 5).some((entry) => entry.key === 'sh600519'));
equal('name search ranks exact first', internals.searchSymbols('\u8d35\u5dde\u8305\u53f0', 3)[0].key, 'sh600519');
check('index by name', internals.searchSymbols('\u6caa\u6df1300', 8).some((entry) => entry.key === 'sh000300'), internals.searchSymbols('\u6caa\u6df1300', 8).map((e) => e.key));
check('code prefix search', internals.searchSymbols('6005', 8).every((entry) => entry.code.startsWith('6005')));
check('etf by name', internals.searchSymbols('\u6caa\u6df1300ETF', 8).some((entry) => entry.code === '510300'));
equal('no match', internals.searchSymbols('zzzz', 5).length, 0);
equal('empty query', internals.searchSymbols('  ', 5).length, 0);
check('table non-trivial', internals.symbolTableOf().length > 5000, internals.symbolTableOf().length);
check('venue labels', internals.venueLabel('sh') === '\u6caa' && internals.venueLabel('sz') === '\u6df1' && internals.venueLabel('bj') === '\u4eac');
check('overseas venue labels', ['us', 'jp', 'kr', 'hk'].map((prefix) => internals.venueLabel(prefix)).join('') === '\u7f8e\u65e5\u97e9\u6e2f');
check('overseas indices stay out of the watch-list search catalogue',
  !internals.symbolTableOf().some((entry) => entry.key === 'usDJIA') && internals.searchSymbols('DJIA', 5).length === 0);
check('overseas indices are not returned by country-name search',
  internals.searchSymbols('\u97e9\u56fd', 5).every((entry) => entry.key !== 'krKS11'));

// Render one suggestion row directly (a plain function of props, no hooks).
const suggNode = fake.render(function SuggestionProp() {
  return internals.suggestionRow({ key: 'sh600519', code: '600519', name: '\u8d35\u5dde\u8305\u53f0', prefix: 'sh' }, true, false, () => {});
}, {});
const suggText = fake.collectText(suggNode.tree);
check('suggestion shows name', suggText.includes('\u8d35\u5dde\u8305\u53f0'), suggText);
check('suggestion shows code', suggText.includes('600519'), suggText);
check('suggestion shows venue', suggText.includes('\u6caa'), suggText);

console.log('\n[preview store]');
const previewForTest = internals.createPreviewStore();
let previewNotifications = 0;
const unsubscribePreview = previewForTest.subscribe(() => { previewNotifications += 1; });
previewForTest.add('sh600519');
previewForTest.add('sh600519');
equal('preview dedupes', previewForTest.get(), ['sh600519']);
equal('preview notifies once', previewNotifications, 1);
previewForTest.add('sz000001');
previewForTest.remove('sh600519');
equal('preview remove', previewForTest.get(), ['sz000001']);
previewForTest.clear();
equal('preview clear', previewForTest.get(), []);
unsubscribePreview();

const previewQuote = internals.toQuote(
  { f1: 2, f2: 11.98, f3: 2.92, f4: 0.34, f12: '000001', f13: 0, f14: '\u5e73\u5b89\u94f6\u884c', f18: 11.64 },
  { key: 'sz000001', code: '000001', prefix: 'sz', market: 0, secid: '0.000001', preview: true }
);
check('preview quote flagged', previewQuote.preview === true);
const previewTree = renderComponent(internals.Ticker, {
  store: fakeStore(baseSettings),
  feed: fakeFeed({
    quotes: renderQuotes,
    previews: [previewQuote],
    ts: Date.now(),
    error: null,
    loading: false,
    phase: 'open',
    wanted: 5
  }),
  previewStore: previewForTest,
  ctx: fakeCtx()
});
const previewText = fake.collectText(previewTree);
check('preview group title', previewText.includes('\u4e34\u65f6\u67e5\u770b'), previewText.slice(0, 200));
check('preview row tag', previewText.includes('\u67e5\u770b'), previewText.slice(0, 200));
check('preview remove button', fake.countClass(previewTree, 'ast-row-remove') === 1, fake.countClass(previewTree, 'ast-row-remove'));
check('panel search input', fake.findClass(previewTree, 'ast-search-input') !== null);

console.log('\n[A-share market overview]');
const marketView = {
  volume: 400366549,
  amount: 581760955857.7184,
  flow: marketFlow,
  ts: Date.now(),
  error: null,
  loading: false
};
const marketTree = renderComponent(internals.MarketOverview, { market: marketView, t: ZN });
const marketText = fake.collectText(marketTree);
check('market overview title', marketText.includes('A\u80a1\u5927\u76d8'), marketText.slice(0, 200));
check('market overview shows whole-market volume and amount',
  marketText.includes('\u6210\u4ea4\u91cf') && marketText.includes('4.00\u4ebf')
    && marketText.includes('\u6210\u4ea4\u989d') && marketText.includes('5817.61\u4ebf'), marketText.slice(0, 400));
check('market overview shows real-time flow categories',
  ['\u8d44\u91d1\u6d41\u5411', '\u4e3b\u529b', '\u8d85\u5927\u5355\u00b7\u673a\u6784', '\u5927\u5355\u00b7\u5927\u6237', '\u4e2d\u5355\u00b7\u4e2d\u6237', '\u5c0f\u5355\u00b7\u6563\u6237']
    .every((label) => marketText.includes(label)), marketText.slice(0, 500));
check('market overview shows signed whole-market flow values',
  ['+21.39\u4ebf', '+15.94\u4ebf', '+5.45\u4ebf', '-7.61\u4ebf', '-13.84\u4ebf'].every((value) => marketText.includes(value)),
  marketText.slice(0, 600));
const marketLoading = renderComponent(internals.MarketOverview, {
  market: { volume: null, amount: null, flow: null, ts: 0, error: null, loading: true }, t: ZN
});
check('market overview loading state', fake.collectText(marketLoading).includes('\u52a0\u8f7d\u5927\u76d8\u6570\u636e'), fake.collectText(marketLoading));
const marketError = renderComponent(internals.MarketOverview, {
  market: { volume: null, amount: null, flow: null, ts: 0, error: 'down', loading: false }, t: ZN
});
check('market overview error state', fake.collectText(marketError).includes('\u5927\u76d8\u6570\u636e\u83b7\u53d6\u5931\u8d25'), fake.collectText(marketError));

console.log('\n[overseas right-hand column]');
const overseasColumnTree = renderComponent(internals.OverseasColumn, {
  board: { quotes: overseasQuotes, ts: Date.now(), error: null, loading: false },
  t: ZN
});
const overseasColumnText = fake.collectText(overseasColumnTree);
check('overseas column title', overseasColumnText.includes('\u5916\u56f4\u6307\u6807'), overseasColumnText.slice(0, 200));
check('overseas column renders names',
  ['\u9053\u743c\u65af', '\u65e5\u7ecf225', '\u97e9\u56fdKOSPI'].every((label) => overseasColumnText.includes(label)),
  overseasColumnText.slice(0, 300));
check('overseas column renders prices and percentages', overseasColumnText.includes('47916.42') && overseasColumnText.includes('+0.43%'), overseasColumnText.slice(0, 300));
equal('overseas column row count', fake.countClass(overseasColumnTree, 'ast-os-row'), 3);
check('overseas column shows today volume', overseasColumnText.includes('\u6210\u4ea4\u91cf 7.35\u4ebf')
  && overseasColumnText.includes('\u6210\u4ea4\u91cf 6.05\u4e07') && overseasColumnText.includes('\u6210\u4ea4\u91cf --'),
  overseasColumnText.slice(0, 400));
check('overseas column explains missing order-flow data',
  overseasColumnText.includes('\u5916\u56f4\u6307\u6570\u6682\u4e0d\u63d0\u4f9b\u6563\u6237/\u673a\u6784\u5206\u5355\u8d44\u91d1\u6570\u636e'),
  overseasColumnText.slice(-200));
const overseasColumnEmpty = renderComponent(internals.OverseasColumn, {
  board: { quotes: [], ts: 0, error: null, loading: false }, t: ZN
});
check('overseas column empty state', fake.collectText(overseasColumnEmpty).includes('\u672a\u9009\u62e9\u5916\u56f4\u6307\u6807'), fake.collectText(overseasColumnEmpty));
const overseasFuturesTree = renderComponent(internals.OverseasColumn, {
  board: { quotes: overseasQuotes.concat([nasdaqFuturesQuote]), ts: Date.now(), error: null, loading: false },
  t: ZN
});
const overseasFuturesText = fake.collectText(overseasFuturesTree);
check('overseas column includes Nasdaq futures',
  overseasFuturesText.includes('\u7eb3\u6307\u671f\u8d27') && overseasFuturesText.includes('27380.00') && overseasFuturesText.includes('-1.04%'),
  overseasFuturesText.slice(0, 600));
check('friendly futures label replaces the upstream long contract name',
  !overseasFuturesText.includes('\u5c0f\u578b\u7eb3\u6307\u5f53\u6708\u8fde\u7eed'), overseasFuturesText.slice(0, 400));
equal('overseas column row count with futures', fake.countClass(overseasFuturesTree, 'ast-os-row'), 4);

const activeOverseasTree = renderComponent(internals.Ticker, {
  store: fakeStore(baseSettings),
  feed: fakeFeed({
    quotes: renderQuotes,
    previews: [],
    ts: Date.now(),
    error: null,
    loading: false,
    phase: 'closed',
    active: true,
    wanted: 4
  }),
  previewStore: previewStore,
  ctx: fakeCtx()
});
const activeOverseasText = fake.collectText(activeOverseasTree);
check('overseas-active header replaces closed', activeOverseasText.includes('\u5916\u56f4\u4ea4\u6613\u4e2d') && !activeOverseasText.includes('\u4f11\u5e02'),
  activeOverseasText.slice(0, 240));
equal('overseas live dot uses active flag', fake.findClass(activeOverseasTree, 'ast-dot').props['data-live'], 'true');
check('panel lays out a right-hand side column', fake.findClass(activeOverseasTree, 'ast-side') !== null);
check('side column holds overseas indices and industry boards',
  fake.countClass(activeOverseasTree, 'ast-overseas-panel') === 1 && fake.countClass(activeOverseasTree, 'ast-sectors') === 1,
  fake.countClass(activeOverseasTree, 'ast-side'));
//#endregion

console.log('\n[apply wiring]');
const registrations = [];
const ctx = {
  effect(factory) {
    const cleanup = factory();
    return typeof cleanup === 'function' ? cleanup : () => {};
  },
  locale: {
    register: () => () => {},
    bind: () => (key) => key
  },
  slots: {
    inject(name, callback) {
      registrations.push(name);
      return callback();
    },
    register(options, component) {
      registrations.push(options.name + '#' + options.id + '@' + String(options.order));
      check('registered component is a function (' + options.id + ')', typeof component === 'function');
      return () => {};
    }
  }
};
plugin.apply(ctx);
equal('both slots injected', registrations, [
  'shell.overlay',
  'shell.overlay#a-stock-ticker@60',
  'settings.section',
  'settings.section#a-stock-ticker@26'
]);
check('style sheet mounted', styleElements.length === 1, styleElements.length);
check('style sheet tagged', styleElements[0].attributes['data-plugin'] === 'dsh-a-stock-ticker');
check('css has reel rules', styleElements[0].textContent.includes('.ast-reel-track'));
check('css has no marquee left', !styleElements[0].textContent.includes('ast-marquee'));
check('css has panel rule', styleElements[0].textContent.includes('.ast-panel-card'));
check('css has two-column panel body', styleElements[0].textContent.includes('.ast-panel-body'));
check('css has sector rows', styleElements[0].textContent.includes('.ast-sector-pct'));
check('css has chart rules', styleElements[0].textContent.includes('.ast-ch-svg'));

console.log('\n[intraday candles]');
const KLINE_PAYLOAD = {
  rc: 0,
  data: {
    code: '600519',
    market: 1,
    name: '\u8d35\u5dde\u8305\u53f0',
    preKPrice: 1457.7,
    klines: [
      '2026-11-17 14:59,1455.00,1457.70,1458.00,1454.00,900,1000000.00',
      '2026-11-18 09:31,1450.00,1444.72,1450.00,1440.03,1740,251714209.00',
      '2026-11-18 09:32,1445.77,1447.10,1448.55,1445.77,370,53540170.00',
      '2026-11-18 09:33,1448.65,1445.97,1449.01,1445.77,370,53556209.00',
      '2026-11-18 09:34,1446.29,1448.41,1448.41,1446.00,360,52000000.00',
      '2026-11-18 09:35,1448.50,1449.10,1449.50,1447.90,300,43000000.00'
    ]
  }
};
const intraday = internals.readIntraday(KLINE_PAYLOAD);
equal('only the latest session kept', intraday.bars.length, 5);
equal('previous close parsed', intraday.prevClose, 1457.7);
equal('bar times are hh:mm', intraday.bars[0].time, '09:31');
equal('bar ohlc', [intraday.bars[0].open, intraday.bars[0].close, intraday.bars[0].high, intraday.bars[0].low],
  [1450, 1444.72, 1450, 1440.03]);
equal('bar volume', intraday.bars[0].volume, 1740);
equal('empty payload tolerated', internals.readIntraday(null).bars.length, 0);
check('kline url secid', internals.klineUrl('1.600519').includes('secid=1.600519'));
check('kline url sends klt=1', internals.klineUrl('1.600519').includes('klt=1'));

const fiveMin = internals.bucketBars(intraday.bars, 5);
equal('5m buckets', fiveMin.length, 1);
equal('bucket open', fiveMin[0].open, 1450);
equal('bucket close', fiveMin[0].close, 1449.10);
equal('bucket high', fiveMin[0].high, 1450);
equal('bucket low', fiveMin[0].low, 1440.03);
equal('bucket volume summed', fiveMin[0].volume, 1740 + 370 + 370 + 360 + 300);
equal('1m passthrough', internals.bucketBars(intraday.bars, 1).length, 5);

const chartTree = renderComponent(internals.IntradayChart, {
  chart: { bars: intraday.bars, prevClose: intraday.prevClose, loading: false, error: null },
  mode: '1',
  onMode: () => {},
  t: ZN
});
const chartText = fake.collectText(chartTree);
check('chart title', chartText.includes('\u76d8\u4e2d\u8d70\u52bf'), chartText.slice(0, 120));
check('chart mode buttons', chartText.includes('\u5206\u65f6') && chartText.includes('1\u5206') && chartText.includes('5\u5206'), chartText);
check('chart shows last time', chartText.includes('09:35'), chartText);
const svgNode = fake.findClass(chartTree, 'ast-ch-svg');
check('chart svg present', svgNode !== null);
let rectCount = 0;
let lineCount = 0;
const walkSvg = (node) => {
  if (node === null || node === undefined) return;
  if (node.tag === 'rect') rectCount += 1;
  if (node.tag === 'line') lineCount += 1;
  if (node.children !== undefined) for (const child of node.children) walkSvg(child);
};
walkSvg(svgNode);
equal('one body + one volume rect per bar', rectCount, 10);
check('wick lines + prev close line', lineCount === 6, lineCount);

const chartLoading = renderComponent(internals.IntradayChart, {
  chart: { bars: [], prevClose: null, loading: true, error: null }, mode: '1', onMode: () => {}, t: ZN
});
check('chart loading state', fake.collectText(chartLoading).includes('\u52a0\u8f7dK\u7ebf'), fake.collectText(chartLoading));
const chartError = renderComponent(internals.IntradayChart, {
  chart: { bars: [], prevClose: null, loading: false, error: 'boom' }, mode: '1', onMode: () => {}, t: ZN
});
check('chart error state', fake.collectText(chartError).includes('K\u7ebf\u83b7\u53d6\u5931\u8d25'), fake.collectText(chartError));

// A sealed limit session: every bar at one price, 10% away from the previous
// close. The old range pulled in the previous close and squashed the whole
// session onto the pane edge; it must now be a centred flat line.
const sealedBars = [];
for (let minute = 0; minute < 33; minute += 1) {
  sealedBars.push({ time: '09:' + String(31 + minute).padStart(2, '0'), open: 3.03, close: 3.03, high: 3.03, low: 3.03, volume: minute === 0 ? 127036 : 6000 });
}
const sealedTree = renderComponent(internals.IntradayChart, {
  chart: { bars: sealedBars, prevClose: 3.37, loading: false, error: null },
  mode: '1',
  onMode: () => {},
  t: ZN
});
const sealedText = fake.collectText(sealedTree);
check('sealed session marked as flat', sealedText.includes('\u4e00\u5b57'), sealedText.slice(0, 120));
check('sealed session shows its price', sealedText.includes('3.03'), sealedText.slice(0, 120));
let sealedRects = 0;
let sealedLines = 0;
const walkSealed = (node) => {
  if (node === null || node === undefined) return;
  if (node.tag === 'rect') sealedRects += 1;
  if (node.tag === 'line') sealedLines += 1;
  if (node.children !== undefined) for (const child of node.children) walkSealed(child);
};
walkSealed(fake.findClass(sealedTree, 'ast-ch-svg'));
equal('sealed session draws volume bars only', sealedRects, sealedBars.length);
equal('sealed session draws one flat line, no distant prev close', sealedLines, 1);
check('sealed price axis is a narrow band around the price', sealedText.includes('3.021') && sealedText.includes('3.039'), sealedText.slice(0, 200));
check('sealed axis does not include the 10% gap', !sealedText.includes('3.370'), sealedText.slice(0, 200));

// THS-style intraday line: a symmetric percent grid around the previous close.
console.log('\n[time-share chart]');
equal('session slots', [
  internals.sessionSlot('09:30'),
  internals.sessionSlot('11:30'),
  internals.sessionSlot('13:00'),
  internals.sessionSlot('15:00')
], [0, 120, 121, 241]);

const series = internals.timeShareSeries(intraday.bars);
equal('series prepends the 09:30 open', series[0].time, '09:30');
equal('09:30 price is the open', series[0].price, 1450);
equal('series length', series.length, intraday.bars.length + 1);
equal('series slot of the first minute bar', series[1].slot, 1);
const firstVwap = series[1].avg;
check('avg price is a VWAP (below the close for a selling open)', firstVwap > 1444 && firstVwap < 1450, firstVwap);
check('avg moves towards the traded prices', series[series.length - 1].avg !== series[1].avg, [series[1].avg, series[series.length - 1].avg]);

const timeShareTree = renderComponent(internals.IntradayChart, {
  chart: { bars: sealedBars, prevClose: 3.37, loading: false, error: null },
  mode: 'time',
  onMode: () => {},
  t: ZN
});
const timeShareText = fake.collectText(timeShareTree);
check('time-share shows percent axis', timeShareText.includes('-11.00%') && timeShareText.includes('+11.00%'), timeShareText.slice(0, 300));
check('time-share shows the previous close line label', timeShareText.includes('3.370'), timeShareText.slice(0, 300));
check('time-share shows the price axis bounds', timeShareText.includes('3.741') && timeShareText.includes('2.999'), timeShareText.slice(0, 300));
check('time-share shows session ticks', timeShareText.includes('09:30') && timeShareText.includes('11:30/13:00') && timeShareText.includes('15:00'), timeShareText.slice(0, 400));
check('time-share keeps the sealed-session hint', timeShareText.includes('\u4e00\u5b57'), timeShareText.slice(0, 120));

let tsGrid = 0;
let tsBase = 0;
let tsPoly = 0;
let tsRect = 0;
let tsCircle = 0;
const walkTimeShare = (node) => {
  if (node === null || node === undefined) return;
  const cls = typeof node.props === 'object' && node.props !== null ? node.props.className : '';
  if (node.tag === 'line' && cls === 'ast-ch-grid') tsGrid += 1;
  if (node.tag === 'line' && cls === 'ast-ch-baseline') tsBase += 1;
  if (node.tag === 'polyline') tsPoly += 1;
  if (node.tag === 'rect') tsRect += 1;
  if (node.tag === 'circle') tsCircle += 1;
  if (node.children !== undefined) for (const child of node.children) walkTimeShare(child);
};
walkTimeShare(fake.findClass(timeShareTree, 'ast-ch-svg'));
equal('four solid grid lines + lunch divider', tsGrid, 5);
equal('one dashed previous-close baseline', tsBase, 1);
equal('price and average polylines', tsPoly, 2);
equal('volume bar per point', tsRect, sealedBars.length + 1);
equal('last price dot', tsCircle, 1);
check('price line is flat for a sealed session', (() => {
  let flat = true;
  let ys = null;
  const visit = (node) => {
    if (node === null || node === undefined) return;
    if (node.tag === 'polyline' && node.props.className === 'ast-ch-price') {
      ys = String(node.props.points).split(' ').map((pair) => Number(pair.split(',')[1]));
    }
    if (node.children !== undefined) for (const child of node.children) visit(child);
  };
  visit(fake.findClass(timeShareTree, 'ast-ch-svg'));
  if (ys === null || ys.length === 0) return false;
  for (const y of ys) if (Math.abs(y - ys[0]) > 0.001) flat = false;
  return flat;
})());

// A normal session keeps a tight grid and a moving line.
const normalTimeShare = renderComponent(internals.IntradayChart, {
  chart: { bars: intraday.bars, prevClose: 1457.7, loading: false, error: null },
  mode: 'time', onMode: () => {}, t: ZN
});
const normalShareText = fake.collectText(normalTimeShare);
check('normal session uses a tight percent grid', normalShareText.includes('-1.00%') && normalShareText.includes('+1.00%'), normalShareText.slice(0, 300));
check('normal session price axis around prev close', normalShareText.includes('1472.28') && normalShareText.includes('1443.12'), normalShareText.slice(0, 300));

// Index feeds carry their constituents' turnover, so the volume/amount ratio is
// not the index's VWAP (it computes to ~14 instead of ~3500). The average must
// fall back to the running mean instead of blowing up the percent grid.
const indexBars = [
  { time: '09:31', open: 3527.30, close: 3520.10, high: 3527.30, low: 3518.00, volume: 2.1e8, amount: 3.0e11 },
  { time: '09:32', open: 3520.10, close: 3510.00, high: 3520.10, low: 3508.00, volume: 1.8e8, amount: 2.6e11 },
  { time: '09:33', open: 3510.00, close: 3502.87, high: 3512.00, low: 3502.34, volume: 1.5e8, amount: 2.1e11 }
];
const indexSeries = internals.timeShareSeries(indexBars);
equal('index series prepends the open', indexSeries.length, 4);
check('index average stays inside the price range', indexSeries.every((point) => point.avg >= 3502 && point.avg <= 3528), indexSeries.map((p) => p.avg));
const indexChart = renderComponent(internals.IntradayChart, {
  chart: { bars: indexBars, prevClose: 3577.62, loading: false, error: null },
  mode: 'time',
  onMode: () => {},
  t: ZN
});
const indexText = fake.collectText(indexChart);
check('index grid uses the tight step, not the widest', indexText.includes('+2.50%') && indexText.includes('-2.50%'), indexText.slice(0, 320));
check('index grid never falls back to 20%', !indexText.includes('+20.00%') && !indexText.includes('-20.00%'), indexText.slice(0, 320));
check('index price axis around prev close', indexText.includes('3667.06') && indexText.includes('3488.18'), indexText.slice(0, 320));

console.log('\n[daily / weekly / monthly kline]');
check('day url klt=101', internals.historyUrl('1.600519', 'day').includes('klt=101'));
check('week url klt=102', internals.historyUrl('1.600519', 'week').includes('klt=102'));
check('month url klt=103', internals.historyUrl('1.600519', 'month').includes('klt=103'));
check('history is forward adjusted', internals.historyUrl('1.600519', 'day').includes('fqt=1'));
check('day bar count', internals.historyUrl('1.600519', 'day').includes('lmt=120'));
check('week bar count', internals.historyUrl('1.600519', 'week').includes('lmt=100'));
check('month bar count', internals.historyUrl('1.600519', 'month').includes('lmt=60'));

const HISTORY_PAYLOAD = {
  rc: 0,
  data: {
    code: '600519', market: 1, name: '\u8d35\u5dde\u8305\u53f0',
    klines: [
      '2026-11-17,1520.00,1528.00,1530.00,1518.00,12000,18000000.00',
      '2026-11-18,1530.00,1534.25,1558.73,1534.00,19458,3005723828.00',
      '2026-11-19,1534.00,1540.00,1545.00,1528.00,15000,2300000000.00'
    ]
  }
};
const history = internals.readHistory(HISTORY_PAYLOAD);
equal('history keeps every bar', history.bars.length, 3);
equal('history date', history.bars[0].date, '2026-11-17');
equal('history ohlc', [history.bars[0].open, history.bars[0].close, history.bars[0].high, history.bars[0].low],
  [1520, 1528, 1530, 1518]);
equal('history amount', history.bars[0].amount, 18000000);
equal('history sorted ascending', history.bars.map((bar) => bar.date),
  ['2026-11-17', '2026-11-18', '2026-11-19']);
equal('history empty tolerated', internals.readHistory(null).bars.length, 0);
equal('moving average window', internals.movingAverage(history.bars, 2), [null, (1528 + 1534.25) / 2, (1534.25 + 1540) / 2]);
equal('nice step 1', internals.niceStep(1.3), 2);
equal('nice step 2', internals.niceStep(2.3), 2.5);
equal('nice step 3', internals.niceStep(3.1), 5);
equal('nice step 4', internals.niceStep(7), 10);

const longHistoryBars = [];
for (let i = 0; i < 25; i += 1) {
  const close = 1500 + i * 2;
  longHistoryBars.push({
    date: '2026-01-' + String(i + 1).padStart(2, '0'),
    time: '2026-01-' + String(i + 1).padStart(2, '0'),
    open: close - 1,
    close: close,
    high: close + 3,
    low: close - 4,
    volume: 1000 + i * 50,
    amount: 0
  });
}
const historyTree = renderComponent(internals.IntradayChart, {
  chart: { bars: longHistoryBars, prevClose: null, loading: false, error: null },
  mode: 'day', onMode: () => {}, t: ZN
});
const historyText = fake.collectText(historyTree);
check('history title', historyText.includes('K\u7ebf \u00b7 \u524d\u590d\u6743'), historyText.slice(0, 160));
check('history mode buttons', ['\u65e5K', '\u5468K', '\u6708K'].every((label) => historyText.includes(label)), historyText.slice(0, 200));
check('history MA legend', historyText.includes('MA5') && historyText.includes('MA10') && historyText.includes('MA20'), historyText.slice(0, 260));
check('history date labels', historyText.includes('01-01') && historyText.includes('01-25'), historyText.slice(-160));

let histRects = 0;
let histWicks = 0;
let histPolylines = 0;
const walkHistory = (node) => {
  if (node === null || node === undefined) return;
  if (node.tag === 'rect') histRects += 1;
  if (node.tag === 'line' && node.props && node.props.stroke) histWicks += 1;
  if (node.tag === 'polyline') histPolylines += 1;
  if (node.children !== undefined) for (const child of node.children) walkHistory(child);
};
walkHistory(fake.findClass(historyTree, 'ast-ch-svg'));
equal('history one body + one volume rect per bar', histRects, 50);
equal('history one wick per bar', histWicks, 25);
equal('history MA lines drawn where the window is full', histPolylines, 3);

const historyEmptyTree = renderComponent(internals.IntradayChart, {
  chart: { bars: [], prevClose: null, loading: false, error: null },
  mode: 'month', onMode: () => {}, t: ZN
});
check('history empty state', fake.collectText(historyEmptyTree).includes('\u6682\u65e0\u5386\u53f2K\u7ebf\u6570\u636e'), fake.collectText(historyEmptyTree));

const overseasHistoryTree = renderComponent(internals.IntradayChart, {
  chart: { bars: longHistoryBars, prevClose: null, loading: false, error: null },
  mode: 'day', onMode: () => {}, t: ZN, overseas: true
});
const overseasHistoryText = fake.collectText(overseasHistoryTree);
check('overseas chart offers daily/weekly/monthly candles',
  ['\u65e5K', '\u5468K', '\u6708K'].every((label) => overseasHistoryText.includes(label)), overseasHistoryText.slice(0, 200));
check('overseas chart hides the A-share intraday modes',
  !overseasHistoryText.includes('\u5206\u65f6') && !overseasHistoryText.includes('1\u5206') && !overseasHistoryText.includes('5\u5206'),
  overseasHistoryText.slice(0, 200));
equal('overseas chart has exactly three mode buttons', fake.countClass(overseasHistoryTree, 'ast-ch-mode'), 3);

check('view guard rejects a series of another period', (() => {
  const intra = { key: '1.600519', mode: 'intraday', bars: [1], prevClose: 1, ts: 1, error: null, loading: false };
  const view = internals.intradayViewFor(intra, '1.600519', 'day');
  return view.bars.length === 0 && view.loading === true && view.mode === 'day';
})());
check('view guard accepts a matching period', (() => {
  const daily = { key: '1.600519', mode: 'day', bars: [1], prevClose: null, ts: 1, error: null, loading: false };
  return internals.intradayViewFor(daily, '1.600519', 'day') === daily;
})());





// A normal day keeps the previous-close reference line.
const normalRange = renderComponent(internals.IntradayChart, {
  chart: { bars: intraday.bars, prevClose: 1457.7, loading: false, error: null },
  mode: '1', onMode: () => {}, t: ZN
});
let normalLines = 0;
const walkNormal = (node) => {
  if (node === null || node === undefined) return;
  if (node.tag === 'line') normalLines += 1;
  if (node.children !== undefined) for (const child of node.children) walkNormal(child);
};
walkNormal(fake.findClass(normalRange, 'ast-ch-svg'));
equal('normal day keeps the prev-close line', normalLines, intraday.bars.length + 1);
check('normal day axis includes the gap reference', fake.collectText(normalRange).includes('1457.70'), fake.collectText(normalRange).slice(0, 200));

// A 5m view over the same flat day stays flat too.
const sealedFive = renderComponent(internals.IntradayChart, {
  chart: { bars: sealedBars, prevClose: 3.37, loading: false, error: null }, mode: '5', onMode: () => {}, t: ZN
});
check('5m view of a flat day still flat', fake.collectText(sealedFive).includes('\u4e00\u5b57'), fake.collectText(sealedFive).slice(0, 120));


const toggleRowTree = fake.render(function ToggleRow() {
  return internals.panelRow(renderQuotes[0], ZN, { expanded: false, onToggle: () => {} });
}, {}).tree;
const toggleRow = fake.findClass(toggleRowTree, 'ast-row');
check('row is a toggle button', toggleRow.props.role === 'button' && toggleRow.props.tabIndex === 0);
check('row exposes aria-expanded', toggleRow.props['aria-expanded'] === 'false');
check('row has a click handler', typeof toggleRow.props.onClick === 'function');
check('row has a keyboard handler', typeof toggleRow.props.onKeyDown === 'function');
check('row shows a caret', fake.countClass(toggleRowTree, 'ast-row-caret') === 1);
const expandedRowTree = fake.render(function ExpandedRow() {
  return internals.panelRow(renderQuotes[0], ZN, { expanded: true, onToggle: () => {} });
}, {}).tree;
const expandedRow = fake.findClass(expandedRowTree, 'ast-row');
check('expanded row flagged', expandedRow.props['data-expanded'] === 'true' && expandedRow.props['aria-expanded'] === 'true');
const plainRowTree = fake.render(function PlainRow() {
  return internals.panelRow(renderQuotes[0], ZN, {});
}, {}).tree;
const plainRow = fake.findClass(plainRowTree, 'ast-row');
check('plain row is not a button', plainRow.props.role === undefined && plainRow.props.onClick === undefined);

console.log('\n[sector column]');
const board = {
  up: [{ code: 'BK1518', name: '\u79cd\u5b50', pct: 5.71 }, { code: 'BK1296', name: '\u89c6\u9891\u5a92\u4f53', pct: 4.91 }],
  down: [{ code: 'BK1550', name: '\u8d38\u6613', pct: -0.24 }, { code: 'BK1401', name: '\u94f6\u884c', pct: -1.23 }],
  ts: Date.now(),
  error: null,
  loading: false
};
const sectorTree = renderComponent(internals.SectorColumn, { board, t: ZN });
const sectorText = fake.collectText(sectorTree);
check('sector column title', sectorText.includes('\u884c\u4e1a\u6307\u6570'), sectorText.slice(0, 120));
check('sector column group labels', sectorText.includes('\u9886\u6da8') && sectorText.includes('\u9886\u8dcc'), sectorText.slice(0, 200));
check('sector column rows', sectorText.includes('\u79cd\u5b50') && sectorText.includes('+5.71%') && sectorText.includes('-1.23%'), sectorText.slice(0, 300));
equal('sector column row count', fake.countClass(sectorTree, 'ast-sector'), 4);

const sectorLoadingTree = renderComponent(internals.SectorColumn, {
  board: { up: [], down: [], ts: 0, error: null, loading: true }, t: ZN
});
check('sector column loading state', fake.collectText(sectorLoadingTree).includes('\u52a0\u8f7d\u677f\u5757'), fake.collectText(sectorLoadingTree));

const sectorErrorTree = renderComponent(internals.SectorColumn, {
  board: { up: [], down: [], ts: 0, error: 'boom', loading: false }, t: ZN
});
check('sector column error state', fake.collectText(sectorErrorTree).includes('\u677f\u5757\u83b7\u53d6\u5931\u8d25'), fake.collectText(sectorErrorTree));

check('industry rows keep the compact change-only layout',
  !sectorText.includes('\u6210\u4ea4\u91cf') && !sectorText.includes('\u4e3b\u529b'), sectorText.slice(0, 200));

async function sectorFetchTest() {
  requests.length = 0;
  fetchImpl = async (url) => {
    requests.push(url);
    if (String(url).includes('stockTicker/sectors')) {
      return { ok: true, status: 200, json: async () => ({ ok: true, payload: SECTOR_PAYLOAD }) };
    }
    return { ok: true, status: 200, json: async () => SECTOR_PAYLOAD };
  };
  const up = await internals.requestSectors('up', undefined);
  equal('sectors prefer the host route', String(requests[0]).split('?')[0], 'api/stockTicker/sectors');
  equal('sectors host payload parsed', internals.readSectors(up).length, 3);

  requests.length = 0;
  fetchImpl = async (url) => {
    requests.push(url);
    if (String(url).includes('stockTicker/sectors')) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => SECTOR_PAYLOAD };
  };
  const down = await internals.requestSectors('down', undefined);
  check('sectors fall back to eastmoney', String(requests[1]).startsWith('https://push2.eastmoney.com/api/qt/clist/get'), requests[1]);
  check('sector fallback keeps the plus', String(requests[1]).includes('fs=m:90+t:2'));
  equal('sectors fallback payload parsed', internals.readSectors(down).length, 3);
}

async function previewFeedTest() {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  fetchImpl = async (url) => {
    requests.push(url);
    return { ok: true, status: 200, json: async () => ({ ok: true, payload: PAYLOAD }) };
  };
  const settings = internals.createSettingsStore();
  settings.set({ enabled: true, codes: ['600519'] });
  const preview = internals.createPreviewStore();
  const feed = internals.createQuoteFeed(settings, preview);
  const unsubscribe = feed.subscribe(() => {});
  await wait(30);
  equal('monitored feed starts alone', feed.getState().quotes.map((quote) => quote.key), ['sh600519']);
  equal('no previews initially', feed.getState().previews.length, 0);

  requests.length = 0;
  preview.add('000001');
  await wait(40);
  const state = feed.getState();
  equal('preview polled together, still split', state.quotes.map((quote) => quote.key), ['sh600519']);
  equal('preview separated from monitored', state.previews.map((quote) => quote.key), ['sz000001']);
  check('preview secid reached the request', decodeURIComponent(String(requests[0])).includes('0.000001'), requests[0]);

  preview.remove('000001');
  await wait(40);
  equal('preview removal clears it', feed.getState().previews.length, 0);
  unsubscribe();
}

//#region switching rows (mini React with persistent hooks)
/**
 * A very small React with persistent hook state and re-render-on-setState, used
 * to drive the real Ticker through hover -> click -> chart fetch.
 */
function createMiniReact() {
  const hookStore = new Map();
  let dirty = false;
  let effects = [];
  let owner = null;
  let cursor = 0;

  const slot = () => {
    let list = hookStore.get(owner);
    if (list === undefined) {
      list = [];
      hookStore.set(owner, list);
    }
    const index = cursor++;
    if (list[index] === undefined) list[index] = {};
    return list[index];
  };
  const depsChanged = (a, b) => !Array.isArray(a) || !Array.isArray(b)
    || a.length !== b.length || a.some((value, index) => !Object.is(value, b[index]));

  function useState(initial) {
    const cell = slot();
    if (!('value' in cell)) cell.value = typeof initial === 'function' ? initial() : initial;
    return [cell.value, (next) => {
      const value = typeof next === 'function' ? next(cell.value) : next;
      if (Object.is(value, cell.value)) return;
      cell.value = value;
      dirty = true;
    }];
  }
  function useEffect(fn, deps) {
    const cell = slot();
    if ('deps' in cell && !depsChanged(cell.deps, deps)) return;
    cell.deps = deps;
    cell.pending = fn;
    effects.push(cell);
  }
  function useRef(initial) {
    const cell = slot();
    if (!('current' in cell)) cell.current = initial;
    return cell;
  }
  function useMemo(fn, deps) {
    const cell = slot();
    if (!('deps' in cell) || depsChanged(cell.deps, deps)) {
      cell.memo = fn();
      cell.deps = deps;
    }
    return cell.memo;
  }
  function useCallback(fn, deps) {
    return useMemo(() => fn, deps);
  }

  function createElement(type, props, ...children) {
    const flat = [];
    const push = (value) => {
      if (Array.isArray(value)) value.forEach(push);
      else flat.push(value);
    };
    children.forEach(push);
    return { type, props: props || {}, children: flat };
  }

  function walk(node) {
    if (node === null || node === undefined || node === false || node === true) return null;
    if (typeof node === 'string' || typeof node === 'number') return { text: String(node) };
    if (Array.isArray(node)) return { children: node.map(walk).filter((child) => child !== null) };
    if (typeof node.type === 'function') {
      const previousOwner = owner;
      const previousCursor = cursor;
      owner = node.type;
      cursor = 0;
      const output = walk(node.type(node.props));
      owner = previousOwner;
      cursor = previousCursor;
      return output;
    }
    return { tag: node.type, props: node.props, children: node.children.map(walk).filter((child) => child !== null) };
  }

  function flush() {
    const pending = effects;
    effects = [];
    for (const cell of pending) {
      if (typeof cell.cleanup === 'function') cell.cleanup();
      cell.cleanup = cell.pending();
      cell.pending = null;
    }
  }

  function textOf(tree) {
    const out = [];
    const visit = (node) => {
      if (node === null || node === undefined) return;
      if (node.text !== undefined) {
        out.push(node.text);
        return;
      }
      if (node.children !== undefined) for (const child of node.children) visit(child);
    };
    visit(tree);
    return out.join('');
  }

  function byClass(tree, name) {
    const found = [];
    const visit = (node) => {
      if (node === null || node === undefined) return;
      if (node.tag !== undefined) {
        const className = typeof node.props.className === 'string' ? node.props.className : '';
        if (className.split(/\s+/).includes(name)) found.push(node);
        for (const child of node.children) visit(child);
        return;
      }
      if (node.children !== undefined) for (const child of node.children) visit(child);
    };
    visit(tree);
    return found;
  }

  async function settle(component, props) {
    let tree = null;
    for (let pass = 0; pass < 40; pass += 1) {
      dirty = false;
      effects = [];
      tree = walk(createElement(component, props));
      flush();
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (!dirty) return tree;
    }
    return tree;
  }

  return {
    React: { createElement, useState, useEffect, useRef, useMemo, useCallback },
    settle,
    textOf,
    byClass,
    dispose() {
      for (const list of hookStore.values()) {
        for (const cell of list) {
          if (cell !== null && typeof cell === 'object' && typeof cell.cleanup === 'function') {
            cell.cleanup();
            cell.cleanup = null;
          }
        }
      }
      hookStore.clear();
    }
  };
}
//#endregion

console.log('\n[switching rows updates the chart]');
equal('view guard drops a stale snapshot', (() => {
  const stale = { key: '1.600519', bars: [{ time: '09:31' }], prevClose: 1457.7, ts: 1, error: null, loading: false };
  const view = internals.intradayViewFor(stale, '0.000001');
  return view.bars.length === 0 && view.loading === true && view.key === '0.000001';
})(), true);
check('view guard passes the matching snapshot', (() => {
  const fresh = { key: '1.600519', bars: [1], prevClose: 1, ts: 1, error: null, loading: false };
  return internals.intradayViewFor(fresh, '1.600519') === fresh;
})());

const mini = createMiniReact();
const miniRequire = (name) => {
  if (name === 'react') return mini.React;
  throw new Error('unexpected require: ' + name);
};
const miniSource = SOURCE.replace("return {\n      inject: ['slots', 'locale'],\n      apply: apply\n    };", EXPOSE);
const miniWindow = { __ModuleLoader__: { load(spec) { miniWindow.spec = spec; } } };
const miniRun = new Function(
  'window', 'document', 'localStorage', 'fetch', 'ResizeObserver', 'AbortController', 'console',
  miniSource
);
miniRun(miniWindow, documentStub, localStorageStub, (url, options) => fetchImpl(url, options), undefined, AbortController, console);
const miniPlugin = miniWindow.spec.factory(miniRequire);
const miniInternals = miniPlugin.__test;

/** Candles keyed by secid so a wrong secid is visible in the rendered axis. */
const klineFor = (secid) => {
  if (secid === '1.600519') {
    return { rc: 0, data: { name: '贵州茅台', preKPrice: 1457.7, klines: [
      '2026-11-18 09:31,1450.00,1444.72,1450.00,1440.03,1740,251714209.00',
      '2026-11-18 09:32,1445.77,1447.10,1448.55,1445.77,370,53540170.00'
    ] } };
  }
  return { rc: 0, data: { name: '平安银行', preKPrice: 11.64, klines: [
    '2026-11-18 09:31,11.70,11.90,11.92,11.68,1200,1428000.00',
    '2026-11-18 09:32,11.90,11.88,11.91,11.86,800,950000.00'
  ] } };
};

/** Daily/weekly/monthly payloads keyed by secid and period. */
const historyFor = (secid, period) => {
  const base = secid === '1.600519' ? 1400 : 10;
  const stepSize = secid === '1.600519' ? 5 : 0.1;
  const count = period === 'month' ? 24 : 30;
  const pad = (value) => String(value).padStart(2, '0');
  const lines = [];
  for (let i = 0; i < count; i += 1) {
    let date;
    if (period === 'month') {
      date = (2024 + Math.floor(i / 12)) + '-' + pad((i % 12) + 1) + '-28';
    } else {
      const dateValue = new Date(Date.UTC(2026, 0, 5) + i * (period === 'week' ? 7 : 1) * 86400000);
      date = dateValue.getUTCFullYear() + '-' + pad(dateValue.getUTCMonth() + 1) + '-' + pad(dateValue.getUTCDate());
    }
    const close = base + stepSize * i;
    const open = close - stepSize * 0.5;
    const high = close + stepSize * 0.8;
    const low = open - stepSize * 0.6;
    const volume = 1000 + i * 10;
    lines.push([date, open.toFixed(2), close.toFixed(2), high.toFixed(2), low.toFixed(2), String(volume), String(volume * close * 100)].join(','));
  }
  return {
    rc: 0,
    data: {
      code: secid === '1.600519' ? '600519' : '000001',
      market: secid === '1.600519' ? 1 : 0,
      name: secid === '1.600519' ? '贵州茅台' : '平安银行',
      klines: lines
    }
  };
};

async function switchTest() {
  // Any request the real component makes is answered locally.
  fetchImpl = async (url) => {
    requests.push(url);
    const text = String(url);
    if (text.includes('history')) {
      const secidMatch = /secid=([^&]+)/.exec(text);
      const periodMatch = /period=(\w+)/.exec(text);
      const payload = historyFor(secidMatch === null ? '' : decodeURIComponent(secidMatch[1]), periodMatch === null ? 'day' : periodMatch[1]);
      if (text.includes('stockTicker')) {
        return { ok: true, status: 200, json: async () => ({ ok: true, payload }) };
      }
      return { ok: true, status: 200, json: async () => payload };
    }
    if (text.includes('kline') || text.includes('push2his')) {
      const match = /secid=([^&]+)/.exec(text);
      const secid = match === null ? '' : decodeURIComponent(match[1]);
      const kltMatch = /klt=(\d+)/.exec(text);
      if (kltMatch !== null && kltMatch[1] !== '1') {
        const payload = historyFor(secid, kltMatch[1] === '102' ? 'week' : kltMatch[1] === '103' ? 'month' : 'day');
        if (text.includes('stockTicker')) {
          return { ok: true, status: 200, json: async () => ({ ok: true, payload }) };
        }
        return { ok: true, status: 200, json: async () => payload };
      }
      if (text.includes('stockTicker')) {
        return { ok: true, status: 200, json: async () => ({ ok: true, payload: klineFor(secid) }) };
      }
      return { ok: true, status: 200, json: async () => klineFor(secid) };
    }
    if (text.includes('sectors')) {
      return { ok: true, status: 200, json: async () => ({ ok: true, payload: { data: { diff: [] } } }) };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, payload: PAYLOAD }) };
  };

  const settings = miniInternals.createSettingsStore();
  settings.set({ enabled: true, codes: ['600519', '000001'] });
  const preview = miniInternals.createPreviewStore();
  const feed = miniInternals.createQuoteFeed(settings, preview);
  const props = {
    store: settings,
    feed: feed,
    previewStore: preview,
    ctx: { locale: { bind: () => (key, vars) => ZN(key, vars) } }
  };

  let tree = await mini.settle(miniInternals.Ticker, props);
  const hud = mini.byClass(tree, 'ast-hud')[0];
  check('HUD owns the hover handlers', hud !== null
    && typeof hud.props.onMouseEnter === 'function'
    && typeof hud.props.onMouseLeave === 'function');
  check('pill no longer owns hover', typeof mini.byClass(tree, 'ast-pill')[0].props.onMouseEnter === 'undefined');

  hud.props.onMouseEnter();
  tree = await mini.settle(miniInternals.Ticker, props);

  const rows = mini.byClass(tree, 'ast-row');
  equal('two rows rendered', rows.length, 2);
  const rowFor = (name) => rows.find((row) => mini.textOf(row).includes(name));
  const firstRow = rowFor('\u8d35\u5dde\u8305\u53f0');
  const secondRow = rowFor('\u5e73\u5b89\u94f6\u884c');
  check('both rows found', firstRow !== undefined && secondRow !== undefined);

  firstRow.props.onClick();
  tree = await mini.settle(miniInternals.Ticker, props);
  let chartText = mini.textOf(mini.byClass(tree, 'ast-chart')[0]);
  check('first click renders the first stock axis', chartText.includes('1472.28'), chartText.slice(0, 200));

  // Switch the chart period through the real buttons: day, week, month, back.
  const clickMode = async (label) => {
    const button = mini.byClass(tree, 'ast-ch-mode').find((node) => mini.textOf(node) === label);
    check('mode button ' + label + ' exists', button !== undefined);
    if (button === undefined) return;
    requests.length = 0;
    button.props.onClick();
    tree = await mini.settle(miniInternals.Ticker, props);
    chartText = mini.textOf(mini.byClass(tree, 'ast-chart')[0]);
  };
  await clickMode('日K');
  check('day kline requested for the open stock', requests.some((url) => String(url).includes('history') && String(url).includes('secid=1.600519') && String(url).includes('period=day')), requests.slice(0, 3));
  check('day kline rendered with MA legend', chartText.includes('K线 · 前复权') && chartText.includes('MA5'), chartText.slice(0, 180));
  check('day kline active on the button', mini.byClass(tree, 'ast-ch-mode').find((node) => mini.textOf(node) === '日K').props['data-active'] === 'true');
  await clickMode('周K');
  check('week kline requested', requests.some((url) => String(url).includes('period=week')), requests.slice(0, 3));
  check('week kline rendered', chartText.includes('K线 · 前复权') && chartText.includes('MA20'), chartText.slice(0, 200));
  await clickMode('月K');
  check('month kline requested', requests.some((url) => String(url).includes('period=month')), requests.slice(0, 3));
  await clickMode('分时');
  check('back to intraday keeps the first stock', chartText.includes('1472.28'), chartText.slice(0, 200));

  // The regression: clicking the other row in the panel must switch the chart.
  rowFor('\u5e73\u5b89\u94f6\u884c').props.onClick();
  tree = await mini.settle(miniInternals.Ticker, props);
  const charts = mini.byClass(tree, 'ast-chart');
  equal('exactly one chart is open', charts.length, 1);
  chartText = mini.textOf(charts[0]);
  check('chart switched to the second stock', chartText.includes('11.93') && chartText.includes('11.35'), chartText.slice(0, 240));
  check('chart no longer shows the first stock', !chartText.includes('1472.28'), chartText.slice(0, 240));
  const chartRow = mini.byClass(tree, 'ast-row-block').find((block) => block.props['data-expanded'] === 'true');
  check('the expanded block is the second stock', mini.textOf(chartRow).includes('\u5e73\u5b89\u94f6\u884c'));

  // Clicking the same row again closes it.
  rowFor('\u5e73\u5b89\u94f6\u884c').props.onClick();
  tree = await mini.settle(miniInternals.Ticker, props);
  equal('second click closes the chart', mini.byClass(tree, 'ast-chart').length, 0);

  mini.dispose();
}

async function overseasTest() {
  console.log('\n[overseas right-hand panel live flow]');
  const localMini = createMiniReact();
  const localWindow = { __ModuleLoader__: { load(spec) { localWindow.spec = spec; } } };
  const localRun = new Function(
    'window', 'document', 'localStorage', 'fetch', 'ResizeObserver', 'AbortController', 'console',
    miniSource
  );
  localRun(localWindow, documentStub, localStorageStub, (url, options) => fetchImpl(url, options), undefined, AbortController, console);
  const localPlugin = localWindow.spec.factory((name) => {
    if (name === 'react') return localMini.React;
    throw new Error('unexpected require: ' + name);
  });
  const local = localPlugin.__test;

  requests.length = 0;
  fetchImpl = async (url) => {
    requests.push(url);
    const text = String(url);
    const decoded = decodeURIComponent(text);
    if (text.includes('stockTicker/flow') || text.includes('fflow')) {
      return { ok: true, status: 200, json: async () => ({ ok: true, payload: MARKET_FLOW_PAYLOAD }) };
    }
    if (text.includes('stockTicker/sectors')) {
      return { ok: true, status: 200, json: async () => ({ ok: true, payload: SECTOR_PAYLOAD }) };
    }
    if (text.includes('history')) {
      const secidMatch = /secid=([^&]+)/.exec(text);
      const periodMatch = /period=(\w+)/.exec(text);
      const payload = historyFor(secidMatch === null ? '' : decodeURIComponent(secidMatch[1]), periodMatch === null ? 'day' : periodMatch[1]);
      if (text.includes('stockTicker')) return { ok: true, status: 200, json: async () => ({ ok: true, payload }) };
      return { ok: true, status: 200, json: async () => payload };
    }
    if (text.includes('kline') || text.includes('push2his')) {
      return { ok: true, status: 200, json: async () => ({ rc: 0, data: { klines: [] } }) };
    }
    if (decoded.includes('1.000001') && decoded.includes('0.399001')) {
      return { ok: true, status: 200, json: async () => ({ ok: true, payload: MARKET_QUOTES_PAYLOAD }) };
    }
    if (/103\.NQ00Y/.test(decoded)) {
      const diff = OVERSEAS_PAYLOAD.data.diff.concat(FUTURES_PAYLOAD.data.diff);
      return { ok: true, status: 200, json: async () => ({ ok: true, payload: { rc: 0, data: { total: diff.length, diff } } }) };
    }
    if (/100\.[A-Z0-9]/.test(decoded)) {
      return { ok: true, status: 200, json: async () => ({ ok: true, payload: OVERSEAS_PAYLOAD }) };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, payload: PAYLOAD }) };
  };

  const settings = local.createSettingsStore();
  settings.set({ enabled: true, codes: ['600519'], overseas: ['usDJIA', 'usNQ00Y', 'jpN225', 'krKS11'] });
  const preview = local.createPreviewStore();
  const feed = local.createQuoteFeed(settings, preview);
  const props = {
    store: settings,
    feed: feed,
    previewStore: preview,
    ctx: { locale: { bind: () => (key, vars) => ZN(key, vars) } }
  };

  let tree = await localMini.settle(local.Ticker, props);
  let rows = localMini.byClass(tree, 'ast-row');
  equal('watch list keeps one A-share row', rows.length, 1);
  check('watch-list row is not an overseas index', rows.length === 1 && !localMini.textOf(rows[0]).includes('\u9053\u743c\u65af'));
  check('watch-list row has no per-stock flow strip', rows.length === 1 && !localMini.textOf(rows[0]).includes('\u4e3b\u529b'));

  localMini.byClass(tree, 'ast-hud')[0].props.onMouseEnter();
  tree = await localMini.settle(local.Ticker, props);
  equal('watch list still has one A-share row after hover', localMini.byClass(tree, 'ast-row').length, 1);
  check('hover requests today\'s whole-market flow', requests.some((url) => String(url).includes('stockTicker/flow')), requests.slice(0, 12));
  check('hover requests both benchmark indices for turnover', requests.some((url) => decodeURIComponent(String(url)).includes('1.000001')
    && decodeURIComponent(String(url)).includes('0.399001')), requests.slice(0, 12));
  check('hover requests the selected overseas indices and futures', requests.some((url) => decodeURIComponent(String(url)).includes('stockTicker/quotes')
    && decodeURIComponent(String(url)).includes('100.DJIA') && decodeURIComponent(String(url)).includes('100.N225')
    && decodeURIComponent(String(url)).includes('103.NQ00Y')), requests.slice(0, 12));
  const side = localMini.byClass(tree, 'ast-side');
  equal('right-hand side column exists', side.length, 1);
  const sideText = side.length === 1 ? localMini.textOf(side[0]) : '';
  check('right-hand column orders market, overseas indices then industry boards',
    sideText.includes('A\u80a1\u5927\u76d8') && sideText.includes('\u5916\u56f4\u6307\u6807') && sideText.includes('\u884c\u4e1a\u6307\u6570')
      && sideText.indexOf('A\u80a1\u5927\u76d8') < sideText.indexOf('\u5916\u56f4\u6307\u6807')
      && sideText.indexOf('\u5916\u56f4\u6307\u6807') < sideText.indexOf('\u884c\u4e1a\u6307\u6570'), sideText.slice(0, 260));
  check('right-hand column shows whole A-share turnover', sideText.includes('\u6210\u4ea4\u91cf')
    && sideText.includes('4.00\u4ebf') && sideText.includes('\u6210\u4ea4\u989d') && sideText.includes('5817.61\u4ebf'), sideText.slice(0, 500));
  check('right-hand column shows whole-market fund-flow split',
    ['\u8d44\u91d1\u6d41\u5411', '\u4e3b\u529b', '\u8d85\u5927\u5355\u00b7\u673a\u6784', '\u5927\u5355\u00b7\u5927\u6237', '\u4e2d\u5355\u00b7\u4e2d\u6237', '\u5c0f\u5355\u00b7\u6563\u6237']
      .every((label) => sideText.includes(label))
      && sideText.includes('+21.39\u4ebf') && sideText.includes('+15.94\u4ebf') && sideText.includes('+5.45\u4ebf')
      && sideText.includes('-7.61\u4ebf') && sideText.includes('-13.84\u4ebf'), sideText.slice(0, 900));
  const marketPanel = localMini.byClass(tree, 'ast-market-panel');
  equal('whole-market summary is its own top block', marketPanel.length, 1);
  const osRows = localMini.byClass(tree, 'ast-os-row');
  equal('four selected overseas rows render in the side column', osRows.length, 4);
  check('overseas rows use live names and prices',
    ['\u9053\u743c\u65af', '\u65e5\u7ecf225', '\u97e9\u56fdKOSPI'].every((name) => sideText.includes(name)) && sideText.includes('47916.42') && sideText.includes('+0.43%'),
    sideText.slice(0, 500));
  check('Nasdaq futures row uses live market 103 data', sideText.includes('\u7eb3\u6307\u671f\u8d27')
    && sideText.includes('27380.00') && sideText.includes('-1.04%'), sideText.slice(0, 700));
  check('overseas rows show today volume', sideText.includes('\u6210\u4ea4\u91cf 7.35\u4ebf') && sideText.includes('\u6210\u4ea4\u91cf --'), sideText.slice(0, 600));
  check('overseas block states order-flow data unavailable', sideText.includes('\u5916\u56f4\u6307\u6570\u6682\u4e0d\u63d0\u4f9b\u6563\u6237/\u673a\u6784\u5206\u5355\u8d44\u91d1\u6570\u636e'), sideText.slice(800, 1400));
  const sectorRows = localMini.byClass(tree, 'ast-sector');
  check('industry rows keep the compact change-only layout',
    sectorRows.length >= 1 && !localMini.textOf(sectorRows[0]).includes('\u6210\u4ea4\u91cf') && !localMini.textOf(sectorRows[0]).includes('\u4e3b\u529b'),
    sectorRows.length > 0 ? localMini.textOf(sectorRows[0]).slice(0, 260) : '');
  check('foreign rows never trigger overseas chart fetches',
    !requests.some((url) => String(url).includes('100.DJIA') && (String(url).includes('history') || String(url).includes('kline'))),
    requests.slice(0, 12));

  let settingsTreeAgain = await localMini.settle(local.SettingsSection, props);
  const taiwan = localMini.byClass(settingsTreeAgain, 'ast-os-chip').find((node) => localMini.textOf(node).includes('\u53f0\u6e7e\u52a0\u6743'));
  check('settings shows an unselected overseas toggle', taiwan !== undefined);
  if (taiwan !== undefined) {
    taiwan.props.onClick();
    check('settings toggle adds the index to the panel selection',
      settings.get().overseas.includes('twTWII') && !settings.get().codes.includes('twTWII'), settings.get().overseas);
    settingsTreeAgain = await localMini.settle(local.SettingsSection, props);
    const selectedTaiwan = localMini.byClass(settingsTreeAgain, 'ast-os-chip').find((node) => localMini.textOf(node).includes('\u53f0\u6e7e\u52a0\u6743'));
    check('settings toggle shows selected state', selectedTaiwan !== undefined && selectedTaiwan.props['data-active'] === 'true');
  }
  localMini.dispose();
}

Promise.resolve(feedTest())
  .then(() => sectorFetchTest())
  .then(() => previewFeedTest())
  .then(() => switchTest())
  .then(() => overseasTest())
  .then(() => {
    console.log('\n[result] ' + (failures === 0 ? 'all checks passed' : failures + ' check(s) failed'));
    if (failures !== 0) process.exit(1);
  });
