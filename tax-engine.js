/*
 * GameTax Engine
 * Exact in-game market-tax, currency-conversion, gold-farming, and
 * creator income-tax calculations. No build step, plain ES5-ish JS.
 *
 * Tax figures verified against official docs / wikis (Nov 2026).
 */

/* ------------------------------------------------------------------ */
/* 1. GAME MARKET TAX DATA                                            */
/* ------------------------------------------------------------------ */

var GAME_TAX = {
  'wow': {
    name: 'World of Warcraft',
    short: 'WoW',
    currency: 'gold',
    currencyCode: 'g',
    salesTax: 5,          // auction house cut (%)
    neutralTax: 15,       // neutral AH cut (%)
    listingFee: 0,        // deposit is % of vendor price, not sale price
    officialMedium: 'WoW Token',
    mediumNote: 'The WoW Token is the only official gold\u2194cash bridge. ~$20 buys a token that sells for gold on the AH.'
  },
  'eve': {
    name: 'EVE Online',
    short: 'EVE',
    currency: 'ISK',
    currencyCode: 'ISK',
    salesTax: 7.5,        // sales tax, drops to 3.37% with Accounting V
    salesTaxMin: 3.37,
    brokerFee: 3,         // broker fee, drops to 1% with Broker Relations V + standing
    brokerFeeMin: 1,
    listingFee: 0,
    officialMedium: 'PLEX',
    mediumNote: 'PLEX is EVE\'s official currency bridge; it is bought with cash and sold on the market for ISK.'
  },
  'ff14': {
    name: 'Final Fantasy XIV',
    short: 'FFXIV',
    currency: 'gil',
    currencyCode: 'gil',
    salesTax: 5,          // market board tax (%)
    listingFee: 0,
    officialMedium: 'None',
    mediumNote: 'FFXIV has no official gil\u2194cash exchange; the market board simply keeps 5% of every sale.'
  },
  'gw2': {
    name: 'Guild Wars 2',
    short: 'GW2',
    currency: 'gold',
    currencyCode: 'g',
    salesTax: 10,         // exchange fee when the item sells (%)
    listingFee: 5,        // listing fee paid up front (%)
    officialMedium: 'Gems',
    mediumNote: 'Gems can be bought with cash and traded for gold on the exchange, acting as an official bridge.'
  },
  'albion': {
    name: 'Albion Online',
    short: 'Albion',
    currency: 'silver',
    currencyCode: 's',
    salesTax: 8,          // sales tax without premium (%)
    premiumTax: 4,        // sales tax with premium (%)
    listingFee: 2.5,      // order setup fee (%)
    officialMedium: 'None',
    mediumNote: 'Albion has no official silver\u2194cash exchange; premium halves the sales tax from 8% to 4%.'
  },
  'osrs': {
    name: 'Old School RuneScape',
    short: 'OSRS',
    currency: 'gold',
    currencyCode: 'gp',
    salesTax: 1,          // Grand Exchange tax (%), capped at 5M gp
    taxCap: 5000000,
    listingFee: 0,
    officialMedium: 'Bond',
    mediumNote: 'An OSRS Bond costs $9.99 and sells on the Grand Exchange for gold \u2014 the official gold\u2194cash bridge.'
  }
};

/* Default official-bridge reference rates (floating; user can override).
   Values are mid-market snapshots, Nov 2026. */
var BRIDGE_RATES = {
  'wow':  { cash: 20,     gold: 322000,   unit: 'gold' },   // ~$20 per WoW Token (US)
  'eve':  { cash: 19.99,  gold: 5100000,  unit: 'ISK' },     // ~$19.99 per PLEX
  'ff14': { cash: 0,      gold: 0,        unit: 'gil' },
  'gw2':  { cash: 0,      gold: 0,        unit: 'gold' },
  'albion':{ cash: 0,     gold: 0,        unit: 'silver' },
  'osrs': { cash: 9.99,   gold: 11200000, unit: 'gp' }       // ~$9.99 per Bond
};

