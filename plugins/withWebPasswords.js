// Tells Android that this app and netonerppro.com belong together, so passwords Google saved on the website are
// offered on the app's sign-in page. The website must also publish /.well-known/assetlinks.json naming this app
// and the certificate it is signed with; both halves are needed.
const { withAndroidManifest, withStringsXml, AndroidConfig } = require('expo/config-plugins');

const STATEMENTS = JSON.stringify([{ include: 'https://netonerppro.com/.well-known/assetlinks.json' }]).replace(/"/g, '\\"');

module.exports = function withWebPasswords(config) {
  config = withStringsXml(config, (c) => {
    c.modResults = AndroidConfig.Strings.setStringItem(
      [{ $: { name: 'asset_statements', translatable: 'false' }, _: STATEMENTS }], c.modResults);
    return c;
  });
  return withAndroidManifest(config, (c) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    app['meta-data'] = (app['meta-data'] || []).filter((m) => m.$['android:name'] !== 'asset_statements');
    app['meta-data'].push({ $: { 'android:name': 'asset_statements', 'android:resource': '@string/asset_statements' } });
    return c;
  });
};
