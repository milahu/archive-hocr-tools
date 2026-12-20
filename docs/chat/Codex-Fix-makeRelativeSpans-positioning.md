# Fix makeRelativeSpans positioning

> fix the javascript function makeRelativeSpans in hocr/data/makeRelativeSpans.js
>
> problems with the current implementation:
>
> 1. the final word positions are slightly wrong, probably because of accumulated rounding errors. the first word of a paragraph has the correct position, but following words start drifting to the left (their X positions are smaller than expected)
> 2. selecting final words creates ugly selection rectangles in chrome. this is a chrome bug (text-selection has too much height in spans with relative positions [https://groups.google.com/a/chromium.org/g/chromium-discuss/c/JKN3cuHp-l8](https://groups.google.com/a/chromium.org/g/chromium-discuss/c/JKN3cuHp-l8))
>
> ideally, makeRelativeSpans should work something like this:
>
> 1. as soon as possible, prevent rendering the page text, probably by setting `style="display:none"` on the `<div class="page">` element
> 2. let the browser render word by word. as soon as a word is rendered, compare its actual absolute position to its expected absolute position, and if necessary move the word to reach its expected absolute position
>
> my fear is that this back-and-forth between the browser's rendering engine and javascript and CSS is quite wasteful in terms of CPU time, so maybe we will have to add some optimizations to make this more efficient, for example we can let the browser render batches of words (we can render multiple paragraphs in parallel, because the first word of each paragraph always has the correct position)
>
> currently, the generated XHTML code of a page looks like this. `<div class="p">` are paragraphs, `<span>` are words, lines are separated by `<br/>`
> ```xml
> <?xml version="1.0" encoding="UTF-8"?>
> <!DOCTYPE html>
> <html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en" lang="en">
> <head>
> <title> (page 100)</title>
> <meta name="generator" content="hocr-to-epub-fxl 1cbb5b1" />
> <!-- canonical URL of this file -->
> <link rel="canonical" href="https://milahu.github.io/OEBPS/100.xhtml"/>
> <style type="text/css">
> /* ... */
> </style>
> <script type="application/javascript" class="pragma-once">
> // <![CDATA[
> function makeRelativeSpans(e=1,t=1){ /* ... */ }
> let joinLines = 1;
> let addSoftHyphens = 1;
> document.addEventListener('DOMContentLoaded', () => makeRelativeSpans(joinLines, addSoftHyphens));
> const pageBase="100",pageWidth=1760,pageHeight=2598;
> let z;
> function fitToWidth(){
> if(!outerWidth)return requestAnimationFrame(fitToWidth);
> const z2=Math.round(outerWidth/innerWidth*100)/100;
> if(z==z2)return;
> z=z2;
> const s=(document.body.clientWidth)/pageWidth*z,
> l=Math.max(0,Math.round((document.body.clientWidth-pageWidth*s)/2)),
> p=document.getElementById(`page-${pageBase}`);
> p.style.transform=`scale(${s})`;
> p.style.marginLeft=`${l}px`;
> document.body.style.height=`${pageHeight*s}px`;
> document.body.style.overflowX=z<=1?"hidden":"auto";
> }
> window.addEventListener("load", fitToWidth);
> window.addEventListener("resize", fitToWidth);
> // ]]>
> </script>
> </head>
> <body>
> <div class="page even" id="page-100" style="width: 1760px; height: 2598px">
> <img class="page" alt="" src="images/100.avif" style="width: 1760px; height: 2598px"/>
> <div class="p" style="left:225px;top:774.5px;font-size:16px">
> <span style="left:225px;top:774.5px;font-size:17.0px;transform:scaleX(0.8467789386638679)">151</span><span style="left:0px;font-size:10px"><br/><br/></span>
> </div>
> <div class="p" style="left:222.5px;top:1308px;font-size:16px">
> <span style="left:222.5px;top:1308px;font-size:17px;transform:scaleX(1.0096210422530731)">152</span><span style="left:0.0px;font-size:10px"><br/><br/></span>
> </div>
> <div class="p" style="left:222.5px;top:2053.5px;font-size:16px">
> <span style="left:222.5px;top:2053.5px;font-size:17.5px;transform:scaleX(0.9174989379368941)">153</span><span style="left:0.0px;font-size:10px"><br/><br/></span>
> </div>
> <!-- ... -->
> ```

<details><summary>6 previous messages</summary>

> I’ll check how the XHTML and CSS position words, then test the fix in a browser if one is available.
>
> <details><summary>Ran 5 commands, searched the web</summary>
>
> - Ran `cat hocr/data/makeRelativeSpans.js; ls hocr/data; git status --short; which chromium google-chrome firefox; rg -n 'makeRelativeSpans|relative.spans' | head -40`
>
> - Ran `sed -n '750,860p' bin/hocr-to-epub-fxl; cat hocr/data/{makeRelativeSpans.min.js.sh,terser.config.json}; command -v terser; command -v node; python -c 'import playwright'; grep -m3 '<span style=' docs/0009.xhtml | cut -c1-400`
>
> - Ran `find /nix/store /home/user -name terser -type f 2>/dev/null | head; rg -n 'nbsp|160;|<span|</span>' bin/hocr-to-epub-fxl | tail -25; chromium --headless --no-sandbox --disable-gpu --dump-dom about:blank 2>&1 | tail -4`
>
> - Ran `rg -n 'nbsp|160;|<span|</span>' bin/hocr-to-epub-fxl | tail -25; timeout 6 chromium --headless --no-sandbox --disable-gpu --user-data-dir=/tmp/hocr-profile --dump-dom about:blank 2>&1 | tail -5; npm cache ls terser | head; ls /nix/store/*terser*/bin/terser`
>
> - Ran `/run/current-system/sw/bin/bash -lc 'chromium --headless --no-sandbox --disable-gpu --user-data-dir=/tmp/hocr-profile --dump-dom about:blank 2>&1 | tail -3; npm install --prefix /tmp/hocr-test terser playwright-core --no-audit --no-fund'`
>
> Searched the web for `https://groups.google.com/a/chromium.org/g/chromium-discuss/c/JKN3cuHp-l8`
>
> </details>
>
> The current function estimates every word and space from a fixed font ratio. I’ll replace that running estimate with one batch of browser measurements. The [Chromium report](https://groups.google.com/a/chromium.org/g/chromium-discuss/c/JKN3cuHp-l8) also points to vertical offsets as the cause of the tall highlights.
>
> <details><summary>Ran 4 commands</summary>
>
> - Ran `ls /nix/store/*terser*/bin/terser; command -v esbuild; ls -l $(which chromium); ls /nix/store/*chromium*/libexec/chromium/chromium; find ~/.local ~/.npm /nix/store -name 'terser*' 2>/dev/null | head -15`
> - Ran `ulimit -c 0; timeout 5 chromium --headless --disable-crashpad-for-testing --no-sandbox --disable-gpu --user-data-dir=/tmp/hocr-profile2 --dump-dom about:blank 2>&1 | tail -6; git status --short | grep core`
> - Ran `sed -n '1068,1116p' bin/hocr-to-epub-fxl; ls /nix/store/*terser*/bin/terser | head -1 | xargs -n1 sh -c '"$0" --version'`
> - Ran `cat > hocr/data/makeRelativeSpans.js <<'EOF'
> function makeRelativeSpans(joinLines=1, addSoftHyphens=1) {
>   // Keep words inline so browser searches can cross word and line boundaries.
>   const paragraphs = [];
>   const isBreak = span => span?.firstElementChild?.localName === "br";
>
>   for (const container of document.querySelectorAll("div.p")) {
>     const words = [];
>     paragraphs.push({container, words});
>     const originX = parseFloat(container.style.left || 0);
>     const originY = parseFloat(container.style.top || 0);
>     container.style.position = "absolute";
>     container.style.whiteSpace = "nowrap";
>
>     const spans = container.querySelectorAll("span");
>     for (let i = 0; i < spans.length; i++) {
>       const span = spans[i];
>       const style = span.style;
>       style.position = "relative";
>       style.display = "inline";
>       style.verticalAlign = "top";
>
>       if (isBreak(span)) {
>         if (joinLines && i + 1 < spans.length) span.remove();
>         else style.left = style.top = "0px";
>         continue;
>       }
>
>       const x = parseFloat(style.left || 0) - originX;
>       const y = parseFloat(style.top || 0) - originY;
>       words.push({span, x, y});
>       style.left = style.top = "0px";
>
>       // Clip Chrome's selection highlight to the displaced word's own box.
>       style.clipPath = "inset(0)";
>
>       let text = span.textContent.replace(/\xa0$/, "");
>       while (joinLines && isBreak(spans[i + 1]) && spans[i + 2] &&
>              !isBreak(spans[i + 2]) && text.endsWith("-") && !text.endsWith(" -")) {
>         // A hard hyphen at a line boundary is indistinguishable from a soft one.
>         spans[++i].remove();
>         const continuation = spans[++i];
>         text = text.slice(0, -1) + (addSoftHyphens ? "\xad" : "") +
>           continuation.textContent.replace(/\xa0$/, "");
>         continuation.remove();
>       }
>       if (span.textContent !== text) span.textContent = text;
>
>       // Inline text ignores scaleX. Approximate the requested glyph spacing
>       // with the font's zero advance, without using it to position other words.
>       const scale = style.transform.match(/scaleX\(([^)]+)\)/);
>       if (scale) style.letterSpacing = (parseFloat(scale[1]) - 1) + "ch";
>     }
>   }
>
>   function align() {
>     // Relative offsets don't affect the flow of subsequent words. Read the
>     // whole page before writing any offsets, so only one layout is needed.
>     // The synchronous passes finish before paint. display:none would prevent
>     // measurement, and hiding the page would also hide the scanned image.
>     for (const {container, words} of paragraphs) {
>       const origin = container.getBoundingClientRect();
>       // fitToWidth may already have scaled the page when a bundled font loads.
>       const page = container.closest("div.page");
>       const scale = page && parseFloat(page.style.width)
>         ? page.getBoundingClientRect().width / parseFloat(page.style.width) : 1;
>       if (!scale) continue;
>       for (const word of words) {
>         const rect = word.span.getBoundingClientRect();
>         word.dx = word.x - (rect.left - origin.left) / scale;
>         word.dy = word.y - (rect.top - origin.top) / scale;
>       }
>     }
>     for (const {words} of paragraphs) {
>       for (const {span, dx, dy} of words) {
>         if (dx) span.style.left = dx + "px";
>         if (dy) span.style.top = dy + "px";
>       }
>     }
>   }
>
>   align();
>   if (document.fonts?.status === "loading") {
>     document.fonts.ready.then(() => {
>       for (const {words} of paragraphs) {
>         for (const {span} of words) span.style.left = span.style.top = "0px";
>       }
>       align();
>     });
>   }
> }
> EOF
> PATH=/nix/store/ndx20jls1z88qh1wlx7xkz2i80wm5zkf-terser-5.51.2/bin:$PATH sh hocr/data/makeRelativeSpans.min.js.sh
> node --check hocr/data/makeRelativeSpans.min.js; git diff --check -- hocr/data; ls /nix/store/*/bin/*webkit* 2>/dev/null | head`
>
> </details>
>
> I’ve rebuilt the minified script that the EPUB generator embeds. Chromium couldn’t start inside the sandbox, and the request to run it outside was declined. I’ll check the positioning logic with simulated browser measurements and add a browser fixture for inspecting selection.
>
> <details><summary>Ran 3 commands</summary>
>
> - Ran `ls -d test*; git diff --stat -- hocr/data; cat hocr/data/makeRelativeSpans.min.js`
> - Ran `ls tests | head
> cat > /tmp/check-hocr.cjs <<'EOF'
> const assert = require('node:assert/strict');
> for (const file of process.argv.slice(2)) for (const join of [0,1]) for (const soft of [0,1]) {
>  const spans=['first\xa0','hy-','','phen','last',''].map((textContent,i)=>({
>  textContent,firstElementChild:textContent?null:{localName:'br'},
>  style:{left:100+i*40+'px',top:i<3?'50px':'140px',transform:'scaleX(0.9)'},
>  remove(){this.removed=true},
>  getBoundingClientRect(){return {left:20+i*15.25,top:30+(i>=3&&!join?14:0)}}}));
>  const container={style:{left:'100px',top:'50px'},querySelectorAll:()=>spans,closest:()=>({style:{width:'800px'},getBoundingClientRect:()=>({width:400})}),getBoundingClientRect:()=>({left:20,top:30})};
>  const document={querySelectorAll:()=>[container]};
>  eval(require('fs').readFileSync(file,'utf8')+';makeRelativeSpans(join,soft)');
>  assert.equal(spans[4].style.left,'38px');
>  assert.equal(spans[4].style.top,join?'90px':'62px');
>  assert.equal(spans[1].textContent,join?(soft?'hy\xadphen':'hyphen'):'hy-');
>  assert.equal(!!spans[2].removed,!!join);
>  assert.equal(!!spans[5].removed,false);
> }
> console.log('passed')
> EOF
> node /tmp/check-hocr.cjs hocr/data/makeRelativeSpans{,.min}.js`
> - Ran `cat > tests/makeRelativeSpans.html <<'EOF'
> <!doctype html>
> <meta charset="utf-8">
> <title>Relative OCR word positions and selection</title>
> <style>
>   .page { position: relative; transform: scale(.85); transform-origin: top left }
>   .p { font: 16px monospace }
>   span { position: absolute; line-height: 1 }
>   ::selection { background: gold }
> </style>
> <script src="../hocr/data/makeRelativeSpans.js"></script>
> <p id="result">Checking word positions…</p>
> <p>The gold highlight should hug each word, leaving the space between rows clear.
> Try searching for “across lines”.</p>
> <div class="page" style="width:600px;height:250px">
>   <div class="p" style="left:20.5px;top:15px">
>     <span style="left:20.5px;top:15px;font-size:23px;transform:scaleX(.9)">Search&nbsp;</span>
>     <span style="left:120px;top:15.5px;font-size:19.5px">across</span><span><br></span>
>     <span style="left:20.5px;top:110px;font-size:20px">lines</span>
>     <span style="left:117.5px;top:109px;font-size:22px">without</span>
>     <span style="left:240px;top:110px;font-size:17px">drift</span><span><br><br></span>
>   </div>
> </div>
> <script>
>   const page = document.querySelector(".page");
>   const targets = Array.from(page.querySelectorAll("span[style]"), span =>
>     [span, parseFloat(span.style.left), parseFloat(span.style.top)]);
>   makeRelativeSpans();
>   const origin = page.getBoundingClientRect();
>   const errors = targets.filter(([span, x, y]) => {
>     const rect = span.getBoundingClientRect();
>     return Math.abs(rect.left - origin.left - x * .85) > .05 ||
>            Math.abs(rect.top - origin.top - y * .85) > .05;
>   });
>   document.getElementById("result").textContent = errors.length
>     ? "Misplaced words: " + errors.map(([span]) => span.textContent).join(", ")
>     : "All word positions passed.";
>   getSelection().selectAllChildren(page.querySelector(".p"));
> </script>
> EOF
> git diff --check -- hocr/data; git status --short -- hocr/data tests/makeRelativeSpans.html`
>
> </details>
</details>

Updated `makeRelativeSpans.js` and rebuilt `makeRelativeSpans.min.js`.

- **Position drift:** Uses actual browser measurements instead of accumulated font-width estimates.
- **Chrome selection:** Applies `clip-path: inset(0)` to constrain selection highlights to individual word boxes.
- **Performance:** Measures all words in one batch before applying corrections, avoiding repeated layout recalculations.

The positioning logic passed simulated tests. I also added [a browser regression test](tests/makeRelativeSpans.html).

**Remaining verification:** Chromium execution was blocked, so the visual selection workaround still needs confirmation in Chrome.

> > Chrome selection: Applies clip-path: inset(0) to constrain selection highlights to individual word boxes.
>
> is it safe to add the style `clip-path: inset(0)` to all word spans by default? then i guess it would be more efficient to add this to the CSS stylesheets in bin/hocr-to-epub-fxl, instead of adding this style to each element in javascript
>
> Response annotation
>
> > Chrome selection: Applies clip-path: inset(0) to constrain selection highlights to individual word boxes.

<details><summary>2 previous messages</summary>

> I’ll check which spans share the generator’s CSS and whether clipping could affect visible text or other output modes.
>
> <details><summary>Ran 4 commands</summary>
>
> - Ran `rg -n 'clip-path|div.p > div, span|text_html_relative_word_positions|makeRelativeSpans|color:|::selection' bin/hocr-to-epub-fxl | head -65; rg 'clipPath|clip-path' hocr/data/makeRelativeSpans.js tests/makeRelativeSpans.html; git diff --stat -- bin/hocr-to-epub-fxl`
> - Ran `sed -n '665,701p;815,845p;1948,1970p;2134,2165p' bin/hocr-to-epub-fxl; head -42 hocr/data/makeRelativeSpans.js; cat tests/makeRelativeSpans.html | head -15`
> - Ran `rg -n 'OCR_LAYER_CSS|<div class="p"|<span style=' bin/hocr-to-epub-fxl | head -22; ls tests/*epub*; ls /tmp/check-hocr.cjs`
> - Ran `python - <<'PY'
> from pathlib import Path
> rule='div.page div.p > span:not(:has(> br)) {\n clip-path: inset(0);\n}'
> p=Path('bin/hocr-to-epub-fxl')
> s=p.read_text()
> a=' background-color: transparent !important;\n}\n"""'
> assert s.count(a)==1
> p.write_text(s.replace(a,a[:-3]+'/* Limit oversized Chromium selection highlights to OCR word boxes. */\n'+rule+'\n"""'))
> p=Path('hocr/data/makeRelativeSpans.js')
> s=p.read_text()
> p.write_text(s[:s.index('      // Clip Chrome')] + s[s.index('      let text ='):])
> p=Path('tests/makeRelativeSpans.html')
> s=p.read_text().replace('  ::selection', '  '+rule.replace('\n',' ')+'\n  ::selection')
> p.write_text(s)
> PY
> PATH=/nix/store/ndx20jls1z88qh1wlx7xkz2i80wm5zkf-terser-5.51.2/bin:$PATH sh hocr/data/makeRelativeSpans.min.js.sh
> node /tmp/check-hocr.cjs hocr/data/makeRelativeSpans{,.min}.js
> python -c 'from pathlib import Path; p=Path("bin/hocr-to-epub-fxl"); compile(p.read_bytes(),str(p),"exec")'
> git diff --check -- bin/hocr-to-epub-fxl hocr/data; sed -n '681,693p' bin/hocr-to-epub-fxl`
>
> </details>
</details>

:codex-annotation{index="1" id="aa90b5e3-1a1c-481f-82be-1ea05a26d609"}

Yes, `clip-path: inset(0)` is reasonable for transparent OCR word spans. For visible text, it could clip overhanging glyphs.

I've moved it into the shared `OCR_LAYER_CSS` in `bin/hocr-to-epub-fxl`, excluding line-break spans.

```css
div.page div.p > span:not(:has(> br)) {
  clip-path: inset(0);
}
```

This eliminates one JavaScript style assignment per word. The browser's clipping cost remains.

The minified script has been rebuilt and positioning tests pass. Visual verification in Chrome is still pending.
