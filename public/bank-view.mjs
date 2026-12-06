import {BANK_SOURCE} from './bank-reference.mjs';
export const BANK_RATE_HTML=`<article class="rate-card bank-card">
<label class="rate-selection"><input type="radio" name="estimate-basis" value="bank" checked> Bank advertised minimum</label><span class="rate-kicker">NO CREDIT-UNION MEMBERSHIP · CHECKED DAILY</span>
<div id="bank-rate" class="big-rate">Checking…</div><h4>Bank of America · California</h4><p id="bank-rate-source" role="status"></p><p id="bank-term-note" class="rate-status"></p>
<p class="helper">Assumes excellent credit. No Rewards discount included. This is a planning example, not your personal rate.</p>
<a href="${BANK_SOURCE.url}" target="_blank" rel="noopener noreferrer">Official bank rates</a>
</article>
<details class="form-details bank-rules"><summary>Check a bank’s published rules <span class="optional">no membership</span><span class="expand-mark" aria-hidden="true">+</span></summary><div class="details-content">
<div class="field"><label for="bank-rules-lender">Bank to explore</label><select id="bank-rules-lender"><option value="bank-of-america">Bank of America · direct purchase</option><option value="capital-one">Capital One Auto Navigator · dealer network</option></select><small>Uses the amount, model year and mileage from Your details. These checks do not determine credit approval.</small></div><div id="bank-rule-results" aria-live="polite"></div><p class="helper">Rules reviewed December 6, 2026. These banks do not supply a complete public FICO pricing table here. A lender quote is needed for your rate.</p><p id="bank-rules-link"></p><button type="button" class="text-button" id="bank-use-offers">I have lender quotes — compare them</button></div></details>
<div class="bank-quote-shortcut"><strong>Already have a bank or dealer offer?</strong><p>Use its interest rate and itemized fees for a closer payment calculation.</p><button type="button" class="button secondary" id="bank-compare-quotes">Compare my written offers</button></div>`;
