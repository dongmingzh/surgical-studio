const {_electron}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const dir=fs.mkdtempSync(path.resolve('test-artifacts/v2-'));
const project={version:1,title:'手术教学回顾',videoPath:path.resolve('test-artifacts/source.mp4'),chapters:[
  {id:'a',start:.2,end:3.6,name:'入路',note:'讲者私密测试'},
  {id:'b',start:4.4,end:7.4,name:'游离'},
  {id:'c',start:8.4,end:11.4,name:'重建'},
],selectedChapters:['a','c'],clipOrder:['c','a'],annotations:[]};
fs.writeFileSync(path.join(dir,'recovery.json'),JSON.stringify(project));
(async()=>{
 const env={...process.env,SURGICAL_STUDIO_DATA_DIR:dir};
 const app=await _electron.launch(process.env.STUDIO_PACKAGED_APP?{executablePath:path.resolve(process.env.STUDIO_PACKAGED_APP),env}:{args:['.'],env});
 try{
 const p=await app.firstWindow();p.setDefaultTimeout(6000);
 const press=k=>p.keyboard.press(k),click=t=>p.getByText(t,{exact:true}).first().click();
 const video=fn=>p.locator('video').evaluate(fn);
 await p.waitForFunction(()=>document.querySelector('video')?.readyState>=2);
 await p.waitForTimeout(400);
 await p.getByTitle('静音',{exact:true}).click();
 await p.waitForFunction(()=>document.querySelector('video').volume===0);
 await p.getByTitle('恢复声音').click();
 await p.waitForFunction(()=>document.querySelector('video').volume===1);
 await p.getByLabel('演示模式').click();
 const stage=p.locator('.video-shell');
 const width=(await stage.boundingBox()).width;
 await p.getByTitle('隐藏步骤目录').click();
 assert.ok((await stage.boundingBox()).width>width);
 await p.getByTitle('显示步骤目录').click();
 await click('退出演示');
 await p.locator('.chapter-main').first().click();
 await press('Period');assert.ok(Math.abs(await video(v=>v.currentTime)-.24)<.002);
 await p.getByText('局部放大 ＋').click();
 assert.ok(Number(await p.getByLabel('播放进度').getAttribute('max'))<7);
 await p.getByText(/全览 ·/).click();
 await p.locator('.tabs button').nth(1).click();
 await p.getByLabel('此段倍速 重建').selectOption('1');
 await p.getByPlaceholder('例如 05:00').fill('00:05');
 await p.getByText(/跟随片段采用 1.7/).click();
 await p.getByText('检查衔接',{exact:false}).click();
 await p.waitForFunction(()=>document.querySelector('video').currentTime>9.39);
 assert.equal(await video(v=>v.playbackRate),1);
 await p.waitForFunction(()=>document.querySelector('video').playbackRate>1.69);
 assert.ok(await video(v=>v.currentTime)<3.6);
 await press('Escape');
 await p.getByLabel('导出倍速').selectOption('1');
 await p.locator('.tabs button').first().click();
 await p.locator('.chapter-main').last().click();
 await click('用步骤名称生成标题');
 assert.equal(await p.locator('.annotation-title span').innerText(),'重建');
 await p.keyboard.down('h');assert.equal(await p.locator('.annotation-title').count(),0);await p.keyboard.up('h');
 await p.getByLabel('定格秒数').fill('1');
 await click('完成标注');
 await click('预览这 2 段');
 await p.waitForTimeout(380);
 assert.ok(await video(v=>v.paused && Math.abs(v.currentTime-8.4)<.01));
 await p.waitForFunction(()=>document.querySelector('video').currentTime>8.6);
 await press('Escape');
 await app.evaluate(({dialog},dir)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[dir]})},dir);
 await click('导出与分享');
 await p.getByLabel('导出格式').selectOption('bundle');
 assert.equal(await p.getByLabel('导出范围').inputValue(),'kept');
 await p.getByLabel('医院',{exact:true}).fill('示例教学医院');
 await p.getByLabel('会议名称').fill('微创外科交流');
 await p.getByLabel('片头显示标题与署名').check();
 await click('确认生成');
 await p.getByText('演示包已生成').waitFor({timeout:30000});
 const bundle=path.join(dir,'手术教学回顾-演示包');
 const read=f=>fs.readFileSync(path.join(bundle,f),'utf8');
 const chapters=JSON.parse(read('chapters.json'));
 assert.deepEqual(chapters.map(c=>c.name),['重建','入路']);
 assert.ok(Math.abs(chapters[1].start-4)<.15);
 assert.ok(!read('index.html').includes('讲者私密测试'));
 assert.ok(!read('index.html').includes('游离'));
 assert.ok(read('index.html').includes('示例教学医院'));
 const {execFileSync,spawn}=require('node:child_process');
 const links=execFileSync('unzip',['-p',path.join(bundle,'手术视频章节演示.pptx'),'ppt/slides/_rels/slide2.xml.rels'],{encoding:'utf8'});
 const url=links.match(/http:\/\/127\.0\.0\.1:\d+\/\?chapter=a/)[0];
 const server=spawn('python3',['server.py'],{cwd:bundle,env:{...process.env,STUDIO_NO_BROWSER:'1'},stdio:'ignore'});
 try{
   for(let n=0;n<40;n++){try{const res=await fetch(url);if(res.ok)break}catch{} await p.waitForTimeout(100)}
   const payload=await fetch(new URL('/video.mp4',url),{headers:{Range:'bytes=0-15'}});
   assert.equal(payload.status,206);assert.equal((await payload.arrayBuffer()).byteLength,16);
   assert.equal((await fetch(new URL('/server.py',url))).status,404);
   await p.goto(url);
   await p.waitForFunction(()=>document.querySelector('video')?.currentTime>3.85);
   assert.equal(await p.locator('.chapter.active .name').innerText(),'入路');
   await p.locator('.chapter').first().click();assert.ok(await video(v=>v.paused && v.currentTime<.1));
   await p.locator('#loop').click();
   await video(v=>v.currentTime=4.25);await p.waitForFunction(()=>document.querySelector('video').currentTime<.2);
   await p.locator('#loop').click();
   await p.locator('#speed').selectOption('1.5');
   assert.equal(await video(v=>v.playbackRate),1.5);
   await p.locator('#play').click();await p.waitForFunction(()=>!document.querySelector('video').paused);
   await p.locator('#play').click();await p.waitForFunction(()=>document.querySelector('video').paused);
   await p.locator('#scrub').fill('1.5');
   assert.ok(Math.abs(await video(v=>v.currentTime)-1.5)<.05);
   await p.locator('#sound').click();assert.equal(await video(v=>v.muted),true);
   await p.setViewportSize({width:390,height:844});
   assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth && document.querySelector('#sound').getBoundingClientRect().right<=innerWidth));
   console.log('PASS player controls, narrow layout, mute and collapsible directory');
   console.log('PASS private notes, selected footage, timing, local server and real PPTX link',dir);
 }finally{server.kill()}
 console.log('PASS freeze, chapter title, temporary hide');
 console.log('PASS zoom, frame step, target duration, cut review and segment rate');
 }finally{await app.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
