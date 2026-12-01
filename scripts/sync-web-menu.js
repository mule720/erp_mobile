// Copies the web app's menu, with its access rules, into src/lib/webMenu.ts, so the phone shows exactly what the
// website would. Run after changing the web menu:   node scripts/sync-web-menu.js <path to erp_frontend>
const fs = require('fs');
const path = require('path');

const web = path.resolve(process.argv[2] || '../erp_frontend');
const source = fs.readFileSync(path.join(web, 'src/components/navigation/Sidebar.tsx'), 'utf8');
const moduleAccess = fs.readFileSync(path.join(web, 'src/lib/moduleAccess.ts'), 'utf8');

/** The array literal that starts at the first "[" after `marker`, found by matching brackets outside strings. */
function arrayAfter(marker, searchFrom = 0) {
  const from = source.indexOf(marker, searchFrom);
  if (from < 0) throw new Error(`Not found in the web menu: ${marker}`);
  let i = source.indexOf('[', from + marker.length - 1);
  const start = i;
  let depth = 0, quote = '';
  for (; i < source.length; i++) {
    const c = source[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = ''; continue; }
    if (c === '/' && source[i + 1] === '/') { i = source.indexOf('\n', i); continue; }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Unclosed list after: ${marker}`);
}

function evaluate(text) {
  // the shared lists of module codes declared above the menu
  const lists = ((source + '\n' + moduleAccess).match(/^(?:export )?const [A-Z_]+ = \[[^\]]*\];/gm) || []).map((l) => l.replace(/^export /, '')).join('\n');
  const noIcons = text.replace(/icon:\s*<[^>]*\/>\s*,/g, '').replace(/\/\/[^\n"']*$/gm, '');
  return new Function(`${lists}\nreturn ${noIcons};`)();
}

const items = evaluate(arrayAfter('const navItems: NavItem[] = ['));
const platformStart = source.indexOf('label: "Platform Admin"');
const platformList = arrayAfter('children: [', platformStart);
const platform = { label: 'Platform Admin', codes: [], children: evaluate(platformList) };

const out = `// GENERATED from the web app's menu (erp_frontend src/components/navigation/Sidebar.tsx). Do not edit by hand:
// run  node scripts/sync-web-menu.js <path to erp_frontend>
import type { MenuItem } from './access';

export const WEB_MENU: MenuItem[] = ${JSON.stringify(items, null, 2)};

export const PLATFORM_MENU: MenuItem = ${JSON.stringify(platform, null, 2)};
`;
fs.writeFileSync(path.join(__dirname, '../src/lib/webMenu.ts'), out);
const count = (list) => list.reduce((n, i) => n + (i.children ? i.children.length : 1), 0);
console.log(`menu sections: ${items.length}, pages: ${count(items)}, platform admin pages: ${platform.children.length}`);
