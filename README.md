# FirstStep Finance — California car loans

## Historical averages restored and all source checks in version 6.11

Historical credit-score average is a visible comparison choice again, beside the bank example and optional credit-union tables. It links to Experian’s original PDF with the report quarter, score model, validation date, and latest release-check date separately labeled. It is a reported national average loan rate, not a fee-inclusive APR, California underwriting schedule, personal quote or government-set price. The selected average is held constant across loan lengths. Used-purchase data remains an explicit refinance proxy. Unknown/no-credit histories do not get a fabricated personal score or rate. Previously saved historical comparisons restore their original numbers and source dates without being switched to the bank option.

The existing cloud job checks Bank of America, Navy Federal purchase/refinance, Golden 1, the SCCCU FICO/term table, and Experian releases at 8:17 and 9:47 a.m. Pacific. Historical data changes only after a new quarterly report passes the importer’s validation. Real source/effective dates remain distinct from check dates. Failed checks keep the previous verified data/date and show the need for review. The job now commits only seven named public data/status JSON files; repository token permissions and schedule are unchanged. The SCCCU service accepts a validated, current-Pacific-day repository fallback when its direct source fails. The Navy Federal parser accepts the current Loan Type heading as well as Loan Term, while still requiring the exact term bands, new/used row labels, valid APRs and source effective date. No visitor input is submitted to rate sources.



## Bank examples without credit-union membership in version 6.10

The primary rate choice now uses Bank of America’s official California purchase advertisement, with no Rewards discount. Its public product endpoint is requested with state=CA and validated against its product ID, response status, new/used APR fields, and the 60-month/excellent-credit/discount disclosures on the official rate page. No numeric FICO cutoff is fabricated. The original page and current live feed can differ; prices come from the validated live feed. The feed supplies no product effective date, so asOf remains null. The last successful check date is separate. Published vehicle guidance is reviewed December 6, 2026 and linked directly to the bank FAQ.

The bank publishes a 60-month example. Other supported loan lengths keep the same APR strictly as labeled term illustrations, not invented bank term prices. Purchases below the published minimum and vehicles outside known age/mileage limits do not receive that reference. Refinancing requires written offers or a separately verified refinance source; the purchase advertisement is not repurposed. These are educational partial checks, not personalized pricing or credit approval. A parallel Capital One Auto Navigator checklist links its own published vehicle/amount/dealer rules and explains that personal pricing requires prequalification. A bank login may be required even though credit-union membership is not. Calculator inputs are not submitted to either bank.

Historical credit averages are removed from the comparison rate picker and kept in collapsed optional Learning center context. The Experian importer and its original data periods remain active. Previously saved comparisons retain original source data and math; an old historical selection prompts recalculation under a current available option. SCCCU and Navy Federal stay under an optional, explicitly membership-required credit-union group. The bank is the default for new purchase estimates; dealer and bank-refinance paths direct customers to written offers.

GET /api/bank-auto-rates checks bank prices once per successful Pacific day, retries after an hour on failure, preserves actual timestamps, and rejects snapshots older than seven days. The existing twice-daily GitHub job adds only bank-auto-rates.json to its explicit public-data commit list; token permissions and schedule are unchanged. Its server fallback accepts only current-day validated repository data. Browser checks run on load, hourly and on focus. Saved bank comparisons recompute from validated original inputs and original bank snapshots; fresh changed prices request recalculation rather than silently repricing the saved loan.



## Lender-specific purchase planning in version 6.9

The optional “Refine with a lender’s published rules” card adds an official Santa Cruz Community Credit Union purchase-rate reference: https://scccu.org/services/rates/. It uses the visitor’s self-reported FICO, 48/60/72-month term, vehicle model year and mileage, separate MSRP/retail-KBB valuation, and confirmed membership eligibility. Only the lender’s published used-vehicle age/mileage adjustments and an explicitly selected automatic-repayment discount change the table APR. Borrowing-to-value limits and the 72-month minimum borrowing amount must fit. Unknown scores, VantageScore-only entries, no-credit programs, unsupported terms, ineligible membership, refinance, and dealer-channel pricing do not get fabricated lender-tier APRs. The reference is a direct-lender alternative a customer can compare with a dealer offer, not an inferred dealer buy rate or a credit approval. It is not an offer to every California resident.

