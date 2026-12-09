import test from 'node:test';
import assert from 'node:assert/strict';
import {
  removeVN,
  formatBytes,
  utf8ToB64,
  b64ToUtf8,
  convertCase,
  generateSlug,
  computeWordStats,
  lineDiff,
  sortKeys,
  prettyHtml,
  minifyHtmlStr,
  htmlToJsx,
  safeEval,
  convertUnitValue,
  calculateLoanSchedule,
  calculateBillSplit,
  rgbToHsl,
  toHex,
  colorContrast,
  sanitizePdfFilename,
  normalizePdfReport,
  buildPdfFromJpegPages,
  sanitizeAndroidPackageId,
  generateAndroidStudioProjectFiles,
} from './logic';

test('removeVN and generateSlug normalize Vietnamese text accurately', () => {
  assert.equal(removeVN('Đài Loan & Hà Nội'), 'Dai Loan & Ha Noi');
  const res = generateSlug('Lập trình di động OmniTool 2026 siêu mượt!', '-');
  assert.equal(res.clean, 'Lap trinh di dong OmniTool 2026 sieu muot!');
  assert.equal(res.slug, 'lap-trinh-di-dong-omnitool-2026-sieu-muot');
});

test('utf8ToB64 and b64ToUtf8 encode and decode Unicode accurately', () => {
  const sample = 'Xin chào OmniTool 2026 — 台灣 🚀';
  const encoded = utf8ToB64(sample);
  assert.equal(b64ToUtf8(encoded), sample);
});

test('convertCase transforms between all 9 case formats', () => {
  assert.equal(convertCase('hello world app', 'camel'), 'helloWorldApp');
  assert.equal(convertCase('hello world app', 'pascal'), 'HelloWorldApp');
  assert.equal(convertCase('hello world app', 'snake'), 'hello_world_app');
  assert.equal(convertCase('hello world app', 'kebab'), 'hello-world-app');
  assert.equal(convertCase('hello world app', 'constant'), 'HELLO_WORLD_APP');
});

test('computeWordStats counts words, lines, sentences, and paragraphs', () => {
  const stats = computeWordStats('Hello world. This is OmniTool!\n\nSecond paragraph here.');
  assert.equal(stats.words, 8);
  assert.equal(stats.sentences, 3);
  assert.equal(stats.paragraphs, 2);
  assert.equal(stats.lines, 3);
});

test('lineDiff computes LCS line differences', () => {
  const ops = lineDiff(['a', 'b', 'c'], ['a', 'x', 'c']);
  assert.deepEqual(ops, [
    { t: ' ', s: 'a' },
    { t: '-', s: 'b' },
    { t: '+', s: 'x' },
    { t: ' ', s: 'c' },
  ]);
});

test('safeEval evaluates arithmetic expressions with parentheses and percentages', () => {
  assert.equal(safeEval('2 + 3 * (4 + 6)'), 32);
  assert.equal(safeEval('200 * 15%'), 30);
});

test('convertUnitValue converts length and temperature accurately', () => {
  assert.equal(convertUnitValue('length', 2, 'km', 'm'), 2000);
  assert.equal(convertUnitValue('temp', 100, 'C', 'F'), 212);
  assert.equal(convertUnitValue('temp', 32, 'F', 'C'), 0);
});

test('calculateLoanSchedule and calculateBillSplit compute financial totals', () => {
  const loan = calculateLoanSchedule(12000000, 12, 12, 'flat');
  assert.equal(loan.rows.length, 12);
  assert.equal(loan.rows[0].principal, 1000000);
  assert.equal(loan.rows[0].interest, 120000);

  const split = calculateBillSplit(1000000, 8, 5, 4, true);
  assert.equal(split.total, 1130000);
  assert.equal(split.each, 283000);
});

test('HTML beautify, minify, JSX conversion, and color utilities work properly', () => {
  const min = minifyHtmlStr('<div>  <span>Hi</span> </div>');
  assert.equal(min, '<div><span>Hi</span></div>');
  const pretty = prettyHtml('<div><span>Hi</span></div>');
  assert.ok(pretty.includes('  <span>'));
  const jsx = htmlToJsx('<div class="box" onclick="run()"><img src="a.png"></div>');
  assert.ok(jsx.code.includes('className="box"'));
  assert.ok(jsx.code.includes('<img src="a.png" />'));

  assert.equal(toHex([255, 255, 255]), '#ffffff');
  assert.deepEqual(rgbToHsl([255, 0, 0]), [0, 100, 50]);
  assert.ok(colorContrast([255, 255, 255], [0, 0, 0]) > 20);
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.deepEqual(sortKeys({ b: 1, a: 2 }), { a: 2, b: 1 });
});

