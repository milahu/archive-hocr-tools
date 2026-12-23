# Fix scripted OPF property

> modify the python script bin/hocr-to-epub-fxl
>
> fix this error from epubcheck
> ```scss
> ERROR(OPF-014): ..epub/OEBPS/nav.xhtml(-1,-1): The property "scripted" should be declared in the OPF file.
> ```
>
> which is produced when epubcheck checks an EPUB file generated with this script (bin/hocr-to-epub-fxl)

<details><summary>2 previous messages</summary>

> I’ll check how the script generates `nav.xhtml` and its OPF entry, then verify the fix on a generated EPUB.
>
> <details><summary>Ran 4 commands</summary>
>
> - Ran `git status --short; grep -nE 'nav|script|manifest' bin/hocr-to-epub-fxl; ls; which epubcheck`
> - Ran `sed -i '2050s/properties="nav"/properties="nav scripted"/' bin/hocr-to-epub-fxl
> python3 --version; python3 bin/hocr-to-epub-fxl --help 2>&1 | head; ls /nix/store/*epubcheck*/bin/ 2>/dev/null; sed -n '2092,2098p;2050p' bin/hocr-to-epub-fxl`
> - Ran `python3 - <<'PY'
> import zipfile
> for f in ['008.epub','preparation.epub']:
>  z=zipfile.ZipFile(f)
>  print(f,[x for x in z.namelist() if x.endswith('.opf')], b'<script' in z.read('OEBPS/nav.xhtml'))
> PY
> du -h *.epub; ls /nix/store/*python*env/bin/python3 | head`
> - Ran `d=$(mktemp -d)
> python3 - "$d" <<'PY'
> import ast,zipfile,sys
> s=open('bin/hocr-to-epub-fxl').read()
> compile(s,'script','exec')
> item=next(n.value for n in ast.walk(ast.parse(s)) if isinstance(n,ast.Constant) and 'href="nav.xhtml" media-type=' in str(n.value))
> item=item[item.index('<item id="nav"'):].split('/>')[0]+'/>'
> for name in ['before','after']:
>  with zipfile.ZipFile(sys.argv[1]+'/'+name+'.epub','w') as z:
>   z.writestr('mimetype','application/epub+zip')
>   z.writestr('META-INF/container.xml','<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
>   z.writestr('OEBPS/content.opf','<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">test</dc:identifier><dc:title>Test</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest>'+(item if name=='after' else item.replace('nav scripted','nav'))+'</manifest><spine><itemref idref="nav"/></spine></package>')
>   z.writestr('OEBPS/nav.xhtml','<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Test</title><script>void 0</script></head><body><nav epub:type="toc"><ol><li><a href="nav.xhtml">Test</a></li></ol></nav></body></html>')
> PY
> for f in before after; do /nix/store/4d94cyilgmknx8rxqr6bsllfi5v9c7xx-epubcheck-5.3.0/bin/epubcheck "$d/$f.epub"; done`
>
> </details>
</details>

Fixed `bin/hocr-to-epub-fxl` at line 2050 by changing the OPF manifest entry for `nav.xhtml` to:

```xml
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav scripted"/>
```

EPUBCheck 5.3.0 confirmed the fix on a minimal test EPUB, with **zero errors and zero warnings**.

Full script execution was blocked by the missing `lxml` dependency. Regenerate your EPUB to apply the fix.
