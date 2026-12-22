// 営業時間・住所・電話などの「構造化データと短い表記」を、data/site.json から各HTMLへ書き込む。
// 使い方: node tools/update-site.js        (書き込む)
//         node tools/update-site.js --dry  (書き込まず、変わる場所だけ表示)
// 書き換える場所:
//   1) 店のJSON-LD(電話・住所・営業時間)  2) <!--SITE:...--> と <!--/SITE--> の間(ページ下の住所、アクセス欄)
// FAQなどの文章は書き換えない(tools/check-site.js が一致を検査する)。改行コードはLFのまま。
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const dry = process.argv.includes('--dry');
const site = JSON.parse(fs.readFileSync(path.join(root, 'data/site.json'), 'utf8'));
const files = ['index.html', 'poker.html', 'mahjong.html', 'poker-events.html', 'mahjong-events.html', 'mahjong-rules.html', 'app.html'];

const a = site.address, tel = (p) => p.replace(/-/g, '');
const street = (s) => `${a.street} ${a.building}${s.floor}`;
const hoursText = (s) => s.hoursText || s.hours.map((h) => `${h.label} ${h.open.replace(/^0/, '')}-${h.close}`).join(' ／ ');
const ldClose = (c) => (c === '24:00' ? '23:59' : c);

function ldBlock(obj, s) {
  obj.telephone = '+81-' + s.phone.slice(1);
  obj.address.postalCode = a.postal; obj.address.addressRegion = a.region; obj.address.addressLocality = a.locality;
  obj.address.streetAddress = street(s);
  obj.openingHoursSpecification = s.hours.map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: h.days, opens: h.open, closes: ldClose(h.close) }));
  return obj;
}
function gen(kind, args) {
  const P = site.stores.poker, M = site.stores.mahjong;
  if (kind === 'footer-address')
    return [`<div>${M.name}:〒${a.postal} ${a.region}${a.locality}${a.street} ${a.building}${M.floor}<br>${P.name}:〒${a.postal} ${a.region}${a.locality}${a.street} ${a.building}${P.floor}</div>`];
  if (kind === 'cell') {
    const s = site.stores[args[0]], park = args[1] === 'parking';
    const p = hoursText(s) + (park ? `<br>${site.parking.text}<br>${site.parking.shared}` : '');
    return [`<div class="eyebrow">${s.name}</div>`, `<h3>${a.locality}${a.street}<br class="br-mobile">${a.building}${s.floor}</h3>`, `<p>${p}</p>`, `<a class="tel" href="tel:${tel(s.phone)}">${s.phone}</a>`];
  }
  throw new Error('未知のSITEマーカー: ' + kind);
}

let changed = 0;
for (const f of files) {
  const fp = path.join(root, f); const orig = fs.readFileSync(fp, 'utf8'); let s = orig;
  // 1) JSON-LD(FAQPage以外の店の情報)
  s = s.replace(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/g, (m, body) => {
    let o; try { o = JSON.parse(body); } catch (e) { return m; }
    const store = Object.values(site.stores).find((x) => x.name === o.name);
    if (!store || !o.address) return m;
    return '<script type="application/ld+json">\n' + JSON.stringify(ldBlock(o, store), null, 1) + '\n</script>';
  });
  // 2) SITEマーカー
  s = s.replace(/^([ \t]*)<!--SITE:(\S+)((?: [^>]*?)?)-->\n[\s\S]*?\n[ \t]*<!--\/SITE-->/gm, (m, ind, kind, rest) => {
    const lines = gen(kind, rest.trim().split(/\s+/).filter(Boolean));
    return `${ind}<!--SITE:${kind}${rest}-->\n` + lines.map((l) => ind + l).join('\n') + `\n${ind}<!--/SITE-->`;
  });
  if (s !== orig) { changed++; console.log((dry ? '[変わる] ' : '[更新] ') + f); if (!dry) fs.writeFileSync(fp, s, 'utf8'); }
}
console.log(changed ? `${changed} ファイル${dry ? 'が変わります' : 'を更新しました'}。続けて node tools/check-site.js を実行してください。` : '変更なし(site.json と各ページは一致しています)。');