test('PDF export utilities sanitize filenames, normalize reports, and build valid PDF 1.4 binaries', () => {
  assert.equal(sanitizePdfFilename('code-exporter'), 'omnitool-code-exporter-report.pdf');
  assert.equal(
    sanitizePdfFilename('loan-calc', 'Báo cáo Khoản Vay 2026'),
    'omnitool-bao-cao-khoan-vay-2026-report.pdf'
  );

  const normalized = normalizePdfReport({
    toolId: 'word-counter',
    toolTitle: 'Đếm từ & Ký tự',
    metrics: [{ label: 'Words', value: '128' }],
    sections: [{ heading: 'Input Text', content: 'Hello OmniTool PDF Studio', mono: true }],
  });
  assert.equal(normalized.metrics.length, 1);
  assert.equal(normalized.sections[0].heading, 'Input Text');
  assert.equal(normalized.documentId, 'OMNI-WORD-COU-2026');

  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
  const pdfBytes = buildPdfFromJpegPages(
    [{ jpegBytes: fakeJpeg, widthPx: 1240, heightPx: 1754 }],
    'Đếm từ & Ký tự Report'
  );
  const pdfText = new TextDecoder('latin1').decode(pdfBytes);
  assert.ok(pdfText.startsWith('%PDF-1.4\n'));
  assert.ok(pdfText.includes('/Type /Catalog'));
  assert.ok(pdfText.includes('/MediaBox [0 0 595.28 841.89]'));
  assert.ok(pdfText.includes('/Filter /DCTDecode'));
  assert.ok(pdfText.includes('xref\n0 7\n'));
  assert.ok(pdfText.trimEnd().endsWith('%%EOF'));
});

test('Android Studio project generator produces valid Kotlin MainActivity, Manifest, and Gradle files', () => {
  assert.equal(sanitizeAndroidPackageId('Com.OmniTool.ỨngDụng2026!!'), 'com.omnitool.ungdung2026');
  assert.equal(sanitizeAndroidPackageId('invalid'), 'com.omnitool.saas2026');

  const files = generateAndroidStudioProjectFiles({
    appName: 'OmniTool 2026',
    packageId: 'vn.omnitool.studio',
    versionName: '2.6.0',
    versionCode: 26,
    hostUrl: 'https://omnitool.app',
    themeColor: '#09090B',
  });
  assert.ok(files['app/src/main/AndroidManifest.xml'].includes('package="vn.omnitool.studio"'));
  assert.ok(files['app/build.gradle.kts'].includes('applicationId = "vn.omnitool.studio"'));
  assert.ok(files['app/src/main/java/vn/omnitool/studio/MainActivity.kt'].includes('package vn.omnitool.studio'));
  assert.ok(files['capacitor.config.json'].includes('"appId": "vn.omnitool.studio"'));
  assert.ok(files['twa-manifest.json'].includes('"packageId": "vn.omnitool.studio"'));
});


import {
  extractCleanMediaUrl,
  extractYouTubeId,
  isTikTokUrl,
  isWebpageUrl,
  fixTikWmUrl,
  isPlaceholderMediaTitle,
  cleanSearchQueries,
  inferDurationFromTitle,
} from '../../server';

