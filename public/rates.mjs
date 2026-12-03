// A verified snapshot, not a live feed. Update values AND dates from the linked primary sources.
export const RATE_SNAPSHOT = {
  verifiedOn: '2026-11-03',
  mortgage: {
    source: 'Freddie Mac PMMS',
    url: 'https://www.freddiemac.com/pmms',
    observationDate: '2026-10-29',
    period: 'Week ending October 29, 2026',
    kind: 'interest rate',
    rates: { 180: 6.60, 360: 7.24 },
    scope: 'U.S. conventional, conforming, single-family home purchase applications. Not a refinance, FHA, VA, jumbo, or individual lender quote.'
  },
  auto: {
    source: 'Federal Reserve G.19',
    url: 'https://www.federalreserve.gov/releases/g19/20261007/',
    seriesUrl: 'https://fred.stlouisfed.org/series/RIFLPBCIANM60NM',
    observationDate: '2026-08-01',
    publishedOn: '2026-10-07',
    period: 'August 2026 · released October 7, 2026',
    kind: 'APR',
    rates: { 60: 7.54, 72: 7.17 },
    scope: 'Commercial banks’ most common new-car APRs. Not used-car or refinance rates. Published with a lag; not a rate available today.'
  }
};

export function benchmarkFor(type, months) {
  const source = type === 'home' ? RATE_SNAPSHOT.mortgage : RATE_SNAPSHOT.auto;
  const rate = source.rates[months];
  if (rate === undefined) throw new RangeError('No verified benchmark for that term. Enter a lender quote.');
  return { ...source, rate, months };
}

export function snapshotAgeDays(isoDate) {
  const days = (Date.parse(isoDate) - Date.parse(RATE_SNAPSHOT.verifiedOn)) / 86400000;
  return Math.max(0, Math.floor(days));
}
