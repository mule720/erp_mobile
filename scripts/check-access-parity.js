// Runs the website's own menu filter and the phone's, for many kinds of person and subscription, and reports any
// difference.   node scripts/check-access-parity.js <path to erp_frontend>
const fs = require('fs');
const path = require('path');
const web = path.resolve(process.argv[2] || '../erp_frontend');
const ts = require(path.join(web, 'node_modules/typescript'));

const js = (code) => ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const load = (file, deps = {}) => {
  const module = { exports: {} };
  new Function('module', 'exports', 'require', js(fs.readFileSync(file, 'utf8')))(module, module.exports, (n) => deps[n] || {});
  return module.exports;
};

// run for a Zambian business, and again with --abroad for a business anywhere else
const zambia = !process.argv.includes('--abroad');
const isZambia = () => zambia;
const phone = load(path.join(__dirname, '../src/lib/access.ts'), { './region': { isZambia } });
const menus = load(path.join(__dirname, '../src/lib/webMenu.ts'));

// The website's filter, taken from the component itself.
const side = fs.readFileSync(path.join(web, 'src/components/navigation/Sidebar.tsx'), 'utf8');
const moduleAccess = fs.readFileSync(path.join(web, 'src/lib/moduleAccess.ts'), 'utf8');
const start = side.indexOf('const visibleItems = useMemo(() => {') + 'const visibleItems = useMemo(() => {'.length;
const end = side.indexOf('}, [modulesReady, effectiveModules', start);
const body = side.slice(start, end)
  .replace(/icon:\s*<[^>]*\/>\s*,/g, '')
  .replace(/\} as NavItem/g, '}')
  .replace(/ as NavItem\]/g, ']');
const webFilter = new Function('navItems', 'UserCircle', 'Shield', 'a', 'isZambia', js(`function run(){
  ${((side + '\n' + moduleAccess).match(/^(?:export )?const [A-Z_]+ = \[[^\]]*\];/gm) || []).map((l) => l.replace(/^export /, '')).join(' ')}
  const { activeModules, branchModuleCodes, isStaff, isAdmin, isAccountant, isHRAdmin, isPayrollManager, isSelfServiceOnly, canManageOwnBilling, hasPermission } = a;
  const effectiveModules = [...activeModules, ...branchModuleCodes];
  ${body}
}`) + '\nreturn run();');

const shape = (menu) => menu.map((i) => `${i.label}:${i.href || ''}[${(i.children || []).map((c) => c.href).join(',')}]`);

const codes = ['accounting', 'finance', 'tax', 'sales', 'crm', 'pos', 'supply_chain', 'inventory', 'manufacturing', 'hr', 'human_resources', 'payroll', 'fixed_assets', 'project_operations', 'treasury', 'costing', 'financial_management', 'multi_company'];
const subscriptions = [[], ['pos', 'supply_chain'], ['pos'], ['accounting'], ['accounting', 'sales', 'pos', 'supply_chain'], ['hr'], ['human_resources'], codes, ...codes.map((c) => [c]), ['accounting', 'costing', 'treasury', 'financial_management']];
const perms = ['hr.view_employees', 'supply_chain.view_suppliers', 'supply_chain.view_warehouses', 'supply_chain.view_inventory', 'supply_chain.view_purchase_orders', 'supply_chain.receive_goods', 'hr.view_attendance', 'supply_chain.view_forecasts'];

let compared = 0; const differences = [];
for (const modules of subscriptions) {
  for (const branch of [[], ['manufacturing']]) {
    for (let mask = 0; mask < 128; mask++) {
      const [staff, admin, accountant, hr, payroll, selfOnly, billing] = [0, 1, 2, 3, 4, 5, 6].map((b) => !!(mask & (1 << b)));
      for (const granted of [[], [perms[mask % perms.length]], perms]) {
        const isAdmin = staff || admin;
        const has = (n) => isAdmin || granted.includes(n);
        const flags = { isStaff: staff, isAdmin, isAccountant: isAdmin || accountant, isHRAdmin: isAdmin || hr, isPayrollManager: isAdmin || hr || payroll, isSelfServiceOnly: !staff && selfOnly, canManageOwnBilling: billing, hasPermission: has };
        const theirs = webFilter(JSON.parse(JSON.stringify(menus.WEB_MENU)), null, null, { ...flags, activeModules: modules, branchModuleCodes: branch }, isZambia);
        const ours = phone.visibleMenu(menus.WEB_MENU, menus.PLATFORM_MENU, { ...flags, ready: true, modules, branchModules: branch });
        compared++;
        const a = shape(theirs).join('\n'), b = shape(ours).join('\n');
        if (a !== b && differences.length < 3) differences.push({ modules, branch, mask, granted, web: shape(theirs), phone: shape(ours) });
      }
    }
  }
}
console.log(`compared ${compared} combinations of subscription, role and permission`);
if (differences.length) { console.log(JSON.stringify(differences[0], null, 1).slice(0, 2500)); process.exit(1); }
console.log('the phone and the website show exactly the same pages');