test('YouTube and TikTok URL parsers recognize watch, shorts, youtu.be, and TikTok URLs accurately', () => {
  assert.equal(extractYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeId('https://youtu.be/jNQXAC9IVRw?si=abc'), 'jNQXAC9IVRw');
  assert.equal(extractYouTubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeId('https://example.com/not-youtube'), null);

  // Verify pasting a new URL onto an existing URL extracts the newly pasted URL
  assert.equal(
    extractCleanMediaUrl('https://www.youtube.com/watch?v=CHxps1Fznn0https://youtu.be/1M7JVSFTOus'),
    'https://youtu.be/1M7JVSFTOus'
  );
  assert.equal(
    extractYouTubeId('https://www.youtube.com/watch?v=CHxps1Fznn0https://youtu.be/1M7JVSFTOus'),
    '1M7JVSFTOus'
  );
  assert.equal(
    extractCleanMediaUrl(
      'https://www.youtube.com/watch?v=CHxps1Fznn0https://www.tiktok.com/@tiktok/video/7106594312292453675'
    ),
    'https://www.tiktok.com/@tiktok/video/7106594312292453675'
  );

  assert.equal(isTikTokUrl('https://www.tiktok.com/@tiktok/video/7106594312292453675'), true);
  assert.equal(isTikTokUrl('https://vt.tiktok.com/ZSN12345/'), true);
  assert.equal(isTikTokUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), false);

  assert.equal(isWebpageUrl('https://www.tiktok.com/@tiktok/video/7106594312292453675'), true);
  assert.equal(isWebpageUrl('https://vt.tiktok.com/ZSN12345/'), true);
  assert.equal(isWebpageUrl('yt-auto:dQw4w9WgXcQ'), true);
  assert.equal(isWebpageUrl('tk-auto:7106594312292453675'), true);
  assert.equal(isWebpageUrl('https://v19-ies-music.tiktokcdn-us.com/audio.mp3'), false);

  assert.equal(fixTikWmUrl('/media/music/123.mp3'), 'https://www.tikwm.com/media/music/123.mp3');
  assert.equal(fixTikWmUrl('https://v19.tiktokcdn.com/play.mp4'), 'https://v19.tiktokcdn.com/play.mp4');

  assert.equal(isPlaceholderMediaTitle('YouTube Media (dQw4w9WgXcQ)'), true);
  assert.equal(isPlaceholderMediaTitle('TikTok Video #7106594312292453675'), true);
  assert.equal(isPlaceholderMediaTitle('Giá Như Anh Là Em Remix'), false);

  const queries = cleanSearchQueries('NHÌN EM LẦN CUỐI X EM NÀO CÓ TỘI | QIZ X CUONWGF', 'Qiz remix');
  assert.ok(queries.length >= 3);
  assert.ok(queries.some((q: string) => q.includes('NHÌN EM LẦN CUỐI')));

  const longQueries = cleanSearchQueries('Giá Như Anh Là Em Nonstop 45 Phút', 'Qiz remix', 2700);
  assert.ok(longQueries.some((q: string) => q.toLowerCase().includes('nonstop')));

  assert.equal(inferDurationFromTitle('Nhạc Trẻ Remix 45 Phút Cực Căng', 240), 2700);
  assert.equal(inferDurationFromTitle('Nonstop VinaHouse 1 Tiếng Hay Nhất', 240), 3600);
  assert.equal(inferDurationFromTitle('Liên Khúc Remix 1h15p', 240), 3900);
  assert.equal(inferDurationFromTitle('Nonstop Nhạc Sàn Cực Mạnh', 240), 2700);
});

import {
  solarToLunarVN,
  lunarToSolarVN,
  getLunarDayDetails,
  computeGroupExpenseReport,
  GroupExpenseItem,
} from './logic';

test('Perpetual Lunar-Solar Calendar converts Vietnamese dates, Can Chi, and Auspicious Hours accurately', () => {
  // Tết Nguyên Đán Bính Ngọ 2026 falls on Solar 17/02/2026 = Lunar 01/01/2026
  const tet2026 = solarToLunarVN(17, 2, 2026);
  assert.equal(tet2026.day, 1);
  assert.equal(tet2026.month, 1);
  assert.equal(tet2026.year, 2026);
  assert.equal(tet2026.leap, false);

  // Round-trip Lunar -> Solar conversion
  const backToSolar = lunarToSolarVN(1, 1, 2026, false);
  assert.deepEqual(backToSolar, { day: 17, month: 2, year: 2026 });

  const details = getLunarDayDetails(17, 2, 2026);
  assert.equal(details.canChiYear, 'Bính Ngọ');
  assert.equal(details.auspiciousHours.length, 6);
  assert.ok(details.holiday?.includes('Tết Nguyên Đán'));
  assert.ok(details.goodFor.length > 0);
  assert.ok(details.avoidFor.length > 0);
});

