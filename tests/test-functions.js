// Functional tests for the EXIF Scrambler web core (run: node tests/test-functions.js)
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];

// ---- DOM stubs ----
function makeEl(id) {
  const el = {
    id, checked: id === '#optScrambleName', disabled: false, textContent: '',
    innerHTML: '', files: [], value: '', dataset: {}, style: {},
    listeners: {},
    classList: { _s: new Set(), add(c){this._s.add(c);}, remove(c){this._s.delete(c);},
      toggle(c, on){ on ? this._s.add(c) : this._s.delete(c); }, contains(c){return this._s.has(c);} },
    addEventListener(ev, fn){ (this.listeners[ev] = this.listeners[ev] || []).push(fn); },
    click(){ this.clicked = true; (this.listeners.click || []).forEach(f => f({ preventDefault(){} })); },
    querySelectorAll(){ return []; },
    append(){}, remove(){},
  };
  return el;
}
const els = {};
global.document = {
  querySelector(sel){ return els[sel] = els[sel] || makeEl(sel); },
  createElement(tag){
    if (tag === 'canvas') {
      return { width: 0, height: 0,
        getContext(){ return { fillStyle: '', fillRect(){}, drawImage(){},
          createLinearGradient(){ return { addColorStop(){} }; },
          beginPath(){}, arc(){}, fill(){}, moveTo(){}, lineTo(){}, closePath(){} }; },
        toBlob(cb, mime){
          // Simulate a browser that cannot encode WebP: it returns PNG instead.
          const type = mime === 'image/webp' ? 'image/png' : mime;
          const bytes = type === 'image/jpeg'
            ? new Uint8Array([0xFF,0xD8,0xFF,0xDA,0,8,1,1,0,0,63,0,0x11,0xFF,0xD9])
            : new Uint8Array([0x89,0x50,0x4E,0x47,13,10,26,10,0,0,0,0,0x49,0x45,0x4E,0x44,0,0,0,0]);
          cb(new Blob([bytes], { type }));
        } };
    }
    return makeEl(tag);
  },
  body: makeEl('body'),
};
global.window = global;
const winListeners = {};
global.addEventListener = (ev, fn) => { (winListeners[ev] = winListeners[ev] || []).push(fn); };
let urlN = 0;
URL.createObjectURL = () => 'blob:test-' + (++urlN);
URL.revokeObjectURL = () => {};
global.alert = (m) => { throw new Error('alert: ' + m); };
global.createImageBitmap = async () => ({ width: 4, height: 3 });

eval(script.replace('"use strict";', '') + '\nglobal.entries = entries;'); // expose for testing

const enc = new TextEncoder();
const has = (b, s) => Buffer.from(b).includes(s);
let fails = 0, total = 0;
const check = (name, cond) => { total++; console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); if (!cond) fails++; };

