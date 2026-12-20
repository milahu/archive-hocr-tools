# Fix iframe arrow navigation

> modify the python script bin/hocr-to-epub-fxl, and maybe hocr/data/svg-ebook-reader.html
>
> currently, in the HTML ebook reader, i can navigate to the next page (or previous page) by hitting the right arrow button (or left arrow button), but this works only as long as the parent frame has focus. as soon as i click inside the page iframe, the arrow keys no longer work to navigate pages. ideally this should also work after i click inside the page iframe

<details><summary>4 previous messages</summary>

> I’ll check how the reader loads each page and handles arrow keys, then test navigation with focus inside the iframe.
>
> <details><summary>Edited 2 files, explored 2 searches, ran 4 commands</summary>
>
> - Ran `git status --short; grep -nEi 'iframe|reader|keydown|arrow' bin/hocr-to-epub-fxl hocr/data/svg-ebook-reader.html; which chromium; python -c 'import playwright'`
>
> - Ran `sed -n '1948,2008p;2455,2487p' bin/hocr-to-epub-fxl; sed -n '149,208p;295,321p' hocr/data/svg-ebook-reader.html; node -v; python -c 'import websocket'`
>
> <details><summary>Explored 2 searches</summary>
>
> - Searched for `script>|svg_path_list|appended_page_path_list|</svg>|def .*page` in `hocr-to-epub-fxl`
> - Searched for `html_buf.write.*head>\|svg_buf.write.*<svg` in `hocr-to-epub-fxl`
>
> </details>
>
> - Ran `sed -n '578,602p;667,680p;995,1011p' bin/hocr-to-epub-fxl; grep -n 'text_format ==' bin/hocr-to-epub-fxl; which chromedriver`
>
> - Wrote `./bin/hocr-to-epub-fxl` (+20 -0)
> - Wrote `./hocr/data/svg-ebook-reader.html` (+8 -1)
>
> - Ran `sed -n '134,149p;260,296p' hocr/data/svg-ebook-reader.html; python -m py_compile bin/hocr-to-epub-fxl; grep -n READER_KEYS bin/hocr-to-epub-fxl; chromium --version`
>
> </details>
>
> The generated pages now forward left and right arrow presses to the reader. I’ll test local files in Chromium, where browser security rules can prevent the parent from accessing the iframe directly.
>
> <details><summary>Ran 4 commands</summary>
>
> - Ran `d=$(mktemp -d); echo "$d" >/tmp/hocr-key-test-dir; python - "$d" <<'PY'
> from pathlib import Path
> import ast,sys
> d=Path(sys.argv[1])
> s=next(ast.literal_eval(n.value) for n in ast.parse(Path('bin/hocr-to-epub-fxl').read_text()).body if isinstance(n,ast.Assign) and getattr(n.targets[0],'id','')=='READER_KEYS')
> (d/'index.xhtml').write_text(Path('hocr/data/svg-ebook-reader.html').read_text().replace('/* TODO */',"'a.xhtml','b.svg','a.xhtml','b.svg'"))
> (d/'a.xhtml').write_text('<html xmlns="http://www.w3.org/1999/xhtml"><head>'+s+'</head><body>test</body></html>')
> (d/'b.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg">'+s+'</svg>')
> PY
> cat > "$d/test.mjs" <<'JS'
> import {spawn} from 'node:child_process'
> const p=spawn('chromium',['--headless','--no-sandbox','--remote-debugging-pipe','--user-data-dir='+process.cwd()+'/profile','about:blank'],{stdio:['ignore','ignore','inherit','pipe','pipe']})
> let id=0,buf='',pending={},sessionId
> p.stdio[4].on('data',b=>{let parts=(buf+b).split('\0');buf=parts.pop();for(let x of parts){let m=JSON.parse(x);pending[m.id]?.(m.result)}})
> function call(method,params={}){return new Promise(r=>{pending[++id]=r;p.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0')})}
> const wait=()=>new Promise(r=>setTimeout(r,450))
> const ev=async expression=>(await call('Runtime.evaluate',{expression})).result.value
> try{
> let {targetId}=await call('Target.createTarget',{url:'about:blank'})
> sessionId=(await call('Target.attachToTarget',{targetId,flatten:true})).sessionId
> await call('Page.navigate',{url:'file://'+process.cwd()+'/index.xhtml'})
> await wait()
> for(let [x,key,expect] of [[200,'ArrowRight',2],[200,'ArrowLeft',1],[600,'ArrowRight',3],[200,'ArrowLeft',1]]){
> if(x===600){await ev('toggleBtn.click()');await wait()}
> for(let type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x,y:180,button:'left',clickCount:1})
> console.log(await ev('document.activeElement.id'),key)
> for(let type of ['rawKeyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key,code:key})
> await wait();let hash=await ev('location.hash');console.log(hash);if(hash!=='#'+expect)throw Error('wrong page')
> }
> }finally{p.kill()}
> JS
> cd "$d"; timeout 12 node test.mjs 2>&1 | tail -15`
> - Ran `cd "$(cat /tmp/hocr-key-test-dir)"; timeout 12 node test.mjs 2>&1 | grep -vE 'dbus|ssl|gpu' | head -20`
> - Ran `/run/current-system/sw/bin/bash -lc 'cd "$(cat /tmp/hocr-key-test-dir)"; timeout 12 node test.mjs 2>&1 | grep -vE '"'dbus|ssl|gpu' | head -20"`
> - Ran `node <<'JS'
> const fs=require('fs'),vm=require('vm'),assert=require('assert')
> const read=f=>fs.readFileSync(f,'utf8')
> const reader=read('hocr/data/svg-ebook-reader.html')
> const child=read(read('/tmp/hocr-key-test-dir').trim()+'/a.xhtml').split('CDATA[')[1].split('// ]]>')[0]
> let page=1,receive,keydown
> const parent={postMessage:data=>receive({data,source:frame}),addEventListener:(k,f)=>receive=f}
> const frame={name:'page1',parent}
> vm.runInNewContext(reader.slice(reader.indexOf('window.addEventListener("message"'),reader.lastIndexOf('// ]]>')),{window:parent,viewer:{querySelectorAll:()=>[{contentWindow:frame}]},nextPage:()=>page++,prevPage:()=>page--})
> vm.runInNewContext(child,{window:frame,document:{addEventListener:(k,f)=>keydown=f}})
> for(const [key,shiftKey,expected] of [['ArrowRight',false,2],['ArrowLeft',true,2],['ArrowLeft',false,1]]){keydown({key,shiftKey,target:{closest:()=>null},preventDefault(){}});assert.equal(page,expected)}
> receive({source:{},data:{type:'iframe-page-key',key:'ArrowRight'}});assert.equal(page,1)
> console.log('Navigation handler tests passed')
> JS
> git diff --check -- hocr/data/svg-ebook-reader.html`
>
> </details>
</details>

Updated both files so left and right arrow keys navigate pages even after clicking inside the iframe.

Regenerate your ebook to apply the fix. Single-page and two-page navigation use the existing reader controls.

Python syntax and JavaScript handler tests passed. Full browser verification remains unconfirmed because Chromium was blocked by the sandbox.
