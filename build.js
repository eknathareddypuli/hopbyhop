const fs = require('fs'), p = require('path');
const d = __dirname, r = f => fs.readFileSync(p.join(d, 'src', f), 'utf8');
const js = ['data.js', 'data2.js', 'data3.js', 'data4.js', 'data5.js', 'engine.js', 'data6.js', 'data7.js', 'data8.js', 'data9.js', 'data10.js', 'data11.js', 'data12.js', 'data13.js', 'pages.js', 'fx.js', 'fx2.js', 'fx3.js', 'fx4.js', 'challenge.js', 'labs.js', 'labs2.js', 'labs3.js', 'labs4.js', 'labs5.js', 'labs6.js', 'custom.js', 'netcmd.js', 'live.js', 'fwcfg.js', 'mobile.js', 'pwa.js', 'ui2.js', 'ui3.js', 'learn.js', 'scrub.js', 'misc.js', 'fx5.js', 'count.js', 'debug.js', 'voice.js', 'ui.js'].map(r).join('\n').replace(/<\/script>/g, '<\\/script>');
const out = r('template.html').replace('/*CSS*/', () => r('style.css')).replace('/*JS*/', () => js);
fs.writeFileSync(p.join(d, 'index.html'), out);
const crypto = require('crypto'), ver = crypto.createHash('sha1').update(out).digest('hex').slice(0, 10);
fs.writeFileSync(p.join(d, 'sw.js'), r('sw.template.js').replace('/*VERSION*/', ver));
fs.writeFileSync(p.join(d, 'manifest.webmanifest'), r('manifest.json'));
console.log('sw version', ver); console.log('index.html', (out.length / 1024).toFixed(1) + ' KB');
