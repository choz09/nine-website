// サイト全体の整合チェック(何も書き換えない)。data/site.json の値と、各ページの数字・時刻・電話・住所・FAQが一致するかを調べる。
// 使い方: node tools/check-site.js      ずれがあれば一覧を出して、終了コード1で終わる。
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const site = JSON.parse(fs.readFileSync(path.join(root, 'data/site.json'), 'utf8'));
const pages = ['index', 'poker', 'mahjong', 'poker-events', 'mahjong-events', 'mahjong-rules', 'app'];
const src = {}; for (const p of pages) src[p] = fs.readFileSync(path.join(root, p + '.html'), 'utf8');
const ng = [], ok = []; let checks = 0;
const lineOf = (s, i) => s.slice(0, i).split('\n').length;
const must = (page, text, why) => { checks++; if (!src[page].includes(text)) ng.push(`${page}.html に「${text}」がありません(${why})`); };
const mustNot = (page, text, why) => { let i = -1; checks++; while ((i = src[page].indexOf(text, i + 1)) >= 0) ng.push(`${page}.html:${lineOf(src[page], i)} に古い/禁止の表記「${text}」(${why})`); };

const P = site.stores.poker, M = site.stores.mahjong, pr = site.prices;
const noZero = (t) => t.replace(/^0/, '');
const h = (x) => noZero(x.open).split(':')[0], c = (x) => x.close.split(':')[0];
const wk = P.hours[0], we = P.hours[1];
const hoursText = (s) => s.hoursText || s.hours.map((x) => `${x.label} ${noZero(x.open)}-${x.close}`).join(' ／ ');