GET /api/lender-tier-rates checks the official HTML table through the running server, at most once per Pacific calendar day after success, with hourly retry after failure. Concurrent visitors share one refresh. The parser checks all six FICO boundaries, APR cells, financing limits and the exact mapped age/mileage, minimum-amount, valuation, and repayment-discount rules. Changed rules, unreadable rows or unusual rate jumps retain the prior verified snapshot and report review needed. Source check dates are distinct from effective dates; no auto-specific effective date is invented. Data older than seven days cannot drive the refined reference. Run `npm run update-tier-rates` for an explicit official-source refresh. This new server-side check is separate from the existing GitHub workflow for Navy Federal, Golden 1 and Experian.

The new factors and original validated source table can be saved only in the existing browser-controlled local copy. They are not sent with the public-source check. Restoring a comparison preserves its original rates and amounts; new data prompts recalculation. Reports identify the matched lender, FICO tier, term, and source date. Unknown lender fees remain unknown; payments using a published APR are approximate. There is no claim of measured personalized accuracy. The out-the-door estimator, tax lookup, DMV formulas, dealer-fee inputs, and purchase total are unchanged.

Government guidance comes from CFPB, Federal Reserve and NCUA links in the source panel. The specific new prices come from the lender’s official publication; those government sites do not set or endorse this lender’s rate or reveal a dealer’s private buy rate.

Version 6.11.0 is an educational planning website for California residents and California-registered vehicles: new cars, used cars, and refinancing. It is not a lender, broker, approval service, or verified personalized pricing engine. The service-area question is a self-reported scope check; it does not verify residence or confer regulatory authorization.

## Device-only saved numbers in version 6.8

Remember my numbers is on by default, with visible browser-only saving status and an opt-out. The versioned firststep-finance.device-numbers.v1 localStorage key stores an explicit allowlist of loan/budget fields, per-category drafts, final estimated purchase total/date, and the inputs/public reference data for the last comparison. The results are recomputed from validated original inputs and original source dates on restore; stored payment totals or HTML are never trusted. Fresh APR and Experian checks continue separately. An unchanged lender check timestamp does not change pricing; a changed rate/report flags the saved comparison for review rather than silently repricing it.

Street address, city, ZIP, lookup consent/confirmation, raw CDTFA responses, detailed fee receipts and quote-check notebook records are excluded. A restored final purchase estimate is labeled as saved and not rechecked; editing purchase-cost inputs requires a new estimate. Browser storage exceptions, quota failures, malformed data and unsupported versions fail safely with visible status. Saving uses no new network endpoint, cookie, analytics or remote storage.

Turning remembering off deletes the saved copy and remembers only that preference. Clear saved numbers confirms the action, removes only FirstStep's numbers key and resets its forms; it leaves unrelated browser data and downloaded reports alone. Clearing propagates to other open FirstStep tabs. Concurrent tabs do not silently replace an open calculation with another tab's saved copy. Browser/profile copies are separate; browser site-data clearing or private browsing can remove saved numbers.

## Separate pages in version 6.7

The existing domain now serves three addresses: / for the landing page with Learning center, Contact and FAQ together; /compare for the loan form and comparison; and /payment-tools for the three planning calculators. The server serves generated HTML for direct visits and refreshes, including trailing-slash and .html forms. Old /#compare and /#payment-tools links resolve to their new addresses.

Internal navigation changes the URL and visible page without destroying the calculator. Comparisons, category drafts, written-offer notes, purchase-cost receipts, budget inputs, and tool selections stay in the same tab's memory. Browser Back and Forward use that same state. No financial data is copied into history state, URLs, cookies, sessionStorage, or a server-side customer record. Version 6.8 adds the separately controlled browser-only saved copy described above, so refreshes and new visits can restore it. Page titles, visible headings and current navigation update, with focus returned to the page heading. Learning center and Contact links share the home page. External source links retain their normal behavior.

The daily APR / Experian workflow and source services are unchanged. The build generates all three HTML pages from scripts/buyer.html, and the shared page-routes.mjs defines the allowed routes. Unknown paths remain 404 responses. No account, storage service, or new permission is required.

## Payment tools and privacy

