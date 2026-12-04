# FirstStep Finance v6.2 — active source map

See README.md for setup, California cost assumptions, privacy, source rules, public previews, and permanent deployment.

- server.mjs: Node HTTP server, static public files, official rate endpoints, consented CDTFA lookup. Address API has a 4 KB request limit, same-origin checks, fixed upstream host, six concurrent requests and 60 requests/minute across this instance. No address/IP log or address cache.
- scripts/buyer.html + public/california-view.mjs + public/planning-view.mjs: page templates; node scripts/build.mjs generates public/index.html.
- public/buyer.js, buyer.css: three-step new/used/refinance interface, quote metadata, calculations, tools, CSV, learning dialogs.
- public/california-experience.mjs, california-model.mjs, california.css: scope/channel checks, California receipt, tax confirmation, per-category cost state, frozen quote notebook.
- public/buyer-model.mjs, auto-model.mjs, calculator.mjs, decision-math.mjs, income-context.mjs, rate-impact.mjs: reusable numerical and reference logic.
- public/current-reference.mjs, current-auto-rates.json; lib/rate-feed.mjs; scripts/update-rates.mjs: Navy Federal direct-channel term-specific purchase/refinance checks.
- lib/ca-services.mjs, public/ca-lender-reference.json; scripts/update-ca-lender.mjs: official CDTFA address lookup and daily Golden 1 direct-channel contextual minima.
- public/auto-guides.mjs: short beginner explanations with primary-source links.
- public/vehicle-fields.mjs, vehicle-options.mjs, search-select.mjs, vehicle-catalog.json; lib/vehicle-catalog.mjs; scripts/update-vehicles.mjs: searchable U.S. vehicle directory and exact-entry dropdown fallbacks.
- public/assets/firststep-car-hero.jpg, auto-favicon.svg: active visual assets.
- test/*.test.mjs: numerical, feed, UI contract, catalog, and California tests; run npm test.
- Dockerfile, .dockerignore, render.yaml: optional permanent hosting configuration.

The release ZIP excludes obsolete design variants, local screenshots, helper executables, private browser drafts, and temporary preview logs. Neither quote checks nor address lookups create a database of visitors. No accuracy claim can be inferred from the empty notebook.

- public/monthly-car-budget.mjs, planning-view.mjs, planning.css: all-in monthly budget, itemized running costs, annual-to-monthly reserve, optional extra principal, and compact post-comparison tool panels.
- test/monthly-car-budget.test.mjs and test/rate-impact.test.mjs: monthly cash reconciliation, missing values, fee non-duplication, extra principal, and 1–5 point what-ifs.

- public/buyer-refresh.css: readable helper text, visible APR selection, summary cards, prominent budget entry, and print layout.
- public/comparison-report.mjs and test/comparison-report.test.mjs: safe printable/PDF report, source dates, quote escaping, fee distinctions, and address/budget exclusion.


- public/contact-settings.mjs, public/contact.mjs, test/contact.test.mjs: owner-confirmed email, static mailto link, public-address copying, pending setup handling, and generic draft privacy checks.


Version 6.3 government-fee helper: public/california-government-fees.mjs contains the dated 58-county passenger-vehicle components and smog/plate/paperwork rules; public/california-government-view.mjs supplies the progressive UI in section 3. public/california-model.mjs includes those optional components once, outside the sales-tax base. test/california-government-fees.test.mjs checks county sunset/district ranges, smog ages, EV/diesel exclusions, overrides, and tax separation. Daily APR files and schedule are unchanged.

Version 6.4 address autofill: public/california-address-context.mjs normalizes matched counties/ZIPs and contains the dated DMV smog guidance; public/california-address-autofill.mjs manages automatic vs manual choices, stale clearing and category drafts. lib/ca-services.mjs returns the matched ZIP from the existing consented CDTFA request. test/california-address-context.test.mjs covers source rules, boundaries, manual overrides, clearing and Catalina evidence. No new address provider, storage, or APR workflow change.

Version 6.5 rate evidence: public/rate-evidence.mjs centralizes CFPB/Federal Reserve/NCUA guidance, lender publication links and source descriptions. public/auto-model.mjs contains the manually reviewed Q3 2026 Experian loan-rate snapshot. scripts/build.mjs injects the evidence panel. Buyer/report source labels distinguish loan-rate averages from advertised APR. Quote-check APR gaps require method daily plus rateMeasure apr. test/rate-evidence.test.mjs checks the original report values, rate measure through calculations, and APR-gap eligibility. Daily rate snapshots and workflows are unchanged.
