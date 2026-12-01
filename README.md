# Game Tax Calculator

Exact in-game **market-tax**, **gold-to-USD**, **gold-farming**, and **streamer income-tax** (federal + all 50 US states) calculations for the biggest MMO and live-service economies. No build step — a single vanilla-JavaScript file that runs in the browser and in Node.

Live site: **[gametax.online](https://gametax.online/)** — a free calculator for WoW, EVE Online, FFXIV, Guild Wars 2, Albion Online, and Old School RuneScape.

## Why exact math matters

Most "gold to dollar" and "how much do I lose to tax" answers online are rough guesses or hard-coded for a single game. This engine encodes the *actual* fee structures, verified against official docs and wikis (Nov 2026):

| Game | Market tax / fees |
|------|-------------------|
| **WoW** | 5% auction-house cut (15% on neutral AH) |
| **EVE Online** | 7.5% sales tax → 3.37% with Accounting V, plus 3% → 1% broker fee with Broker Relations |
| **FFXIV** | 5% market-board tax |
| **Guild Wars 2** | 5% listing fee **up front** + 10% exchange fee = 15% total |
| **Albion Online** | 8% sales tax (4% with premium) + 2.5% order fee |
| **OSRS** | 1% Grand Exchange tax, capped at 5M gp |

It also models the **official currency bridge** (WoW Token, PLEX, Bond) to convert in-game gold into real USD, and a full **US self-employment + income tax** estimator for streamers and content creators (2026 brackets, 15.3% SE tax, QBI deduction) — plus **state income tax for all 50 states + DC**, with exact 2026 brackets for California (13.3% top rate) and New York.

## API

```js
const tax = require('./tax-engine.js');

// WoW: sell an item for 100g
tax.sellTaxCalc('wow', 100);
// -> { gross: 100, salesTax: 5, net: 95, effRate: 5 }

// EVE: sell 100M ISK with maxed broker skill
tax.sellTaxCalc('eve', 100000000, { brokerSkill: 5 });

// GW2: listing fee is paid up front, exchange fee on sale
tax.sellTaxCalc('gw2', 10);   // 0.5 listing + 1.0 exchange = 8.5 net

// Reverse: what price do I list to net exactly 95g after WoW tax?
tax.sellPriceForNet('wow', 95);   // -> { price: 100 }

// Gold -> USD via the official bridge (OSRS Bond: $9.99 ≈ 11.2M gp)
tax.goldToUsd('osrs', 10000000);  // -> { usd: 8.92, ratePerMillion: 0.89 }

// Gold farming hourly wage
tax.farmingCalc('osrs', 2000000); // -> { hourlyUsd, monthlyUsd, ... }

// Streamer income tax (US federal, 2026)
tax.creatorTax(80000, 'single');  // -> { totalTax: 16647, takeHome: 63353, ... }

// State income tax (California, exact 2026 brackets)
tax.stateTaxCalc('CA', 80000, 'single');   // -> { tax: 3467, rate: 4.33, ... }

// Federal + state combined
tax.combinedTax(80000, 'single', 'CA');    // -> { federal: 16647, state: 3467, total: 20115, ... }
```

## Data

- `GAME_TAX` — per-game fee structures.
- `BRIDGE_RATES` — official cash↔gold bridge reference rates (floating; override per call).
- `TAX_2026` — US federal income brackets + standard deduction.
- `SE_2026` / `QBI_2026` — self-employment and QBI deduction parameters.
- `STATE_TAX` — state income tax for all 50 states + DC (no-tax states, flat states, exact CA/NY brackets, effective-rate approximations for the rest).

Tax figures are snapshots and should be treated as estimates. Always confirm against the current in-game rules and a licensed tax professional.

## License

[MIT](./LICENSE)
