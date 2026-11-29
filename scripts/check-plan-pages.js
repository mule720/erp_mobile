// Prints the pages an owner sees for a given set of modules.   node scripts/check-plan-pages.js <erp_frontend> pos,supply_chain
const fs = require('fs');
const path = require('path');
const ts = require(path.join(path.resolve(process.argv[2] || '../erp_frontend'), 'node_modules/typescript'));
const load = (file) => {
  const module = { exports: {} };
  new Function('module', 'exports', 'require', ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: 1, target: 7 } }).outputText)(module, module.exports, () => ({}));
  return module.exports;
};
const phone = load(path.join(__dirname, '../src/lib/access.ts'));
const menus = load(path.join(__dirname, '../src/lib/webMenu.ts'));
for (const arg of process.argv.slice(3)) {
  const modules = arg.split(',');
  const menu = phone.visibleMenu(menus.WEB_MENU, menus.PLATFORM_MENU, {
    ready: true, modules, branchModules: [], isStaff: false, isAdmin: true, isHRAdmin: true, isAccountant: true,
    isPayrollManager: true, isSelfServiceOnly: false, canManageOwnBilling: true, hasPermission: () => true,
  });
  console.log(`== ${arg}`);
  for (const i of menu) console.log(`  ${i.label}${i.children ? ': ' + i.children.map((c) => c.label).join(', ') : ''}`);
}