// 1) 営業時間
must('poker', hoursText(P), 'アクセス欄'); must('index', hoursText(P), 'アクセス欄');
must('poker', `平日は${h(wk)}時から${c(wk)}時、土日祝は${h(we)}時から${c(we)}時`, 'FAQ(本文とJSON-LD)');
must('poker', `平日${h(wk)}〜${c(wk)}時、土日祝${h(we)}〜${c(we)}時`, '「はじめての方へ」');
must('mahjong', M.hoursText, 'アクセス欄'); must('index', M.hoursText, 'アクセス欄');
must('mahjong', '毎日9:00〜LAST', 'FAQ・「はじめての方へ」');
// 2) 料金
// 同じ種類の数字は、ページ内のすべての出現が正本と一致していること
const all = (page, re, allowed, label) => { for (const m of src[page].matchAll(re)) { checks++; if (!allowed.includes(m[1])) ng.push(`${page}.html:${lineOf(src[page], m.index)} ${label}が ${m[1]} になっています(正本: ${allowed.join(" / ")})`); } };
for (const p of pages) {
  all(p, /1ゲーム([\d,]+)円/g, [pr.mahjong.free], "フリー1ゲームの料金");
  all(p, /1時間([\d,]+)円/g, [pr.mahjong.rentalHour, pr.mahjong.studentHour], "貸卓1時間の料金");
  all(p, /6時間パックは([\d,]+)円/g, [pr.mahjong.rentalPack, pr.mahjong.studentPack], "6時間パックの料金");
  all(p, /リングゲームは([\d,]+)円から/g, [pr.poker.ringFrom], "リングの最低料金");
  all(p, /トーナメントは([\d,]+)円から/g, [pr.poker.tournamentFrom], "トーナメントの最低料金");
  all(p, /エントランス料([\d,]+)円/g, [pr.poker.entrance], "エントランス料");
  all(p, /([\d]+)台分/g, [String(site.parking.spaces)], "駐車場の台数");
  all(p, /平日 (\d+:\d+)-/g, [wk.open], "POKER平日の開店時刻");
  all(p, /土日祝 (\d+:\d+)-/g, [we.open], "POKER土日祝の開店時刻");
  all(p, /平日は(\d+)時から/g, [h(wk)], "POKER平日の開店時刻(FAQ)");
  all(p, /土日祝は(\d+)時から/g, [h(we)], "POKER土日祝の開店時刻(FAQ)");
  all(p, /平日(\d+)〜/g, [h(wk)], "POKER平日の開店時刻(まとまり)");
}
must('poker', `¥${pr.poker.ringFrom}〜`, '料金表・meta'); must('poker', `¥${pr.poker.tournamentFrom}〜`, '料金表');
must('poker', `リングゲームは${pr.poker.ringFrom}円から`, 'FAQ'); must('poker', `トーナメントは${pr.poker.tournamentFrom}円から`, 'FAQ');
must('poker', `リングゲーム：${pr.poker.ringFrom}円〜`, '「はじめての方へ」'); must('poker', `トーナメント：${pr.poker.tournamentFrom}円〜`, '「はじめての方へ」');
must('poker', `エントランス料${pr.poker.entrance}円`, 'FAQ・「はじめての方へ」');
must('mahjong', `1ゲーム${pr.mahjong.free}円`, 'FAQ・「はじめての方へ」');
must('mahjong', `1時間${pr.mahjong.rentalHour}円、6時間パックは${pr.mahjong.rentalPack}円`, 'FAQ貸卓');
must('mahjong', `1時間${pr.mahjong.studentHour}円、6時間パックは${pr.mahjong.studentPack}円`, 'FAQ学割');
// 3) 駐車場
for (const p of ['poker', 'mahjong']) must(p, `${site.parking.spaces}台分`, 'FAQ駐車場');
for (const p of ['poker', 'mahjong', 'index']) must(p, site.parking.text, 'アクセス欄');
// 4) 電話・住所
const tels = new Set(Object.values(site.stores).map((s) => s.phone.replace(/-/g, '')));
const shown = new Set(Object.values(site.stores).map((s) => s.phone));
for (const p of pages) {
  for (const m of src[p].matchAll(/href="tel:(\d+)"/g)) { checks++; if (!tels.has(m[1])) ng.push(`${p}.html:${lineOf(src[p], m.index)} 知らない電話番号 tel:${m[1]}`); }
  for (const m of src[p].matchAll(/(?<![\d-])(0\d{1,3}-\d{2,4}-\d{4})(?![\d-])/g)) { checks++; if (!shown.has(m[1])) ng.push(`${p}.html:${lineOf(src[p], m.index)} 知らない電話番号の表示 ${m[1]}`); }
  must(p, `〒${site.address.postal} ${site.address.region}${site.address.locality}${site.address.street} ${site.address.building}${M.floor}`, 'ページ下の住所(麻雀)');
  must(p, `〒${site.address.postal} ${site.address.region}${site.address.locality}${site.address.street} ${site.address.building}${P.floor}`, 'ページ下の住所(POKER)');
}
// 5) 古い表記が残っていないか(静的HTMLのみ。イベントの値はシート側)
for (const p of pages) for (const t of site.stale) mustNot(p, t, 'site.json の stale');
for (const p of pages) { // 「¥2,500〜」だけの表記(エントランス別の注記なし)
  for (const m of src[p].matchAll(/¥2,500〜/g)) { checks++; const near = src[p].slice(m.index, m.index + 40); if (!/エントランス/.test(near)) ng.push(`${p}.html:${lineOf(src[p], m.index)} 「¥2,500〜」にエントランス料の注記がありません`); }
}
// 6) JSON-LDが読めるか、FAQの本文とJSON-LDが一致するか
const norm = (t) => t.replace(/<br[^>]*>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, '');
for (const p of pages) {
  const blocks = [...src[p].matchAll(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/g)];
  for (const b of blocks) {
    checks++; let o; try { o = JSON.parse(b[1]); } catch (e) { ng.push(`${p}.html:${lineOf(src[p], b.index)} JSON-LD が読めません: ${e.message}`); continue; }
    if (o['@type'] === 'FAQPage') {
      const vis = [...src[p].matchAll(/<details class="faq-item"><summary>([\s\S]*?)<\/summary><div class="faq-a"><p>([\s\S]*?)<\/p>/g)].map((m) => [norm(m[1]), norm(m[2])]);
      checks++; if (vis.length !== o.mainEntity.length) ng.push(`${p}.html FAQの数が違います(画面 ${vis.length} 個 / JSON-LD ${o.mainEntity.length} 個)`);
      o.mainEntity.forEach((q, i) => { checks++; const v = vis[i]; if (!v || v[0] !== norm(q.name) || v[1] !== norm(q.acceptedAnswer.text)) ng.push(`${p}.html FAQ ${i + 1}番「${q.name}」の画面とJSON-LDの文が違います`); });
    } else if (o.name) {
      const st = Object.values(site.stores).find((s) => s.name === o.name); checks++;
      if (!st) { ng.push(`${p}.html JSON-LD の店名「${o.name}」が site.json にありません`); continue; }
      if (o.telephone !== '+81-' + st.phone.slice(1)) ng.push(`${p}.html JSON-LD の電話が違います(${o.telephone})`);
      if (!o.address.streetAddress.endsWith(st.floor)) ng.push(`${p}.html JSON-LD の住所の階が違います(${o.address.streetAddress})`);
    }
  }
}
console.log(`チェック ${checks} 項目 / ずれ ${ng.length} 件`);
if (ng.length) { console.log('--- 直す場所 ---'); ng.forEach((x) => console.log('・' + x)); } else console.log('すべて一致しています。');
console.log('--- 意図したずれ(警告ではありません)---\n・麻雀ナイン: ' + M._intentionalDiff);
process.exit(ng.length ? 1 : 0);