(async () => {
  // wiring
  check('pick/demo/zip/clear wired',
    els['#pick'].listeners.click && els['#demoBtn'].listeners.click &&
    els['#zipBtn'].listeners.click && els['#clearBtn'].listeners.click);
  check('drag/drop/paste wired',
    els['#drop'].listeners.drop && winListeners.paste && winListeners.drop);
  check('offline: no external fonts/network refs',
    !/fonts\.googleapis|fonts\.gstatic|fetch\(|XMLHttpRequest/.test(html));
  check('logo embedded in page', html.includes('brand-logo') && html.includes('data:image/jpeg;base64,'));

  // synthetic files with metadata
  const seg = (m, p) => { const o = new Uint8Array(4 + p.length); o[0]=255; o[1]=m;
    o[2]=(p.length+2)>>8; o[3]=(p.length+2)&255; o.set(p,4); return o; };
  const scanData = new Uint8Array([255,218,0,8,1,1,0,0,63,0, 0x11,0x22,255,0,0x33, 255,217]);
  const jpeg = concat([new Uint8Array([255,216]),
    seg(0xE0, concat([enc.encode('JFIF\0'), new Uint8Array(9)])),
    seg(0xE1, concat([enc.encode('Exif\0\0'), buildDemoExif()])),
    seg(0xE1, enc.encode('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>Demo City</x:xmpmeta>')),
    seg(0xED, enc.encode('Photoshop 3.0\0IPTCSECRET')),
    seg(0xFE, enc.encode('secret spot comment')),
    seg(0xDB, new Uint8Array(65)), scanData, enc.encode('TRAILINGSECRET')]);

  const chunk = (t, d) => { const o = new Uint8Array(12 + d.length);
    o[0]=d.length>>24; o[1]=d.length>>16; o[2]=d.length>>8; o[3]=d.length;
    o.set(enc.encode(t),4); o.set(d,8); return o; };
  const png = concat([new Uint8Array([137,80,78,71,13,10,26,10]),
    chunk('IHDR', new Uint8Array(13)), chunk('tEXt', enc.encode('Author\0Secret Person')),
    chunk('eXIf', buildDemoExif()), chunk('iCCP', enc.encode('Profile\0secretprofile')),
    chunk('tIME', new Uint8Array([7,234,12,25,1,2,3])), chunk('IDAT', new Uint8Array([1,2,3])),
    chunk('IEND', new Uint8Array(0)), enc.encode('TRAILINGSECRET')]);

  const wchunk = (t, d) => { const o = new Uint8Array(8 + d.length + (d.length % 2));
    o.set(enc.encode(t),0); o[4]=d.length; o[5]=d.length>>8; o.set(d,8); return o; };
  const vp8x = new Uint8Array(10); vp8x[0] = 0x20|0x08|0x04;
  const webpBody = concat([wchunk('VP8X', vp8x), wchunk('ICCP', enc.encode('secretprofile')),
    wchunk('EXIF', buildDemoExif()), wchunk('XMP ', enc.encode('<x:xmpmeta>Demo City</x:xmpmeta>')),
    wchunk('VP8L', new Uint8Array([0x2f,1,2,3]))]);
  const webpHead = new Uint8Array(12); webpHead.set(enc.encode('RIFF'),0); webpHead.set(enc.encode('WEBP'),8);
  const riffSize = 4 + webpBody.length; webpHead[4]=riffSize&255; webpHead[5]=riffSize>>8;
  const webp = concat([webpHead, webpBody]);

  const sub = (d) => concat([new Uint8Array([d.length]), d, new Uint8Array([0])]);
  const gif = concat([enc.encode('GIF89a'), new Uint8Array([1,0,1,0,0,0,0]),
    new Uint8Array([0x21,0xFE]), sub(enc.encode('secret comment')),
    new Uint8Array([0x21,0xFF,11]), enc.encode('XMP DataXMP'), sub(enc.encode('<x:xmpmeta>Demo</x:xmpmeta>')),
    new Uint8Array([0x21,0xFF,11]), enc.encode('NETSCAPE2.0'), new Uint8Array([3,1,0,0,0]),
    new Uint8Array([0x2C,0,0,0,0,1,0,1,0,0,2,1,0x44,0]),
    new Uint8Array([0x3B]), enc.encode('TRAILINGSECRET')]);

  // format detection + scan
  check('detectFormat jpeg/png/webp/gif/bmp/other',
    detectFormat(jpeg)==='jpeg' && detectFormat(png)==='png' && detectFormat(webp)==='webp' &&
    detectFormat(gif)==='gif' && detectFormat(new Uint8Array([0x42,0x4D,0]))==='bmp' &&
    detectFormat(new Uint8Array([1,2,3,4]))==='other');
  const demoScan = scanMetadata(jpeg);
  check('EXIF GPS + camera fields parsed',
    demoScan.hasGps && demoScan.fields.some(f => /model|make/i.test(f.name)) &&
    demoScan.fields.some(f => f.section === 'GPS'));

  // byte scrubbers
  let out = scrubJpeg(jpeg);
  check('jpeg scrub clean + scan preserved',
    scanMetadata(out).blocks.length===0 && !has(out,'secret') && !has(out,'Demo') &&
    !has(out,'Exif') && !has(out,'JFIF') && !has(out,'IPTCSECRET') && !has(out,'TRAILING') &&
    has(out, Buffer.from([0x11,0x22,255,0,0x33,255,217])));
  out = scrubPng(png);
  check('png scrub clean + IDAT kept',
    scanMetadata(out).blocks.length===0 && !has(out,'Secret') && !has(out,'secretprofile') &&
    !has(out,'TRAILING') && has(out,'IDAT') && has(out,'IHDR'));
  out = scrubWebp(webp);
  check('webp scrub clean + flags/RIFF fixed',
    scanMetadata(out).blocks.length===0 && !has(out,'secretprofile') && !has(out,'Demo') &&
    has(out,'VP8L') && (out[20] & (0x20|0x08|0x04))===0 &&
    (out[4]|out[5]<<8) === out.length-8);
  out = scrubGif(gif);
  check('gif scrub clean + loop kept',
    scanMetadata(out).blocks.length===0 && !has(out,'secret') && !has(out,'Demo') &&
    !has(out,'TRAILING') && has(out,'NETSCAPE'));

  // filenames
  check('scrambledName pattern', /^IMG_[A-Z2-9]{8}\.jpg$/.test(scrambledName('jpg')));
  check('cleanOriginalName', cleanOriginalName('My Photo!.jpeg','jpg') === 'My Photo-clean.jpg');

  // processFile end-to-end (lossless)
  document.querySelector('#optDeep'); document.querySelector('#optScrambleName');
  els['#optDeep'].checked = false; els['#optScrambleName'].checked = true;
  await addFiles([new File([jpeg],'IMG_20261226_GPS.jpg',{type:'image/jpeg'}),
                  new File([png],'shot.png',{type:'image/png'}),
                  new File([webp],'shot.webp',{type:'image/webp'}),
                  new File([gif],'anim.gif',{type:'image/gif'}),
                  new File(['not an image'],'notes.txt',{type:'text/plain'})]);
  check('addFiles filters non-images, processes 4', entries.length === 4);
  check('all entries verified clean',
    entries.every(e => !e.error && e.verify.blocks.length===0 && e.verify.fields.length===0));
  check('scrambled output names', entries.every(e => /^IMG_[A-Z2-9]{8}\.(jpg|png|webp|gif)$/.test(e.outName)));
  check('render stats + cards + GPS badge',
    String(els['#statFiles'].textContent)==='4' &&
    els['#files'].innerHTML.includes('GPS location removed') &&
    els['#files'].innerHTML.includes('Download clean copy') &&
    els['#files'].innerHTML.includes('Verified'));
  check('toolbar/stats shown, zip enabled',
    els['#toolbar'].classList.contains('show') && els['#zipBtn'].disabled === false);

  // single save + ZIP via Android bridge
  const saved = [];
  global.AndroidBridge = { saveFile(name, mime, b64){ saved.push({name, mime, bytes: Buffer.from(b64,'base64')}); } };
  check('nativeSaveAvailable (Android)', nativeSaveAvailable() === true);
  await saveEntry(entries[0]);
  check('single download via bridge', saved.length===1 && saved[0].name===entries[0].outName && saved[0].bytes.length===entries[0].outSize);
  await downloadZip();
  const zip = saved[1];
  check('zip download via bridge', !!zip && zip.name==='scrubbed-photos.zip' && zip.mime==='application/zip');
  fs.writeFileSync('/tmp/scrubbed-test.zip', zip.bytes);
  check('zip signatures + all names inside',
    zip.bytes.readUInt32LE(0)===0x04034b50 && entries.every(e => zip.bytes.includes(e.outName)));
  check('crc32 known value', crc32(enc.encode('123456789')) === 0xCBF43926);
  delete global.AndroidBridge;

  // deep scrub (re-encode) + webp->png fallback naming
  els['#optDeep'].checked = true;
  await processFile(new File([webp],'deep.webp',{type:'image/webp'}));
  check('deep scrub re-encodes, actual format named',
    !entries[0].error && entries[0].method.includes('Deep scrub') && entries[0].outName.endsWith('.png'));
  els['#optDeep'].checked = false;

  // scramble-name off
  els['#optScrambleName'].checked = false;
  await processFile(new File([jpeg],'holiday.jpg',{type:'image/jpeg'}));
  check('scramble off keeps clean name', entries[0].outName === 'holiday-clean.jpg');
  els['#optScrambleName'].checked = true;

  // demo photo
  const demo = await makeDemoPhoto();
  const demoBytes = new Uint8Array(await demo.arrayBuffer());
  check('demo photo carries fake EXIF+GPS+XMP+comment',
    scanMetadata(demoBytes).hasGps && has(demoBytes,'Demo') && has(demoBytes,'secret spot'));
  await processFile(demo);
  check('demo photo scrubs clean', !entries[0].error && entries[0].verify.blocks.length===0);

  // clear all
  els['#clearBtn'].listeners.click.forEach(f => f());
  check('clear all empties entries + hides toolbar',
    entries.length===0 && !els['#toolbar'].classList.contains('show') && els['#zipBtn'].disabled===true);

  console.log(fails ? `\n${fails}/${total} FAILURES` : `\nALL ${total} TESTS PASSED`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error('ERROR', e); process.exit(1); });
