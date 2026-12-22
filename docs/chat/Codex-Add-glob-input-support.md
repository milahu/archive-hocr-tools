# Add glob input support

> modify the python script bin/hocr-to-epub-fxl
>
> for the positional CLI argument `args.infiles`, instead of a (potentially long) list of hocr files, it should accept a glob pattern like `090-ocr/*.hocr` to use all hocr files from the "090-ocr" directory. obviously, in this case (glob pattern), the input files should be sorted by ABC, so the list of input files becomes `[PosixPath('090-ocr/001.hocr'), PosixPath('090-ocr/002.hocr'), PosixPath('090-ocr/003.hocr'), ...]`

<details><summary>2 previous messages</summary>

> I’ll check how the script parses and uses `args.infiles`, then update it and verify the file order.
>
> <details><summary>Edited a file, explored 2 searches, ran 3 commands</summary>
>
> - Ran `git status --short; ls; grep -nE 'import |infiles|parse_args|ArgumentParser|hocr-to-epub-fxl' bin/hocr-to-epub-fxl; find . -name AGENTS.md`
>
> - Ran `sed -n '2713,2738p;3265,3315p;1782,1795p' bin/hocr-to-epub-fxl; tail -10 bin/hocr-to-epub-fxl; python3 -B bin/hocr-to-epub-fxl --help | head`
>
> <details><summary>Explored 2 searches</summary>
>
> - Searched for `hocrfile|hocr_path|hocr_file|imgfile|image_path` in `hocr-to-epub-fxl`
> - Searched for `def open_if_required` in `util.py`
>
> </details>
>
> - Wrote `./bin/hocr-to-epub-fxl` (+14 -2)
>
> - Ran `sed -n '1352,1360p' bin/hocr-to-epub-fxl; python3 -B - <<'PY'
> import os, tempfile, argparse, glob, contextlib, io
> from pathlib import Path
> s=Path('bin/hocr-to-epub-fxl').read_text()
> compile(s,'script','exec')
> import textwrap
> code=textwrap.dedent(s[s.index('    infiles = []',s.index('args = parser.parse_args()')):s.index('    assert 0.01 <= args.scale')])
> parser=argparse.ArgumentParser()
> with tempfile.TemporaryDirectory() as d:
>  os.chdir(d)
>  p=Path('090-ocr'); p.mkdir()
>  files=[p/f'{i:03}.hocr' for i in [3,1,2]]
>  for f in files: f.touch()
>  (p/'004.hocr').mkdir()
>  for inputs, expected in [(['090-ocr/*.hocr'],sorted(files)),(list(map(str,files)),files),([d+'/090-ocr/*.hocr'],sorted(f.absolute() for f in files))]:
>   args=argparse.Namespace(infiles=inputs)
>   exec(code)
>   assert args.infiles==expected
>  args=argparse.Namespace(infiles=['missing/*.hocr'])
>  with contextlib.redirect_stderr(io.StringIO()):
>   try: exec(code)
>   except SystemExit as e: assert e.code==2
>   else: raise AssertionError
> print('passed')
> PY`
>
> </details>
</details>

Updated `bin/hocr-to-epub-fxl` to accept quoted glob patterns:

```bash
bin/hocr-to-epub-fxl '090-ocr/*.hocr' -o book.epub
```

- Glob matches are sorted alphabetically and stored as `Path` objects in `args.infiles`.
- Explicit file lists retain their original order.
- Unmatched patterns produce a clear CLI error.

Verified glob expansion and sorting. Full EPUB generation remains untested because `lxml` is missing from the environment.
