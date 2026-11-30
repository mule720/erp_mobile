// The business's currency and country, as on the website. Zambia (ZMW) is the default until the server answers.
// Amounts are never converted: they are written in the company's currency. NetOn's own subscription prices stay in Kwacha.
let currency = 'ZMW';
let country = '';
const ZAMBIAN = { income_tax: 'PAYE', social_security: 'NAPSA', health_insurance: 'NHIMA', tax_id: 'TPIN', national_id: 'NRC' };
// a business elsewhere that has not named its own gets plain words, never Zambia's names
const PLAIN = { income_tax: 'Income tax', social_security: 'Social security', health_insurance: 'Health insurance', tax_id: 'Tax number', national_id: 'National ID' };
let named: Partial<typeof ZAMBIAN> = {};
export const getLabels = (): typeof ZAMBIAN => {
  const base = isZambia() ? ZAMBIAN : PLAIN;
  const own = Object.fromEntries(Object.entries(named).filter(([k, v]) => v && v !== ZAMBIAN[k as keyof typeof ZAMBIAN]));
  return { ...base, ...own };
};

export const getCurrency = () => currency;
/** What is written before an amount: "K" for Kwacha, otherwise the currency code. */
export const cur = () => (currency === 'ZMW' ? 'K' : `${currency} `);
/** True for a Zambian business, and while the country is not known yet. */
export const isZambia = () => !country || country === 'ZM';

export function setRegion(next: { currency?: string; country?: string; labels?: Partial<typeof ZAMBIAN> }) {
  named = next.labels || {};
  currency = (next.currency || 'ZMW').toUpperCase();
  country = (next.country || '').toUpperCase();
}

/** The company's currency first in a choice list, then US dollars. */
export const currencyChoices = () => [...new Set([currency, 'USD'])].map((c) => ({ label: c, value: c }));
