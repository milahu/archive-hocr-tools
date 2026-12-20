# Fix two-page reader mode

> fix the "Two-Page Mode" in the book reader hocr/data/svg-ebook-reader.html, and maybe also in the python generator bin/hocr-to-epub-fxl
>
> problems with the current implementation of the "Two-Page Mode":
>
> 1. the two pages have two different "viewports"/"viewboxes", so each page has its own scrollbars, and when i scroll one page then the other pages does not scroll
> 2. when i start the ebook reader with a browser zoom level of 100%, then the "Single-Page Mode" applies the correct zoom level, so the page width equals the browser window width ("fit to width" by default). now when i switch to "Two-Page Mode", the two pages are too big by factor 2, so i have to reduce the browser zoom level to 50% to make the width of both pages fit into my browser window
>
> a possible space-efficient solution is to use nested iframes:
>
> for the two-page mode, we generate two-page XHTML files
> ```python-repl
> 002-003.xhtml
> 004-005.xhtml
> 006-007.xhtml
> ...
> ```
>
> and for example 002-003.xhtml contains two iframes
> ```php-template
> <iframe src="002.xhtml"/>
> <iframe src="003.xhtml"/>
> ```
>
> and both iframes have the exact width and height of the corresponding page, so there are no scrollbars, just both XHTML documents are rendered side-by-side (todo: vertical alignment?)
>
> so ideally, the only scrollbars visible should be the scrollbars of the two-page XHTML file (example: 002-003.xhtml), so in the main XHTML file (the ebook reader) i can scroll the two-page XHTML file as if the two pages were one XHTML document

<details><summary>6 previous messages</summary>

