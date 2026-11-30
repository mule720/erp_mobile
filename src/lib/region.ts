// The business's currency and country, as on the website. Zambia (ZMW) is the default until the server answers.
// Amounts are never converted: they are written in the company's currency. NetOn's own subscription prices stay in Kwacha.
let currency = 'ZMW';
let country = '';

export const getCurrency = () => currency;
/** What is written before an amount: "K" for Kwacha, otherwise the currency code. */
export const cur = () => (currency === 'ZMW' ? 'K' : `${currency} `);
/** True for a Zambian business, and while the country is not known yet. */
export const isZambia = () => !country || country === 'ZM';

export function setRegion(next: { currency?: string; country?: string }) {
  currency = (next.currency || 'ZMW').toUpperCase();
  country = (next.country || '').toUpperCase();
}

/** The company's currency first in a choice list, then US dollars. */
export const currencyChoices = () => [...new Set([currency, 'USD'])].map((c) => ({ label: c, value: c }));