/* ------------------------------------------------------------------ */
/* 2. HELPERS                                                          */
/* ------------------------------------------------------------------ */

function fmt(n, decimals) {
  decimals = (decimals === undefined) ? 2 : decimals;
  if (isNaN(n) || n === Infinity || n === -Infinity) return '0';
  // thousands separator, fixed decimals, strip trailing zeros where sensible
  return n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function fmtInt(n) {
  return Math.round(n).toLocaleString('en-US');
}

function money(n) {
  return '$' + fmt(n, 2);
}

function pct(n) {
  return fmt(n, 2) + '%';
}

/* ------------------------------------------------------------------ */
/* 3. AUCTION / MARKET TAX CALCULATOR                                  */
/* ------------------------------------------------------------------ */

/*
 * sellTaxCalc(gameKey, price, opts)
 * opts: { neutral: bool (WoW), premium: bool (Albion), brokerSkill: 0-5 (EVE) }
 * returns object with gross, fees, net, and breakdown lines.
 */
function sellTaxCalc(gameKey, price, opts) {
  opts = opts || {};
  var g = GAME_TAX[gameKey];
  if (!g || isNaN(price) || price < 0) return null;

  var listingRate = g.listingFee || 0;
  var salesRate = g.salesTax || 0;
  var taxCap = g.taxCap || Infinity;

  // WoW neutral AH
  if (gameKey === 'wow' && opts.neutral) salesRate = g.neutralTax;
  // Albion premium halves sales tax
  if (gameKey === 'albion' && opts.premium) salesRate = g.premiumTax;
  // EVE broker fee scales down with Broker Relations skill
  var brokerRate = 0;
  if (gameKey === 'eve') {
    var lvl = Math.max(0, Math.min(5, (opts.brokerSkill || 0)));
    brokerRate = Math.max(g.brokerFeeMin, g.brokerFee - 0.3 * lvl);
  }

  var listingFee = price * listingRate / 100;
  var salesTax = price * salesRate / 100;
  if (salesTax > taxCap) salesTax = taxCap;         // OSRS cap
  var brokerFee = price * brokerRate / 100;

  var totalFees = listingFee + salesTax + brokerFee;
  var net = price - totalFees;

  return {
    gross: price,
    listingRate: listingRate,
    listingFee: listingFee,
    salesRate: salesRate,
    salesTax: salesTax,
    brokerRate: brokerRate,
    brokerFee: brokerFee,
    totalFees: totalFees,
    net: net,
    effRate: price > 0 ? (totalFees / price * 100) : 0
  };
}

/* Reverse: price needed to net a target amount. */
function sellPriceForNet(gameKey, netTarget, opts) {
  opts = opts || {};
  var g = GAME_TAX[gameKey];
  if (!g || isNaN(netTarget) || netTarget < 0) return null;

  var listingRate = g.listingFee || 0;
  var salesRate = g.salesTax || 0;
  var brokerRate = 0;
  if (gameKey === 'wow' && opts.neutral) salesRate = g.neutralTax;
  if (gameKey === 'albion' && opts.premium) salesRate = g.premiumTax;
  if (gameKey === 'eve') {
    var lvl = Math.max(0, Math.min(5, (opts.brokerSkill || 0)));
    brokerRate = Math.max(g.brokerFeeMin, g.brokerFee - 0.3 * lvl);
  }

  var totalRate = listingRate + salesRate + brokerRate;
  if (totalRate >= 100) return null;

  // price - price*totalRate/100 = netTarget  =>  price = netTarget / (1 - totalRate/100)
  var price = netTarget / (1 - totalRate / 100);
  // OSRS cap complicates the inverse; return raw and note it
  return { price: price, totalRate: totalRate, capped: !!(g.taxCap && g.taxCap < Infinity) };
}

/* ------------------------------------------------------------------ */
/* 4. CURRENCY -> USD CONVERTER                                        */
/* ------------------------------------------------------------------ */

/*
 * goldToUsd(gameKey, goldAmount, opts)
 * opts: { bridgeCash, bridgeGold } — override the reference rate.
 * Returns value in USD via the official bridge.
 */
function goldToUsd(gameKey, goldAmount, opts) {
  opts = opts || {};
  var b = BRIDGE_RATES[gameKey];
  if (!b || !b.cash || !b.gold || isNaN(goldAmount) || goldAmount < 0) return null;

  var cash = opts.bridgeCash != null ? opts.bridgeCash : b.cash;
  var gold = opts.bridgeGold != null ? opts.bridgeGold : b.gold;
  if (!cash || !gold) return null;

  var usd = goldAmount * cash / gold;
  return {
    goldAmount: goldAmount,
    usd: usd,
    ratePerMillion: cash / gold * 1000000
  };
}

/* ------------------------------------------------------------------ */
/* 5. GOLD-FARMING HOURLY CALCULATOR                                   */
/* ------------------------------------------------------------------ */

/*
 * farmingCalc(gameKey, goldPerHour, opts) -> hourly/daily/monthly USD
 */
function farmingCalc(gameKey, goldPerHour, opts) {
  var conv = goldToUsd(gameKey, goldPerHour, opts);
  if (!conv) return null;
  return {
    goldPerHour: goldPerHour,
    hourlyUsd: conv.usd,
    dailyUsd: conv.usd * 8,        // 8-hour day
    weeklyUsd: conv.usd * 40,      // 40-hour week
    monthlyUsd: conv.usd * 40 * 4.33,
    ratePerMillion: conv.ratePerMillion
  };
}

/* ------------------------------------------------------------------ */
/* 6. CREATOR / STREAMER INCOME TAX (US Federal, 2026)                 */
/* ------------------------------------------------------------------ */

var TAX_2026 = {
  single: {
    standardDeduction: 16100,
    brackets: [
      [0, 12400, 0.10],
      [12400, 50400, 0.12],
      [50400, 105700, 0.22],
      [105700, 201775, 0.24],
      [201775, 256225, 0.32],
      [256225, 640600, 0.35],
      [640600, Infinity, 0.37]
    ]
  },
  mfj: {
    standardDeduction: 32200,
    brackets: [
      [0, 24800, 0.10],
      [24800, 100800, 0.12],
      [100800, 211400, 0.22],
      [211400, 403550, 0.24],
      [403550, 512450, 0.32],
      [512450, 768700, 0.35],
      [768700, Infinity, 0.37]
    ]
  }
};

var SE_2026 = {
  ssRate: 0.124,          // Social Security
  ssCap: 184500,          // 2026 wage base
  medicareRate: 0.029,
  additionalMedicareRate: 0.009,
  additionalMedicareSingle: 200000,
  additionalMedicareMfj: 250000,
  adjustment: 0.9235      // 92.35% of net earnings
};

// Qualified Business Income (QBI) deduction: 20% of business income,
// phased out for high earners / specified service businesses.
var QBI_2026 = {
  enabled: true,
  rate: 0.20,
  phaseStartSingle: 201750,   // taxable income where phase-out begins (approx)
  phaseStartMfj: 403900,
  phaseRangeSingle: 50000,
  phaseRangeMfj: 100000
};

function progressiveTax(taxable, brackets) {
  var tax = 0, prev = 0, marginal = 0;
  for (var i = 0; i < brackets.length; i++) {
    var b = brackets[i];
    if (taxable > b[0]) {
      var top = Math.min(taxable, b[1]);
      tax += (top - b[0]) * b[2];
      marginal = b[2];
      prev = b[1];
    }
  }
  return { tax: tax, marginal: marginal };
}

/*
 * creatorTax(netProfit, status)
 * status: 'single' | 'mfj'
 * Returns full federal estimate: SE tax + income tax + additional medicare.
 */
function creatorTax(netProfit, status) {
  status = (status === 'mfj') ? 'mfj' : 'single';
  var t = TAX_2026[status];
  if (isNaN(netProfit) || netProfit < 0) return null;
  if (netProfit === 0) {
    return { net: 0, seTax: 0, incomeTax: 0, totalTax: 0, takeHome: 0, effectiveRate: 0, marginal: 0, quarterly: 0, breakdown: [] };
  }

  // Self-employment tax
  var seBase = netProfit * SE_2026.adjustment;
  var ssTaxable = Math.min(seBase, SE_2026.ssCap);
  var ssTax = ssTaxable * SE_2026.ssRate;
  var medicareTax = seBase * SE_2026.medicareRate;

  var addMedThreshold = (status === 'mfj') ? SE_2026.additionalMedicareMfj : SE_2026.additionalMedicareSingle;
  var addMed = 0;
  if (netProfit > addMedThreshold) {
    addMed = (netProfit - addMedThreshold) * SE_2026.additionalMedicareRate;
  }

  var seTax = ssTax + medicareTax + addMed;

  // Income tax: taxable = net - half SE tax - standard deduction - QBI
  var halfSe = seTax / 2;
  var taxableBeforeQbi = netProfit - halfSe - t.standardDeduction;
  if (taxableBeforeQbi < 0) taxableBeforeQbi = 0;

  var qbi = 0;
  if (QBI_2026.enabled) {
    var phaseStart = (status === 'mfj') ? QBI_2026.phaseStartMfj : QBI_2026.phaseStartSingle;
    var phaseRange = (status === 'mfj') ? QBI_2026.phaseRangeMfj : QBI_2026.phaseRangeSingle;
    var rawQbi = Math.min(netProfit, taxableBeforeQbi) * QBI_2026.rate;
    if (taxableBeforeQbi <= phaseStart) {
      qbi = rawQbi;
    } else {
      // simple linear phase-out over the range
      var over = taxableBeforeQbi - phaseStart;
      var scale = Math.max(0, 1 - over / phaseRange);
      qbi = rawQbi * scale;
    }
  }
  var taxable = taxableBeforeQbi - qbi;
  if (taxable < 0) taxable = 0;
  var inc = progressiveTax(taxable, t.brackets);

  var totalTax = seTax + inc.tax;
  var takeHome = netProfit - totalTax;

  var breakdown = [
    { label: 'Social Security (12.4% up to $' + fmtInt(SE_2026.ssCap) + ')', amount: ssTax },
    { label: 'Medicare (2.9%)', amount: medicareTax },
    { label: 'Federal income tax', amount: inc.tax }
  ];
  if (qbi > 0) {
    breakdown.push({ label: 'QBI deduction applied (\u2212' + money(qbi) + ' from taxable income)', amount: 0 });
  }
  if (addMed > 0) {
    breakdown.push({ label: 'Additional Medicare (0.9%)', amount: addMed });
  }

  return {
    net: netProfit,
    seTax: seTax,
    incomeTax: inc.tax,
    qbi: qbi,
    totalTax: totalTax,
    takeHome: takeHome,
    effectiveRate: netProfit > 0 ? (totalTax / netProfit * 100) : 0,
    marginal: inc.marginal * 100,
    quarterly: totalTax / 4,
    breakdown: breakdown
  };
}

/* ------------------------------------------------------------------ */
/* 6b. STATE INCOME TAX (2026, US)                                     */
/* ------------------------------------------------------------------ */
/*
 * State tax data. Three model tiers:
 *   - 9 no-income-tax states -> flat 0
 *   - CA and NY -> exact 2026 brackets (highest-tax, most-searched states)
 *   - flat-tax states -> official 2026 flat rate
 *   - other progressive states -> effective-rate approximation at $100k
 *     (clearly labelled "estimate" in the UI; not tax advice)
 */

var STATE_TAX = {
  // --- No individual income tax ---
  'TX': { name: 'Texas',          flat: 0 },
  'FL': { name: 'Florida',        flat: 0 },
  'NV': { name: 'Nevada',         flat: 0 },
  'WA': { name: 'Washington',     flat: 0 },
  'TN': { name: 'Tennessee',      flat: 0 },
  'SD': { name: 'South Dakota',   flat: 0 },
  'NH': { name: 'New Hampshire',  flat: 0 },
  'AK': { name: 'Alaska',         flat: 0 },
  'WY': { name: 'Wyoming',        flat: 0 },

  // --- Exact brackets (single; MFJ thresholds ~= 2x single) ---
  'CA': {
    name: 'California', stdSingle: 5540, stdMfj: 11080,
    brackets: [
      [1, 10756], [2, 25499], [4, 40245], [6, 55866], [8, 70606],
      [9.3, 360659], [10.3, 432787], [11.3, 721314], [12.3, Infinity]
    ],
    surcharge: { rate: 1, over: 1000000 }
  },
  'NY': {
    name: 'New York', stdSingle: 8000, stdMfj: 16050,
    brackets: [
      [4, 8500], [4.5, 11700], [5.25, 13900], [5.9, 80650],
      [6.45, 215400], [6.65, 1077550], [6.85, 5000000],
      [9.65, 25000000], [10.9, Infinity]
    ]
  },

  // --- Flat-tax states (official 2026 rate) ---
  'IL': { name: 'Illinois',       flat: 4.95 },
  'PA': { name: 'Pennsylvania',   flat: 3.07 },
  'CO': { name: 'Colorado',       flat: 4.4 },
  'MI': { name: 'Michigan',       flat: 4.25 },
  'NC': { name: 'North Carolina', flat: 3.99 },
  'GA': { name: 'Georgia',        flat: 4.99 },
  'AZ': { name: 'Arizona',        flat: 2.5 },
  'IN': { name: 'Indiana',        flat: 2.95 },
  'UT': { name: 'Utah',           flat: 4.45 },
  'KY': { name: 'Kentucky',       flat: 3.5 },
  'MA': { name: 'Massachusetts',  flat: 5 },
  'ID': { name: 'Idaho',          flat: 5.3 },
  'LA': { name: 'Louisiana',      flat: 3 },
  'MS': { name: 'Mississippi',    flat: 4 },
  'OH': { name: 'Ohio',           flat: 2.75 },

  // --- Progressive states (effective-rate approx at $100k) ---
  'HI': { name: 'Hawaii',         effRate: 6.07 },
  'DC': { name: 'Washington D.C.', effRate: 5.53 },
  'NJ': { name: 'New Jersey',     effRate: 4.18 },
  'OR': { name: 'Oregon',         effRate: 8.18 },
  'MN': { name: 'Minnesota',      effRate: 5.28 },
  'VT': { name: 'Vermont',        effRate: 4.14 },
  'WI': { name: 'Wisconsin',      effRate: 4.43 },
  'ME': { name: 'Maine',          effRate: 5.65 },
  'CT': { name: 'Connecticut',    effRate: 4.75 },
  'DE': { name: 'Delaware',       effRate: 5.37 },
  'MD': { name: 'Maryland',       effRate: 4.39 },
  'RI': { name: 'Rhode Island',   effRate: 3.15 },
  'NM': { name: 'New Mexico',     effRate: 3.57 },
  'VA': { name: 'Virginia',       effRate: 4.94 },
  'MT': { name: 'Montana',        effRate: 4.29 },
  'KS': { name: 'Kansas',         effRate: 4.78 },
  'SC': { name: 'South Carolina', effRate: 3.81 },
  'AL': { name: 'Alabama',        effRate: 4.74 },
  'MO': { name: 'Missouri',       effRate: 3.76 },
  'WV': { name: 'West Virginia',  effRate: 3.69 },
  'NE': { name: 'Nebraska',       effRate: 3.85 },
  'OK': { name: 'Oklahoma',       effRate: 3.95 },
  'IA': { name: 'Iowa',           effRate: 3.19 },
  'AR': { name: 'Arkansas',       effRate: 3.24 },
  'ND': { name: 'North Dakota',   effRate: 0.69 }
};

/* Sorted state list for <select> dropdowns. */
var STATE_ORDER = [
  'CA','NY','TX','FL','WA','NV','NJ','IL','PA','OR','MN','MA','CO','MI','NC',
  'GA','AZ','IN','UT','VA','HI','MD','CT','DE','WI','VT','ME','RI','NM','MT',
  'KS','SC','AL','MO','WV','NE','OK','IA','AR','KY','ID','LA','MS','OH','ND',
  'TN','SD','NH','AK','WY','DC'
];

/*
 * stateTaxCalc(stateKey, netProfit, status)
 * Returns { state, stateKey, tax, taxable, rate, method }.
 * method: 'none' | 'flat' | 'brackets' | 'effective'
 */
function stateTaxCalc(stateKey, netProfit, status) {
  var st = STATE_TAX[stateKey];
  if (!st || isNaN(netProfit) || netProfit < 0) return null;
  var isMfj = (status === 'mfj');

  if (st.flat !== undefined) {
    var tax = netProfit * st.flat / 100;
    return { state: st.name, stateKey: stateKey, tax: tax, taxable: netProfit, rate: st.flat, method: (st.flat === 0 ? 'none' : 'flat') };
  }

  if (st.brackets) {
    var std = isMfj ? (st.stdMfj || st.stdSingle * 2) : st.stdSingle;
    var taxable = netProfit - std;
    if (taxable < 0) taxable = 0;
    var t = 0, prev = 0;
    for (var i = 0; i < st.brackets.length; i++) {
      var b = st.brackets[i];
      var rate = b[0];
      var top = isMfj ? b[1] * 2 : b[1];
      if (top === Infinity) {
        if (taxable > prev) t += (taxable - prev) * rate / 100;
        break;
      }
      if (taxable > prev) {
        var slice = Math.min(taxable, top) - prev;
        if (slice > 0) t += slice * rate / 100;
      }
      prev = top;
    }
    if (st.surcharge && taxable > st.surcharge.over) {
      t += (taxable - st.surcharge.over) * st.surcharge.rate / 100;
    }
    var eff = netProfit > 0 ? (t / netProfit * 100) : 0;
    return { state: st.name, stateKey: stateKey, tax: t, taxable: taxable, rate: eff, method: 'brackets' };
  }

  if (st.effRate !== undefined) {
    var tax2 = netProfit * st.effRate / 100;
    return { state: st.name, stateKey: stateKey, tax: tax2, taxable: netProfit, rate: st.effRate, method: 'effective' };
  }

  return null;
}

/* Federal + state combined estimate. */
function combinedTax(netProfit, status, stateKey) {
  var fed = creatorTax(netProfit, status);
  var st = stateKey ? stateTaxCalc(stateKey, netProfit, status) : null;
  var stateTax = st ? st.tax : 0;
  var total = fed.totalTax + stateTax;
  return {
    net: netProfit,
    federal: fed.totalTax,
    state: stateTax,
    total: total,
    takeHome: netProfit - total,
    effectiveRate: netProfit > 0 ? (total / netProfit * 100) : 0,
    federalDetail: fed,
    stateDetail: st
  };
}

/* ------------------------------------------------------------------ */
/* 7. EXPOSE (for node checks + browser)                               */
/* ------------------------------------------------------------------ */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    GAME_TAX: GAME_TAX, BRIDGE_RATES: BRIDGE_RATES, TAX_2026: TAX_2026,
    STATE_TAX: STATE_TAX, STATE_ORDER: STATE_ORDER,
    sellTaxCalc: sellTaxCalc, sellPriceForNet: sellPriceForNet,
    goldToUsd: goldToUsd, farmingCalc: farmingCalc, creatorTax: creatorTax,
    stateTaxCalc: stateTaxCalc, combinedTax: combinedTax,
    fmt: fmt, money: money, pct: pct, fmtInt: fmtInt
  };
}