test('computeGroupExpenseReport calculates consumedShare (damage), fund balance, and minimum debt transfers', () => {
  const members = [
    { id: 'm1', name: 'Minh', fundContribution: 500000 },
    { id: 'm2', name: 'Lan', fundContribution: 500000 },
    { id: 'm3', name: 'Hùng', fundContribution: 0 },
  ];
  const expenses: GroupExpenseItem[] = [
    {
      id: 'e1',
      title: 'Khách sạn Đà Lạt',
      category: 'hotel' as const,
      amount: 900000,
      paidById: 'FUND',
      splitMode: 'equal' as const,
      participantIds: ['m1', 'm2', 'm3'],
      exactAmounts: {},
      shares: {},
      note: '',
      createdAt: '2026-11-06',
    },
    {
      id: 'e2',
      title: 'Ăn tối BBQ',
      category: 'food' as const,
      amount: 600000,
      paidById: 'm1',
      splitMode: 'exact' as const,
      participantIds: ['m1', 'm2', 'm3'],
      exactAmounts: { m1: 150000, m2: 150000, m3: 300000 },
      shares: {},
      note: '',
      createdAt: '2026-11-06',
    },
  ];

  const report = computeGroupExpenseReport(members, expenses, []);
  assert.equal(report.totalSpent, 1500000);
  assert.equal(report.totalFundContribution, 1000000);
  assert.equal(report.totalPaidFromFund, 900000);
  assert.equal(report.fundRemaining, 100000);

  // Consumed share (thiệt hại):
  // Minh: 300k (hotel) + 150k (BBQ) = 450k. Paid out: 500k (fund) + 600k (BBQ) = 1,100k -> Net: +650k
  // Lan: 300k (hotel) + 150k (BBQ) = 450k. Paid out: 500k (fund) = 500k -> Net: +50k
  // Hùng: 300k (hotel) + 300k (BBQ) = 600k. Paid out: 0 -> Net: -600k
  // Notice remaining 100k in FUND is still held by the group fund, and debtors owe creditors directly.
  const minh = report.memberSummaries.find((m) => m.memberId === 'm1')!;
  const lan = report.memberSummaries.find((m) => m.memberId === 'm2')!;
  const hung = report.memberSummaries.find((m) => m.memberId === 'm3')!;

  assert.equal(minh.consumedShare, 450000);
  assert.equal(lan.consumedShare, 450000);
  assert.equal(hung.consumedShare, 600000);
  assert.equal(hung.netBalance, -600000);
  assert.ok(report.transfers.length >= 1);
  assert.equal(report.transfers[0].fromId, 'm3');
});

import {
  numberToVietnameseWords,
  calculateCommerceMargin,
  calculateDoubleDiscount,
} from './logic';

test('Smart Scientific & Financial Calculator functions evaluate accurately', () => {
  assert.equal(safeEval('sqrt(144) + gcd(24, 36) + 5!'), 12 + 12 + 120);
  assert.equal(safeEval('lcm(12, 18) + ncr(5, 2)'), 36 + 10);
  assert.ok(Math.abs(safeEval('sin(30)', { angleUnit: 'deg' }) - 0.5) < 1e-9);
  assert.equal(safeEval('2 * A + B', { vars: { A: 500, B: 250 } }), 1250);

  const words = numberToVietnameseWords(1250000);
  assert.equal(words, 'Một triệu hai trăm năm mươi nghìn');
});

test('13-category Unit Converter handles Vietnamese land, SJC gold, and fuel economy', () => {
  // 1 Lượng vàng = 10 Chỉ vàng = 37.5g
  assert.equal(convertUnitValue('weight', 1, 'luong_vang', 'chi_vang'), 10);
  assert.equal(convertUnitValue('weight', 2, 'luong_vang', 'g'), 75);
  // 1 Công đất Nam Bộ = 1000 m²
  assert.equal(convertUnitValue('area', 2.5, 'cong_nam_bo', 'm²'), 2500);
  // Fuel reciprocal: 20 km/L = 5 L/100km
  assert.equal(convertUnitValue('fuel', 20, 'km/L', 'L/100km'), 5);
});

test('Smart Loan Prepayment, Double Discount, and Commerce Margin compute accurately', () => {
  const loanWithPrepay = calculateLoanSchedule(120000000, 8, 24, 'flat', {
    promoMonths: 6,
    floatingRate: 11,
    extraMonthlyPayment: 5000000,
  });
  assert.ok(loanWithPrepay.monthsSaved > 0);
  assert.ok(loanWithPrepay.interestSaved > 0);

  const disc = calculateDoubleDiscount(1000000, 20, 10, 50000, 8);
  // 1,000,000 -> -20% = 800,000 -> -10% = 720,000 -> -50,000 = 670,000 -> +8% VAT = 723,600
  assert.equal(Math.round(disc.netAfterDiscount), 670000);
  assert.equal(Math.round(disc.finalPayable), 723600);

  const margin = calculateCommerceMargin(100000, 200000, 10, 20000);
  // Revenue 200k - COGS 100k - Fee 20k - Ads 20k = 60k net profit
  assert.equal(margin.netProfit, 60000);
  assert.equal(margin.netMarginPercent, 30);
});

