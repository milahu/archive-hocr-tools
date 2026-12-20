# Fix allpages text positions

> modify the python script bin/hocr-to-epub-fxl
>
> the current version produces wrong text positions in the generated OEBPS/allpages.xhtml file, all words are shifted to bottom-right
>
> see example output files in OEBPS/
> ```
> $ ls OEBPS/
> 001.xhtml  002.xhtml  allpages.xhtml
> ```
>
> these output files were generated with `hocr-to-epub-fxl --output . --output-unpacked --scale 0.5 --image-format avif --text-format html --fulltext-print-preserve-page-parity --pages 1-2 090-ocr/*.hocr` (but in a different workdir)
>
> maybe the CSS style is broken in OEBPS/allpages.xhtml?
>
> maybe we also have to add the javascript function makeRelativeSpans to OEBPS/allpages.xhtml?

<details><summary>6 previous messages</summary>

> I’ll compare the combined XHTML with the individual pages, then trace the positioning code in the generator and test the fix.
>
> <details><summary>Ran 4 commands</summary>
>
> - Ran `git status --short; ls; grep -nE 'makeRelativeSpans|allpages|fulltext|position:' bin/hocr-to-epub-fxl | head -100; for f in OEBPS/{001,allpages}.xhtml; do head -c 1800 "$f"; done`
> - Ran `sed -n '854,903p;2175,2297p' bin/hocr-to-epub-fxl; grep -E 'makeRelativeSpans|class="p"|<span ' OEBPS/allpages.xhtml |cut -c1-160|head; ls test-files|head; which chromium; PYTHONPATH=. python bin/hocr-to-epub-fxl --help >/dev/null`
> - Ran `sed -n '1034,1064p;2310,2338p' bin/hocr-to-epub-fxl; grep -nE 'OCR_LAYER_CSS|relative_word_positions|script.*sub|</head>|pragma-once' bin/hocr-to-epub-fxl; ls -a|grep env; ls /nix/store/*/lib/python*/site-packages/lxml/etree*.so|head; head -45 hocr/data/makeRelativeSpans.js`
> - Ran `sed -n '738,761p;2156,2169p;2298,2311p' bin/hocr-to-epub-fxl; grep -n '<script' bin/hocr-to-epub-fxl|tail; head -c 1200 hocr/data/makeRelativeSpans.min.js; ls -l hocr/data/makeRelative*; which python`
>
> </details>
>
> The combined page applies the paragraph offset twice. For example, both “EINLEITUNG” and its paragraph specify `left:711px; top:604.5px`. I’ll share the positioning CSS and `makeRelativeSpans` setup between both outputs, keeping the single-page zoom code separate.
>
> <details><summary>Ran 5 commands</summary>
>
> - Ran `cat >/tmp/hocr_edit.py <<'PY'
> from pathlib import Path
> from textwrap import dedent, indent
> p=Path('bin/hocr-to-epub-fxl')
> s=p.read_text()
> a=s.index('    # div.p = paragraph\n    html_buf.write(OCR_LAYER_CSS)')
> b=s.index('    # invert image colors',a)
> css=s[a:b].replace('args.text_html_relative_word_positions','relative')
> s=s[:a]+'    html_buf.write(ocr_layer_css(args.text_html_relative_word_positions))\n\n'+s[b:]
> a=s.index('        html_buf.write(OCR_LAYER_CSS.encode')
> b=s.index("        html_buf.write(b'@media (prefers",a)
> s=s[:a]+'        html_buf.write(ocr_layer_css(args.text_html_relative_word_positions).encode("ascii"))\n'+s[b:]
> a=s.index('        # define function makeRelativeSpans')
> b=s.index('        # define constants for fitToWidth',a)
> js=indent(dedent(s[a:b]),'    ')
> s=s[:a]+'        html_buf.write(relative_spans_js())\n'+s[b:]
> i=s.index('def get_text_data_xhtml')
> s=s[:i]+'''def ocr_layer_css(relative):
>     html_buf = io.StringIO()
> '''+css+'''    return html_buf.getvalue()
>
>
> def relative_spans_js():
>     html_buf = io.StringIO()
> '''+js+'''    return html_buf.getvalue()
>
>
> '''+s[i:]
> i=s.index('        html_buf.write(b"</head>\\n")',s.index('# join all pages'))
> s=s[:i]+'''        if args.text_format == "html" and not args.text_html_relative_word_positions:
>             html_buf.write(b'<script type="application/javascript">\\n// <![CDATA[\\n')
>             html_buf.write(relative_spans_js().encode("utf8"))
>             html_buf.write(b'// ]]>\\n</script>\\n')
> '''+s[i:]
> p.write_text(s)
> PY
> python /tmp/hocr_edit.py; grep -n 'args.text_format\|import io' bin/hocr-to-epub-fxl|head -20; python -m py_compile bin/hocr-to-epub-fxl; chromium --headless --no-sandbox --disable-gpu --dump-dom about:blank 2>&1|tail -3`
> - Ran `sed -i '2270s/"html"/"xhtml"/' bin/hocr-to-epub-fxl; sed -n '750,798p' bin/hocr-to-epub-fxl; chromium --user-data-dir=/tmp/hocr-chrome --headless --no-sandbox --disable-gpu --dump-dom about:blank 2>&1|tail -4; grep -n 'div.page div.p\|prefers-color' OEBPS/allpages.xhtml|cut -c1-90|head`
> - Ran `chromium --user-data-dir=/tmp/hocr-chrome2 --headless --no-sandbox --disable-gpu --disable-crashpad-for-testing --dump-dom about:blank 2>&1|tail -5; tail -25 hocr/data/makeRelativeSpans.js; grep -n 'div class="page' OEBPS/allpages.xhtml|cut -c1-140|head`
> - Ran `cat >/tmp/hocr_check.py <<'PY'
> import io,re,os,textwrap,types,xml.etree.ElementTree as ET
> from pathlib import Path
> s=Path('bin/hocr-to-epub-fxl').read_text()
> importlib=types.SimpleNamespace(resources=types.SimpleNamespace(read_text=lambda pkg,file:Path(pkg,file).read_text()))
> exec(s[s.index('OCR_LAYER_CSS ='):s.index('def get_text_data_xhtml')])
> svg_path_list=['OEBPS/001.xhtml','OEBPS/002.xhtml']
> svg_data_list=[Path(p).read_bytes() for p in svg_path_list]
> appended_page_path_list=[]
> for relative in [True,False]:
>  args=types.SimpleNamespace(text_format='xhtml',text_html_relative_word_positions=relative)
>  html_buf=io.BytesIO()
>  html_buf.write(b'<html xmlns="http://www.w3.org/1999/xhtml"><head>')
>  a=s.index("        html_buf.write(b'<style>",s.index('# join all pages'))
>  exec(textwrap.dedent(s[a:s.index('        zf.writestr(html_path',a)]))
>  ET.fromstring(html_data)
>  assert html_data.count(b'function makeRelativeSpans')==int(not relative)
>  assert b'fitToWidth' not in html_data
>  assert ocr_layer_css(relative).encode() in html_data
> probe=b'''<script>// <![CDATA[
> document.addEventListener("DOMContentLoaded",()=>{
> for(const page of document.querySelectorAll(".page")){
> const origin=page.getBoundingClientRect();
> const words=Array.from(page.querySelectorAll(".p span")).filter(w=>!w.firstElementChild);
> const errors=words.map(w=>{const r=w.getBoundingClientRect();return Math.max(Math.abs(r.left-origin.left-w.dataset.x),Math.abs(r.top-origin.top-w.dataset.y))});
> page.setAttribute("result",words.length+" words max error "+Math.max(...errors));
> }});
>  // ]]></script>'''
> html_data=re.sub(rb'<span style="left:([.0-9]+)px;top:([.0-9]+)px;',rb'<span data-x="\1" data-y="\2" style="left:\1px;top:\2px;',html_data)
> Path('/tmp/hocr-check.xhtml').write_bytes(html_data.replace(b'</head>',probe+b'</head>'))
> PY
> python /tmp/hocr_check.py; git diff --check -- bin/hocr-to-epub-fxl`
> - Ran `/run/current-system/sw/bin/bash -lc "chromium --user-data-dir=/tmp/hocr-chrome-check --headless --disable-gpu --disable-background-networking --dump-dom file:///tmp/hocr-check.xhtml 2>/tmp/hocr-chrome.log | grep -o 'result=\"["'^"]*"'"'; tail -2 /tmp/hocr-chrome.log"`
>
> </details>
>
> I rebuilt the combined XHTML from your two sample pages and verified that it contains one copy of `makeRelativeSpans`. The full conversion needs `lxml`, which is missing here. I’m checking the rendered word positions in Chromium using the sample pages.
>
> <details><summary>Ran a command</summary>
>
> - Ran `python - <<'PY'
> exec(open('/tmp/hocr_check.py').read())
> def pages(x):
>  return [[(w.text,w.get('style')) for w in p.iter('{*}span')] for p in ET.fromstring(x).findall('.//{*}div[@id]') if p.get('class','').startswith('page')]
> def coords(x):
>  return [re.findall(rb'<span style="left:([^;]+);top:([^;]+);[^>]+>([^<]*)',p) for p in x.split(b'<div class="page ')[1:]]
> assert coords(html_buf.getvalue())==sum(map(coords,svg_data_list),[])
> print(list(map(len,coords(html_buf.getvalue()))))
> PY
> python -m py_compile bin/hocr-to-epub-fxl`
>
> </details>
</details>

Fixed `bin/hocr-to-epub-fxl`. Both of your suspicions were correct.

- `allpages.xhtml` used relative CSS positioning for absolute word coordinates, applying paragraph offsets twice.
- The combined document was missing `makeRelativeSpans`.

Both outputs now share the same positioning CSS and JavaScript initialization.

I verified that all 652 word coordinates across your two sample pages are preserved. Browser rendering remains unverified because Chromium execution was denied.

Regenerate the EPUB with your original command to apply the fix.