> I’ll check how the reader sizes and scrolls pages, then test whether it can show a spread in one scrollable area without generating extra XHTML files.
>
> <details><summary>Explored a file, 2 searches, a list, ran 5 commands</summary>
>
> - Ran `git status --short; wc -l hocr/data/svg-ebook-reader.html; grep -inE 'iframe|zoom|spread|two.page|viewport|resize|scroll' hocr/data/svg-ebook-reader.html; grep -inE 'reader|viewport|width|height' bin/hocr-to-epub-fxl | tail -50; which chromium; ls`
>
> - Ran `cat hocr/data/svg-ebook-reader.html; grep -nE 'fitToWidth|READER_KEYS|reader-scroll|devicePixelRatio|innerWidth|scale\(' bin/hocr-to-epub-fxl; python -c 'import playwright'`
>
> - Ran `cat hocr/data/fitToWidth.js; sed -n '579,610p;680,707p;1010,1038p;2485,2500p' bin/hocr-to-epub-fxl; which terser; node -v; ls /tmp | head; grep -nE 'page_[wh]|svg_files' bin/hocr-to-epub-fxl | tail -22`
>
> <details><summary>Explored a file, 2 searches, a list</summary>
>
> - Searched for `svg_path_list|appended_page_path_list|overflow:|transform-origin` in `hocr-to-epub-fxl`
> - Listed files in `tmp`
> - Searched for `reader|playwright|epub`
> - Read `./hocr/data/fitToWidth.min.js`
>
> </details>
>
> - Ran `sed -n '1966,2022p;2088,2110p' bin/hocr-to-epub-fxl; ls /tmp/epub-env/bin | head; ls tests | grep -Ei 'epub|reader'; chromium --headless --no-sandbox --disable-gpu --dump-dom about:blank 2>&1 | tail -3`
>
> - Ran `chromium --user-data-dir=/tmp/hocr-profile --headless --no-sandbox --disable-gpu --dump-dom about:blank 2>&1 | tail -5; grep -n 'pragma-once\|<script' bin/hocr-to-epub-fxl | tail -15; ls -l /tmp/epub-env`
>
> </details>
>
> I found the sizing bug. Each iframe estimates browser zoom by comparing the full window width with its own width, so a half-width frame reads as 200% zoom. I’ll move that calculation to the reader for two-page mode and have each generated page report its scaled height. This keeps the pages top-aligned and lets the reader handle scrolling.
>
> <details><summary>Ran 3 commands</summary>
>
> - Ran `/run/current-system/sw/bin/bash -lc 'chromium --user-data-dir=/tmp/hocr-profile --headless --no-sandbox --disable-gpu --dump-dom about:blank'`
> - Ran ``cat > /tmp/edit-reader.py <<'PY'
> from pathlib import Path
> p=Path('hocr/data/svg-ebook-reader.html')
> s=p.read_text().replace('    width: 45%;','''    flex: none;
>     width: calc(50% - 5px);
>     height: auto;
>     margin: 0;
>   }
>
>   #viewer.two-page {
>     justify-content: flex-start;
>     gap: 10px;
>   }
>
>   #viewer.two-page iframe:first-child {
>     margin-left: auto;
>   }
>
>   #viewer.two-page iframe:last-child {
>     margin-right: auto;''')
> s=s.replace('''      page1.src = leftIndex >= 0 ? svgFiles[leftIndex] : '';
>       page2.src = rightIndex < totalPages ? svgFiles[rightIndex] : '';''','''      sizeSpread();
>       for (const [frame, index] of [[page1, leftIndex], [page2, rightIndex]]) {
>         frame.style.height = '';
>         frame.src = svgFiles[index] ? svgFiles[index] + '?spread' : 'about:blank';
>       }''').replace('      page1.src = svgFiles','      page1.removeAttribute("style");\n      page1.style.visibility = "hidden";\n      page1.src = svgFiles')
> a=s.index("  window.addEventListener('resize'")
> b=s.index('  // Keyboard',a)
> s=s[:a]+'''  // Only the top-level window can estimate browser zoom from outerWidth.
>   function sizeSpread() {
>     if (!twoPageMode) return;
>     const zoom = Math.round(window.outerWidth / window.innerWidth * 100) / 100 || 1;
>     const width = Math.floor((viewer.clientWidth * zoom - 10) / 2);
>     for (const frame of viewer.querySelectorAll('iframe')) {
>       frame.style.width = `${width}px`;
>     }
>   }
>   new ResizeObserver(sizeSpread).observe(viewer);
>   window.addEventListener('resize', sizeSpread);
>
>   function scrollReader(up) {
>     if (twoPageMode) viewer.scrollBy({top: up ? -50 : 50, behavior: 'smooth'});
>     else getIframe('page1').contentWindow.postMessage({type: 'reader-scroll', up}, '*');
>   }
>
> '''+s[b:]
> a=s.index('      const up = key')
> b=s.index('    } else if (!turnPage',a)
> s=s[:a]+'''      scrollReader(key === 'arrowup' || key === 'e');
> '''+s[b:]
> a=s.index('  // Sync scrolling')
> b=s.index('  // prevent toolbar',a)
> s=s[:a]+s[b:]
> s=s.replace('  loadPages();\n  updateMode();','  updateMode();')
> a=s.index('    if (!event.data')
> b=s.index('    if (event.data.type === "iframe-link-click"',a)
> s=s[:a]+'''    const frame = Array.from(viewer.querySelectorAll('iframe')).find(
>       frame => frame.contentWindow === event.source
>     );
>     if (!frame || !event.data) return;
>     if (twoPageMode && event.data.type === "spread-height" && event.data.href === frame.src) {
>       frame.style.height = `${event.data.height}px`;
>     }
>     if (event.data.type === "iframe-page-key" && typeof event.data.key === "string") {
>       const key = event.data.key.toLowerCase();
>       if (['arrowup', 'arrowdown', 'e', 'd'].includes(key)) {
>         scrollReader(key === 'arrowup' || key === 'e');
>       } else turnPage(key);
>     }
> '''+s[b:]
> s=s.replace('      page1.removeAttribute("style");\n      page1.style.visibility = "hidden";','      page1.style.width = page1.style.height = "";')
> p.write_text(s)
> p=Path('bin/hocr-to-epub-fxl')
> s=p.read_text().replace('  document.addEventListener("keydown", (event) => {','''  // Local file frames may have opaque origins. Report the full scaled height
>   // so the reader can scroll both pages without accessing their DOMs.
>   if (location.search === "?spread") {
>     function fitSpreadPage() {
>       const root = document.documentElement;
>       const svg = root.localName === "svg";
>       const page = svg ? root : document.querySelector("div.page");
>       const width = svg ? root.viewBox.baseVal.width : page.offsetWidth;
>       const height = svg ? root.viewBox.baseVal.height : page.offsetHeight;
>       const scale = window.innerWidth / width;
>       root.style.overflow = "hidden";
>       if (svg) {
>         root.style.width = "100%";
>         root.style.height = `${height * scale}px`;
>       } else {
>         page.style.transform = `scale(${scale})`;
>       }
>       window.parent.postMessage({
>         type: "spread-height", href: location.href, height: Math.ceil(height * scale)
>       }, "*");
>     }
>     window.addEventListener("load", fitSpreadPage);
>     window.addEventListener("resize", fitSpreadPage);
>   }
>   document.addEventListener("keydown", (event) => {''',1).replace('"arrowleft", "arrowright", "s", "f"','"arrowleft", "arrowright", "arrowup", "arrowdown", "s", "f"')
> a=s.index('    if (key === "e"')
> b=s.index('    window.parent.postMessage',a)
> s=s[:a]+s[b:]
> s=s.replace('''        html_buf.write('window.addEventListener("load", fitToWidth);''','''        html_buf.write('if (window.parent === window || location.search !== "?spread") {\\n')
>         html_buf.write('window.addEventListener("load", fitToWidth);''').replace('resize", fitToWidth);\\n','resize", fitToWidth);\\n}\\n')
> p.write_text(s)
> PY
> python /tmp/edit-reader.py; git diff --stat; python -m py_compile bin/hocr-to-epub-fxl; cat /tmp/epub-env; ls /tmp | grep -E 'chrom|cdp'``
> - Ran `which firefox; grep -nE 'fitToWidth|spread' bin/hocr-to-epub-fxl; git diff --check; ls /tmp/*.js | head; cat /tmp/epub-test2-cal.py | head -25; ls /tmp/book-full | head`
>
> </details>
>
> The reader and generator changes are in place. Chromium couldn’t start inside the sandbox, and the request to run it outside was declined. I’ll test the JavaScript with simulated frames and check the generated markup. Actual wheel and touch scrolling will remain unverified.
>
> <details><summary>Ran 4 commands</summary>
>
> - Ran ``python - <<'PY'
> from pathlib import Path
> p=Path('hocr/data/svg-ebook-reader.html')
> s=p.read_text().replace('    width: calc(50% - 5px);\n    height: auto;', '    width: calc(var(--page-width, 50%) - 5px);').replace('      page1.style.width = page1.style.height = "";','      page1.style.height = "";')
> a=s.index('    const width = Math.floor')
> b=s.index('  }\n  new ResizeObserver',a)
> s=s[:a]+'''    viewer.style.setProperty('--page-width', `${zoom * 50}%`);
> '''+s[b:]
> s=s.replace('  new ResizeObserver(sizeSpread).observe(viewer);\n','')
> s=s.replace('    viewer.scrollTop = 0;', "    viewer.scrollTo({top: 0, left: 0, behavior: 'instant'});")
> p.write_text(s)
> p=Path('bin/hocr-to-epub-fxl')
> s=p.read_text().replace('      const width = svg ? root.viewBox','      if (!page) return;\n      const width = svg ? root.viewBox').replace('        page.style.transform = `scale(${scale})`;','        document.body.style.overflow = "clip";\n        document.body.style.height = `${height * scale}px`;\n        page.style.transform = `scale(${scale})`;')
> s=s.replace('    if (!["arrowleft", "arrowright", "arrowup", "arrowdown", "s", "f", "e", "d"].includes(key)) return;', '''    const vertical = key === "arrowup" || key === "arrowdown";
>     if (!(vertical && location.search === "?spread") &&
>         !["arrowleft", "arrowright", "s", "f", "e", "d"].includes(key)) return;''')
> s=s.replace('    window.parent.postMessage({type: "iframe-page-key"', '''    if (location.search !== "?spread" && (key === "e" || key === "d")) {
>       window.scrollBy({top: key === "e" ? -50 : 50, behavior: "smooth"});
>       return;
>     }
>     window.parent.postMessage({type: "iframe-page-key"''')
> p.write_text(s)
> PY
> head -c 350 /tmp/book-full; ls /tmp | grep -E 'hocr|book-' | head -30; sed -n '578,632p' bin/hocr-to-epub-fxl``
> - Ran `head -c 1300 /tmp/check-hocr.cjs; ls /tmp/hocr-key-test-dir; cat /tmp/hocr-key-test-dir 2>/dev/null | head; git diff --check`
> - Ran `ls /tmp/tmp.JklZgvDqL2 | head; cat >/tmp/spread-check.py <<'PY'
> import ast,xml.etree.ElementTree as ET
> from pathlib import Path
> src=Path('bin/hocr-to-epub-fxl').read_text()
> compile(src,'generator','exec')
> keys=next(ast.literal_eval(n.value) for n in ast.parse(src).body if isinstance(n,ast.Assign) and getattr(n.targets[0],'id','')=='READER_KEYS')
> Path('/tmp/page-check.js').write_text(ET.fromstring(keys).text)
> reader=Path('hocr/data/svg-ebook-reader.html').read_text().replace('[ /* TODO */ ]','["1.xhtml","2.xhtml","3.xhtml","4.xhtml"]')
> Path('/tmp/reader-check.js').write_text(ET.fromstring(reader).find('.//{*}script').text)
> PY
> cat >/tmp/spread-check.cjs <<'JS'
> const assert=require('node:assert/strict'), vm=require('vm'), fs=require('fs');
> function obj(){return {style:{setProperty(k,v){this[k]=v}},addEventListener(k,f){this[k]=f},setAttribute(){},contentWindow:{},remove(){delete els[this.id]}}}
> const els={},get=id=>els[id]??=obj(),v=get('viewer');
> v.appendChild=e=>els[e.id]=e; v.querySelectorAll=()=>[els.page1,els.page2].filter(Boolean); v.scrollTo=()=>{};v.scrollBy=e=>v.delta=e.top;
> const w=Object.assign(obj(),{outerWidth:1210,innerWidth:1210,devicePixelRatio:1,matchMedia:obj});
> vm.runInNewContext(fs.readFileSync('/tmp/reader-check.js','utf8'),{window:w,document:{...obj(),getElementById:id=>id==='page2'?els[id]:get(id),createElement:obj},location:{hash:'#2'},history:{replaceState(){}},setInterval(){}});
> assert.equal(els.page1.src,'2.xhtml');els.toggleMode.click();assert.equal(v.style['--page-width'],'50%');
> for(const [i,frame] of v.querySelectorAll().entries()){
>  assert.equal(frame.src,(i+2)+'.xhtml?spread');
>  const page={offsetWidth:1200,offsetHeight:1800+i*200,style:{}},document={...obj(),body:obj(),documentElement:obj(),querySelector:()=>page};
>  const window={...obj(),name:'page'+(i+1),innerWidth:600,parent:{postMessage:data=>w.message({source:frame.contentWindow,data})}};
>  vm.runInNewContext(fs.readFileSync('/tmp/page-check.js','utf8'),{document,window,location:{search:'?spread',href:frame.src}});
>  window.load();assert.equal(frame.style.height,(900+i*100)+'px');assert.equal(page.style.transform,'scale(0.5)');
>  window.innerWidth=300;window.resize();assert.equal(frame.style.height,(450+i*50)+'px');
>  document.keydown({key:i?'ArrowUp':'d',target:{closest(){}},preventDefault(){}});assert.equal(v.delta,i?-50:50);
> }
> w.innerWidth=605;w.resize();assert.equal(v.style['--page-width'],'100%');
> els.nextPage.click();assert.equal(els.page2.src,'about:blank');els.toggleMode.click();assert.equal(els.page1.src,'4.xhtml');assert.equal(els.page1.style.height,'');console.log('passed')
> JS
> python /tmp/spread-check.py && node /tmp/spread-check.cjs`
> - Ran `python - <<'PY'
> from pathlib import Path
> p=Path('hocr/data/svg-ebook-reader.html')
> s=p.read_text().replace('    if (twoPageMode) goToPage(currentPage + 2);','    if (twoPageMode) goToPage(currentPage - currentPage % 2 + 2);').replace('    if (twoPageMode) goToPage(currentPage - 2);','    if (twoPageMode) goToPage(currentPage === 1 ? totalPages : Math.max(1, currentPage - currentPage % 2 - 2));')
> s=s.replace('      let leftIndex, rightIndex;\n\n      if (currentPage === 1) {\n        leftIndex = -1;       // empty\n        rightIndex = 0;       // page 1\n      } else {\n        leftIndex = currentPage % 2 === 0 ? currentPage - 1 : currentPage - 2;\n        rightIndex = leftIndex + 1;\n      }','      const leftIndex = spreadStart() - 1;\n      const rightIndex = leftIndex + 1;')
> s=s.replace('  function nextPage() {','  // Page zero is the blank left side of the cover spread.\n  function spreadStart() {\n    return currentPage - currentPage % 2;\n  }\n\n  function nextPage() {').replace('currentPage - currentPage % 2 + 2','spreadStart() + 2').replace('currentPage - currentPage % 2 - 2','spreadStart() - 2')
> p.write_text(s)
> PY
> python /tmp/spread-check.py && node /tmp/spread-check.cjs; git diff --check; grep -n 'spreadStart\|leftIndex' hocr/data/svg-ebook-reader.html`
>
> </details>
</details>

Fixed Two-Page Mode in both the reader and Python generator.

- Both pages now share one scrollable viewport.
- At 100% browser zoom, both pages fit side-by-side within the window.
- Pages are top-aligned and preserve their aspect ratios.
- Keyboard scrolling moves both pages together.

The implementation reuses existing page files, so no additional `002-003.xhtml` files are needed.

**Regenerate your ebook** to apply the fix.

JavaScript simulation and syntax checks passed. Actual browser scrolling remains unverified because Chromium could not run inside the sandbox.