The top navigation now links to a separate Payment tools section. Higher-rate illustrations, extra principal payments, and the full monthly car budget live together there, outside the comparison form/table. They use the last valid comparison; an empty or changed comparison shows a clear return-to-comparison prompt and disables stale tool actions. The three calculators share the same existing amortization and budget models. A visible disclosure before data entry explains that calculator inputs are only used for loan/purchase and budget estimates, are saved only in this browser when remembering is enabled, are not sold or sent to lenders, and are not used for marketing. The optional CDTFA address lookup is explained separately. The detailed privacy guide is available from that notice and the footer.

## Automatic Experian report updates in version 6.6

The existing cloud workflow checks Experian's official report landing page twice daily at 8:17 and 9:47 a.m. Pacific, alongside the separate daily lender checks. GitHub schedules may be delayed. The report's displayed quarter determines the one official PDF URL downloaded; no search snippets or third-party rates are imported. The initial verified report remains Q3 2026.

The importer confirms a completed quarter, PDF identity, VantageScore 4.0 ranges and all twelve loan-rate figures. Experian currently embeds its tables as images. The chart reader requires two matching Tesseract readings per rate cell, exact two-decimal percentages, rate confidence of at least 80, correct segment/year/series labels, page provenance, ordered tiers and bounded quarterly changes. A changed layout, methodology, revised same-quarter PDF, missing quarter, unusual jump or failed download stops replacement and records review-needed status. This is conservative validation, not a guarantee that automated extraction is infallible. The pinned PDF/image libraries and Tesseract.js 7.0.0 / core 7.0.0 run only in the cloud importer, not in the website server or browser. The English model SHA-256 is checked before recognition so local and cloud extraction use the same model.

Only five public data/status JSON files are committed by the existing job; its token permissions are unchanged. The Experian snapshot includes a PDF SHA-256, original validation timestamp and source pages. Unchanged checks update only check status, never the original validation date. The website server reads validated repository data every 15 minutes and on demand after that interval, so future data releases need no Render redeploy. Browser checks run on load, hourly and when returning to the tab. A new quarter invalidates existing credit-based calculations for recalculation; saved comparisons and frozen quote notes keep their original report period. Learning guides and source links follow the accepted report. The check date and report quarter are displayed separately.