import {
  analyzeSmartMediaInput,
  parseFlexibleTimecode,
  formatTimecodeMMSS,
  parseSmartTrackMetadata,
  estimateMediaFileSize,
  buildCustomMediaFilename,
} from './logic';

test('Smart Media Studio helpers detect URLs vs keywords, parse timecodes, and estimate bitrates accurately', () => {
  const yt = analyzeSmartMediaInput('https://www.youtube.com/watch?v=CHxps1Fznn0&t=1m30s');
  assert.equal(yt.kind, 'youtube-watch');
  assert.equal(yt.mediaId, 'CHxps1Fznn0');
  assert.equal(yt.timestampSec, 90);

  const shorts = analyzeSmartMediaInput('https://www.youtube.com/shorts/dQw4w9WgXcQ');
  assert.equal(shorts.kind, 'youtube-shorts');

  const tk = analyzeSmartMediaInput('https://www.tiktok.com/@tiktok/video/7106594312292453675');
  assert.equal(tk.kind, 'tiktok-video');
  assert.equal(tk.platform, 'tiktok');

  const kw = analyzeSmartMediaInput('Nhìn Em Lần Cuối Remix Qiz');
  assert.equal(kw.kind, 'search-keyword');
  assert.equal(kw.isUrl, false);

  assert.equal(parseFlexibleTimecode('02:35'), 155);
  assert.equal(parseFlexibleTimecode('1:05:10'), 3910);
  assert.equal(parseFlexibleTimecode('15p30s'), 930);
  assert.equal(formatTimecodeMMSS(155), '02:35');
  assert.equal(formatTimecodeMMSS(3910), '1:05:10');

  const meta = parseSmartTrackMetadata(
    'NHÌN EM LẦN CUỐI REMIX [Official MV] #remix #tiktok | QIZ X CUONWGF',
    'YouTube Studio'
  );
  assert.equal(meta.cleanTitle, 'NHÌN EM LẦN CUỐI REMIX');
  assert.equal(meta.cleanArtist, 'QIZ X CUONWGF');
  assert.equal(meta.versionTag, 'Club Remix');

  const est320 = estimateMediaFileSize(300, 'mp3-320', 'audio');
  assert.ok(est320.bytes > 11_000_000);
  assert.ok(est320.sizeLabel.includes('MB'));

  const fn = buildCustomMediaFilename(
    'artist-title',
    { title: 'Giá Như Anh Là Em', artist: 'Qiz Remix', dspLabel: 'BassBoost' },
    'mp3'
  );
  assert.equal(fn, 'Qiz-Remix_Gia-Nhu-Anh-La-Em_BassBoost.mp3');
});

import {
  computeCrc16Ccitt,
  sanitizeTransferNote,
  buildVietQrEmvPayload,
  buildVietQrImageUrl,
} from './logic';

test('VietQR EMVCo Napas 247 payload and CRC16-CCITT helpers generate valid banking payloads', () => {
  // Standard ASCII check string "123456789" has CRC-16/CCITT-FALSE = 29B1
  assert.equal(computeCrc16Ccitt('123456789'), '29B1');

  assert.equal(sanitizeTransferNote('Ủng hộ OmniTool 2026!'), 'UNG HO OMNITOOL 2026');

  const emv = buildVietQrEmvPayload({
    bankBin: '970422',
    accountNo: '0888999666',
    amount: 50000,
    note: 'Ủng hộ cà phê',
  });
  assert.ok(emv.startsWith('00020101021238'));
  assert.ok(emv.includes('A000000727'));
  assert.ok(emv.includes('QRIBFTTA'));
  assert.ok(emv.includes('5303704'));
  assert.ok(emv.includes('540550000'));
  assert.ok(emv.includes('5802VN'));
  assert.ok(emv.includes('UNG HO CA PHE'));
  assert.equal(emv.slice(-4), computeCrc16Ccitt(emv.slice(0, -4)));

  const qrUrl = buildVietQrImageUrl({
    bankCode: 'MB',
    accountNo: '0888999666',
    accountName: 'Nguyễn Nhật Duy',
    amount: 50000,
    note: 'Ủng hộ OmniTool',
  });
  assert.ok(qrUrl.startsWith('https://img.vietqr.io/image/MB-0888999666-compact2.png?'));
  assert.ok(qrUrl.includes('amount=50000'));
  assert.ok(qrUrl.includes('accountName=NGUYEN+NHAT+DUY'));
});