Failures retain the last validated report and show review-needed, overdue or unavailable status. The cloud job reports failure for attention without preventing independent lender snapshots from being saved. A manual workflow option re-extracts the current PDF to exercise the full chart reader. Run locally with Python, tesseract.js@7.0.0 and tesseract.js-core@7.0.0 installed: node scripts/update-experian-rates.mjs --verify-current. Python packages are listed in scripts/experian-requirements.txt; set EXPERIAN_PYTHON if needed. Run calculation/importer tests with node --test test/*.test.mjs.

## Rate evidence in version 6.5

The credit-score input and both planning-rate cards now link to government guidance from the Consumer Financial Protection Bureau (CFPB). A collapsed Sources & government guidance panel and a matching learning-center guide distinguish industry statistics, lender advertisements, and government-published market context. Federal Reserve G.19 and NCUA national comparison pages are linked as broader context, with no claim that they supply the calculator’s credit-tier prices or a lender’s advertised minimum. NCUA attributes its comparison data to S&P Global Market Intelligence. Government guidance does not endorse the website or guarantee a quote.

The industry snapshot is updated to Experian’s original State of the Automotive Finance Market Q3 2026 report: risk tiers / VantageScore 4.0 on p. 3, all-score averages on p. 33, and credit-segment loan rates on p. 46. The publisher’s announcement is dated December 3, 2026; the report was reviewed December 4. All-score new / used rates are 6.36% / 11.16%; the five new / used pairs, from highest score group to lowest, are 4.37 / 6.36, 6.20 / 8.85, 9.87 / 13.95, 13.69 / 19.04, and 16.31 / 21.54. These are reported average loan rates, not fee-inclusive APR quotes. UI, PDF and CSV rate types reflect that distinction. Quote checks retain payment gaps but compute APR-gap statistics only for an explicitly identified daily advertised-APR reference. Purchase averages remain labeled proxies for refinance planning; no FICO conversion or personalized price adjustment is invented.

Daily Navy Federal and Golden 1 checks, their source/effective dates, failure handling and GitHub schedule are unchanged. Historical industry data and government guidance retain their own period/review dates and are not restamped by the daily APR job. Government links are centralized in public/rate-evidence.mjs. The bundled Q3 fallback in public/auto-model.mjs is replaced at runtime only by a validated public/experian-credit-rates.json snapshot.

## Address autofill in version 6.4

The existing consented CDTFA lookup now fills the county and suggests a smog-program area after a high-confidence California address match. County names are normalized against the 58-county list. The ZIP comes from the matched address, including ZIP+4 normalization, rather than from the typed ZIP alone. Multiple tax jurisdictions remain separate; no county/area is filled until the customer chooses the applicable result. Customers review the suggestions with the address confirmation, can change either field manually, and can explicitly reapply the address suggestions. Address edits clear previous location choices, failed/stale matches clear automatic values, and category drafts retain their own manual overrides. An exact county fee or full DMV total continues to replace its modeled component.

Smog guidance combines the current published DMV county list with the six partial-county ZIP lists in DMV Appendix 1C (517 entries after expanding its published ranges). The appendix itself is revised November 2011; its original date is disclosed and never presented as a current vehicle-record check. Unlisted ZIPs in partial counties stay unknown rather than being declared exempt. Non-biennial suggestions for the other 18 counties are explicitly described as based on absence from the biennial lists and still require review. Los Angeles / 90704 has the specific DMV-listed Catalina exception; its fee treatment requires matching address context and is removed when that context is cleared or changed. Area guidance does not determine an individual vehicle’s smog requirement.

Only the existing address/city/ZIP request goes to CDTFA. County and smog suggestions are derived in the browser using bundled DMV guidance; no address is sent to a second provider. Neither addresses nor autofill state are persisted or added to exports. Daily APR sources, snapshots and schedules are unchanged.

Sources: [DMV smog county guidance](https://www.dmv.ca.gov/portal/vehicle-registration/smog-inspections/) and [DMV partial-county ZIPs and Catalina exception](https://www.dmv.ca.gov/portal/handbook/vehicle-industry-registration-procedures-manual-2/appendix-1c-partial-biennial-smog-counties-zip-codes/), reviewed December 4, 2026.

## Government fee estimates in version 6.3

Section 3 now estimates additional government costs using county, powertrain, model year, smog-program area, and plate choice. All 58 California counties have curated non-commercial passenger-vehicle components from DMV Appendix 1A, reviewed December 4, 2026. District differences and unclear or expired program sunsets remain visible ranges; their upper end is a planning allowance, not a verified assessment. Ended programs and the indefinitely suspended Glenn AVA program are excluded. County fees are not charged again for a used transfer with current registration. Entering an exact county total replaces only that component. An official DMV total still replaces every modeled DMV line.

Smog calculations use calendar year minus model year plus one: qualifying gas/hybrid annual abatement is $20 through six model years and $25 at seven/eight years in biennial areas; the qualifying young used-transfer fee is $8. Unknown smog areas produce a $0-to-applicable-fee allowance. Diesel and electric vehicles do not receive gas abatement fees. Used inspection cases can explicitly add the $8.25 certificate once; inspection labor remains a separate quoted dealer/shop charge. Original standard plate reflectorization is $1; replacement standard plates and an opt-in replacement title are $28 each. Existing registration and smog technology components are not added twice. Genuine government pass-through additions are kept outside the purchase sales-tax base. Unknown government charges, special plates, record balances and penalties remain flagged. The helper assumes a normal California dealer transaction and an already California-registered used vehicle; other cases require an official total.

Government-fee references have their own review date and do not refresh with the daily APR workflow. Sources: [DMV fee schedule](https://www.dmv.ca.gov/portal/vehicle-registration/registration-fees/), [county components and program notes](https://www.dmv.ca.gov/portal/handbook/vehicle-industry-registration-procedures-manual-2/appendix-1a-county-and-city-fees/), [partial air-quality districts](https://www.dmv.ca.gov/portal/handbook/vehicle-industry-registration-procedures-manual-2/appendix-1b-air-quality-partial-counties/), [county collection timing](https://www.dmv.ca.gov/portal/handbook/vehicle-industry-registration-procedures-manual-2/collection-and-payment-of-fees-and-penalties/city-and-county-fees/), [smog fee age chart](https://www.dmv.ca.gov/portal/uploads/2020/05/18vin19.pdf), and [BAR requirements and certificate fee](https://www.bar.ca.gov/smog-check).

## Buyer experience in version 6.2

The purchase flow asks whether a written out-the-door quote is already available. Optional vehicle identity fields stay in an expandable group; all make/model/year/mileage choices and exact-entry options remain. Rate choices are directly visible and identify the source used for the comparison; Navy Federal membership is requested only when its reference is selected. Summary cards and the payment/interest differences appear above the full table. The monthly budget is prominently available and shows a compact overview after calculation. Explanatory text is larger and darker. A printable comparison supports the browser's Save as PDF option and excludes street address and household-budget information; CSV remains available. Existing California costs, written offers, quote checks, calculation details, higher-rate scenarios, extra payments, and learning features remain available. Daily APR sources and the GitHub schedule are unchanged.

## Open on your computer

1. Install Node.js 20 or newer from https://nodejs.org.
2. Unzip this folder. Open a terminal inside the folder containing server.mjs.
3. Type: node server.mjs
4. Leave the terminal open and visit http://127.0.0.1:4173 in Edge, Chrome, Firefox, or Safari.

Node.js runs server.mjs, the small program that serves these files and checks official rate sources. No package installation is required. Press Ctrl+C to stop it. A localhost address only works on your own computer.

## What changed in California version 6

- A California scope question and explicit direct-lender/dealer financing route.
- Default MSRP / used asking-price purchase-cost builder with an address-based CDTFA tax lookup, taxable documentation fees, itemized dealer charges, estimated DMV components, and a receipt explaining the total.
- Golden 1 California direct-lender minima checked daily as additional context. Navy Federal exact term bands remain a separate direct-lender what-if requiring confirmed membership eligibility.
- A quote-check notebook that freezes a planning result and measures it against recent, manually entered written offers. It starts empty and makes no independent accuracy claim.
- The existing budget, higher-rate, extra-payment, searchable vehicle directory, comparison CSV, and beginner learning features remain available.

## California purchase costs

The default purchase flow starts with a new car’s MSRP or a used car’s current asking price, adds any dealer discount and after-tax manufacturer rebate, then shows a California purchase estimate. One Calculate action applies that estimate to the loan; a second Apply action is not needed. A verified buyer’s-order total can be entered instead. The builder supports ordinary California dealer purchases of passenger vehicles. Private-party purchases use an independently obtained all-in total. Pickups, commercial, and other special vehicles require a DMV-calculator/quoted total rather than guessed weight fees.

The tax lookup requires a street address, city, ZIP, consent, and confirmation of the matching jurisdiction. Only a high-confidence California match is accepted. Multiple returned jurisdictions require selection. The app does not use a ZIP average. A manual rate checked against CDTFA is available when lookup fails and is labeled self-entered. Rates are checked for the current day, not guaranteed for a future sale date.

Taxable base = negotiated vehicle price minus dealer discount, plus taxable documentation and itemized dealer charges. Sales/use tax is calculated on that base and rounded to cents. Manufacturer rebates reduce the total after tax. Down payment and trade equity do not reduce California's taxable selling price. Genuine DMV/license fees passed through to the DMV are generally not taxable; dealer markups or other taxable charges belong in taxable dealer rows.

The standard new-passenger-vehicle model includes $76 registration, $34 CHP, 0.65% vehicle-license fee, and the applicable transportation-improvement fee tier ($33/$66/$132/$198/$231). A used vehicle with current registration starts with the $15 transfer fee only; it is explicitly a partial/base estimate. A renewal-due selection adds annual components. Qualifying 2020+ zero-emission renewals add the $121 road-improvement fee; initial new-vehicle registration does not. County, smog, plate, arrears, exemptions, and other applicable charges need confirmation. A blank other-DMV amount means unknown, not confirmed zero. An entered official DMV total replaces all modeled DMV lines. New tires are $1.75 each, non-taxable, including a new spare when applicable; verify the tire count.

The documentation-charge guide is $85 for a DMV business partner / $70 otherwise. The dealer's actual itemized buyer's order governs. The app warns about amounts above those references. Dealer add-ons and charges can be entered and marked taxable; users must verify any claimed non-taxable treatment. Financing origination fees are entered with each loan offer and must not duplicate charges already in the purchase total.

Official references, reviewed December 2, 2026:
- https://gis.cdtfa.ca.gov/
- https://services.gis.boe.ca.gov/
- https://cdtfa.ca.gov/industry/motor-vehicle-dealers/industry-topics.htm
- https://www.dmv.ca.gov/portal/vehicle-registration/registration-fees/
- https://www.dmv.ca.gov/portal/vehicle-registration/registration-fees/vehicle-registration-fee-calculator/

## Rates and application channels

Navy Federal: https://www.navyfederal.org/loans-cards/auto-loans/auto-rates.html
Golden 1: https://www.golden1.com/manage-accounts/all-rates

Current advertised minima are not personalized approvals or a dealer's private buy rate. Navy Federal's mapped term bands apply only to the direct-lender benchmark and require the visitor to confirm membership eligibility; vehicle classification rules still apply. Golden 1 membership is available to Californians, with account and loan approval requirements. Its public new/used minima are contextual: exact term bands and a product effective date are not mapped, so they do not drive payments. Golden 1 purchase minima are not used as a refinance-specific schedule.

Dealer financing has no verified connected rate feed. Enter actual written dealer pricing or use separately labeled historical national context. The app never substitutes a retail credit-union minimum for dealer pricing. Experian Q3 2026 credit-tier averages remain historical national context, with their original period, not California/channel-calibrated predictions. Income, debt, collateral, mileage, term, and credit can affect an actual offer, but these public sources do not support invented personalized rate adjustments.

The server checks both sources on startup, at 15-minute intervals, and when their endpoints are requested. Each successful current-day check is reused (Eastern day for Navy Federal; Pacific day for Golden 1). Browser checks run hourly and when the tab becomes active. A check may confirm unchanged numbers. Failures retain prior successful data and timestamps, retry after an hour, and label saved/unavailable data. Snapshots older than seven days are not usable as current references. Effective dates and check timestamps remain separate. The GitHub workflow in .github/workflows/daily-aprs.yml checks both official sources daily at 8:17 a.m. Pacific and again at 9:47 a.m. Pacific. It runs in the cloud when your computer is off. Each source is validated independently; a failed check preserves its previous snapshot and verified timestamp. The job commits only the two lender snapshots, apr-update-status.json, experian-credit-rates.json and experian-update-status.json using the existing temporary contents-write token. GitHub schedules may be delayed. The server can use the repository copy only when its verified timestamp is current-day and the official source cannot be fetched. Historical credit-tier data is never restamped. The desktop automation is an additional public-site monitor, not the cloud updater, and is not installed by this download.

Manual commands:
    node scripts/update-rates.mjs
    node scripts/update-ca-lender.mjs

Endpoints: GET /api/auto-rates, GET /api/ca-lender-reference, POST /api/ca-tax-address.

## Quote checks and calculations

Create a planning comparison, freeze its inputs, then copy an actual written offer. The notebook asks for date, California scope, channel, product, amount financed, term, written payment, note rate, disclosed APR if available, fees, and confirmation of the same vehicle. Only recent offers (within 30 days), matching amount/term/channel/product/vehicle, with a standard amortizing payment consistent within $1, enter matched summaries. Amounts must match to the cent. Other offers remain visible with exclusion reasons. Duplicate offers are not counted twice within the same reference method. Groups also separate reference method, term, and selected credit tier. The freeze time is recorded; offers are self-entered, not independently authenticated or necessarily collected after the estimate.

Summaries show descriptive payment gaps and, only where an APR is disclosed, APR gaps in percentage points. Note rate is never substituted for missing APR. Purchase-total differences appear only if both totals are present. Fees remain itemized; a payment gap is not a complete all-in financing-cost accuracy score. There are no shipped observations, verified accuracy percentages, underwriting calibration, or population-wide accuracy claims. Notes exist only in this tab and can be exported as CSV.

Fixed-rate payments use P*r/(1-(1+r)^(-n)), where P is principal, r is annual rate/1200, and n is months; at 0%, payment is P/n. Calculations assume equal monthly periods and full amortization. Actual daily-interest schedules, rounding, prepayment terms, and lender disclosures can differ. Written-offer payments use the note rate and explicit fees. APR is shown separately to avoid double counting fees. Check the Truth in Lending disclosure before signing.

The budget shows the total monthly car amount and money left after all entered costs. Running costs may be one monthly total or a breakdown: insurance, fuel/charging, maintenance/repairs, annual registration-renewal reserve divided by 12, parking/tolls, and other car costs. Missing amounts are not assumed zero. The itemized monthly values are rounded to cents before summing. A checkbox can include the selected extra principal payment; it is excluded by default and labeled either way. The budget uses take-home pay; optional before-tax income remains descriptive context. Upfront down payments/fees, depreciation, resale values, and unentered costs are excluded. Financed fees already affect the loan payment and are not added twice. Extra-payment amounts from $0 to $10,000 (including cents) show the new monthly payment, capped final payment, payoff months, total loan payments, and interest savings, assuming principal application without penalties. The higher-rate tool supports 1–5 percentage points plus the retained 0.5-point choice, holding principal, fees, and term fixed. These what-ifs do not alter saved loan comparisons or predict rates on an existing fixed-rate contract.

## Vehicle choices

The bundled U.S. EPA directory contains 146 makes and 1,579 model families from 50,647 vehicle records, covering 1984–2027, checked November 20, 2026. Select a year to narrow searchable/scrollable makes and models. It does not guarantee every rare import, trim, heavy-duty model, or new release. Missing vehicles support custom entry. Year, mileage, and all-in price have dropdowns; exact mileage and exact price retain precise values and cents. Used/refinance mileage is required. Directory selection does not retrieve vehicle valuation or personalized pricing.

Source: https://www.fueleconomy.gov/feg/download.shtml
Optional refresh: node scripts/update-vehicles.mjs

## Privacy

Loan, vehicle, budget, and quote inputs stay in page memory. They are not sent to lenders, stored in cookies/local storage, or collected by an analytics service. Reloading closes these drafts. A consented tax lookup sends only address/city/ZIP through this server to CDTFA. The server does not log or persist those addresses; responses use no-store. Hosts/network providers may have their own traffic logs. Rate requests contain no visitor financial inputs. CSV exports exclude the street address and household income/budget; they include the loan/vehicle/quote details needed to understand a comparison. Formula-like CSV text is escaped. Avoid entering personal identifiers in offer labels. The owner-confirmed business inbox is firststepfinanceca@gmail.com. The email button opens a generic draft in the visitor's email app; no comparison or budget is automatically included. The copy button copies only that public address. The help section also retains FAQs and rate education. Email delivery is handled by the visitor's email app and Gmail, not by this Node server.

## Make a public website

A temporary Cloudflare Quick Tunnel can forward this running Node server to an HTTPS trycloudflare.com address without a hosting account. It is a development preview, not permanent hosting: the computer, Node server, internet connection, and tunnel must all stay running. Stopping or restarting the tunnel invalidates/changes that address. Others can open a live public HTTPS link in Edge, Chrome, Firefox, or Safari without installing Node. Cloudflare documentation: https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/

For a permanent address, create a Node/container hosting account, upload this project to your own repository, and deploy the included Dockerfile. render.yaml is an optional Render blueprint; review current hosting terms/pricing in your account. The host must run the Node process with outbound HTTPS allowed for official sources; a static-only upload cannot perform tax lookups or daily rate refreshes. HOST=0.0.0.0 and the host's PORT value are supported. Keep public/ writable for validated snapshot caching. No API keys are needed. Container ephemeral cache resets are handled by startup refresh; use persistent storage if durable cached references are required. Configure HTTPS through the host and use your real contact details.

## Development and verification

Run node scripts/build.mjs after editing scripts/buyer.html, public/california-view.mjs, or public/planning-view.mjs. It generates public/index.html. Run node --test test/*.test.mjs (or npm test if npm is installed) for the numerical, rate-feed, quote-check, source-validation, vehicle, and California cost tests. All 174 tests passed for this release. The UI is standard HTML/CSS/JavaScript with no browser framework or external dependencies. Browser QA covers desktop and small-screen form/results behavior. See README-AUTO.md for the active source map.



