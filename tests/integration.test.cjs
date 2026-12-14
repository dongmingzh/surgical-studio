const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { seconds, probe, validateClips, exportVideo } = require('../electron/media.cjs');
const { makeBundle } = require('../electron/presentation.cjs');
const outDir = path.join(__dirname, '..', 'test-artifacts');
function cmd(args) { const r = spawnSync(args[0], args.slice(1), { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); }
function pixel(file, at) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(at), '-i', file, '-frames:v', '1', '-vf', 'scale=1:1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1']);
  assert.equal(r.status, 0, r.stderr.toString()); return [...r.stdout.subarray(0, 3)];
}
test('time validation', () => { assert.equal(seconds('01:18:10'), 4690); assert.throws(() => validateClips([{ start: 3, end: 2 }], 12)); });
test('export speed shortens video and audio while keeping chapter offsets', { timeout: 120000 }, async () => {
  await fsp.mkdir(outDir, { recursive: true });
  const source = path.join(outDir, 'speed-source.mp4');
  cmd(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=320x180:r=25', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-y', source]);
  const output = path.join(outDir, 'speed-1.5x.mp4');
  const clips = [{ id: 'first', name: '第一段', start: 0, end: 1.5 }, { id: 'second', name: '第二段', start: 2, end: 3.5 }];
  const result = await exportVideo({ source, clips, annotations: [], mode: 'quick', speed: 1.5, output, duration: 4 });
  assert.ok(result.metadata.duration > 1.8 && result.metadata.duration < 2.2, `duration ${result.metadata.duration}`);
  assert.ok(result.chapters[1].start > .9 && result.chapters[1].start < 1.1, `second chapter ${result.chapters[1].start}`);
  const streams = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,duration', '-of', 'json', output], { encoding: 'utf8' }).stdout).streams;
  const video = Number(streams.find(s => s.codec_type === 'video').duration);
  const audio = Number(streams.find(s => s.codec_type === 'audio').duration);
  assert.ok(Math.abs(video - audio) < .12, `audio/video length mismatch ${audio}/${video}`);
  const slower = await exportVideo({ source, clips: [{ id: 'slow', name: '慢放', start: 0, end: 1 }], mode: 'precise', speed: .5,
    output: path.join(outDir, 'speed-0.5x.mp4'), duration: 4 });
  assert.ok(slower.metadata.duration > 1.9 && slower.metadata.duration < 2.1, `slow duration ${slower.metadata.duration}`);
  await assert.rejects(() => exportVideo({ source, clips, mode: 'precise', speed: 3, output: path.join(outDir, 'unsupported-speed.mp4'), duration: 4 }), /导出倍速/);
});
test('three clips, annotation, and portable presentation bundle', { timeout: 120000 }, async () => {
  await fsp.mkdir(outDir, { recursive: true });
  const colors = ['red', 'green', 'blue'];
  for (let i = 0; i < 3; i++) cmd(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', `color=c=${colors[i]}:s=320x180:r=25`, '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-y', path.join(outDir, `source-${i}.mp4`)]);
  const list = path.join(outDir, 'sources.txt'); await fsp.writeFile(list, colors.map((_, i) => `file '${path.join(outDir, `source-${i}.mp4`)}'`).join('\n'));
  const source = path.join(outDir, 'source.mp4'); cmd(['ffmpeg', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-y', source]);
  const clips = [{ id: 'red', name: '红色片段', start: 1, end: 2 }, { id: 'green', name: '绿色片段', start: 5, end: 6 }, { id: 'blue', name: '蓝色片段', start: 9, end: 10 }];
  const result = await exportVideo({ source, clips, annotations: [{ id: 'label', text: '胃网膜右血管处理', start: 5, end: 6, x: .5, y: .72, size: 24 }], mode: 'precise', output: path.join(outDir, 'edited.mp4'), duration: 12 });
  assert.equal(result.chapters.length, 3);
  assert.ok(result.metadata.duration > 2.7 && result.metadata.duration < 3.4, `duration ${result.metadata.duration}`);
  const r = pixel(result.output, .5), g = pixel(result.output, 1.5), b = pixel(result.output, 2.5);
  assert.ok(r[0] > r[1] * 2 && r[0] > r[2] * 2, `red: ${r}`);
  assert.ok(g[1] > g[0] * 2 && g[1] > g[2] * 2, `green: ${g}`);
  assert.ok(b[2] > b[0] * 2 && b[2] > b[1] * 2, `blue: ${b}`);
  assert.ok((await probe(result.output)).audioCodec === 'aac');
  const fast = await exportVideo({ source, clips, annotations: [], mode: 'quick', output: path.join(outDir, 'quick.mp4'), duration: 12 });
  assert.ok(fast.metadata.duration > 2.5 && fast.metadata.duration < 5, `quick duration ${fast.metadata.duration}`);
  assert.equal(fast.metadata.videoCodec, 'h264');
  cmd(['ffmpeg', '-v', 'error', '-ss', '1.5', '-i', result.output, '-frames:v', '1', '-y', path.join(outDir, 'annotation-check.png')]);
  await fsp.rm(path.join(outDir, '手术教学测试-演示包'), { recursive: true, force: true });
  const bundle = await makeBundle({ project: { title: '手术教学测试', chapters: result.chapters }, source: result.output, parent: outDir, onProgress: () => {} });
  for (const name of ['video.mp4', 'index.html', 'chapters.json', 'server.py', '手术视频章节演示.pptx', '启动演示.command']) assert.ok(fs.existsSync(path.join(bundle.dir, name)), name);
  assert.ok((await fsp.readFile(path.join(bundle.dir, 'index.html'), 'utf8')).includes("get('chapter')"));
});
test('titles, anatomical pointers, dashed contours and color regions survive MP4 export', { timeout: 120000 }, async () => {
  await fsp.mkdir(outDir, { recursive: true });
  const source = path.join(outDir, 'annotation-source.mp4');
  const output = path.join(outDir, 'styled-annotations.mp4');
  cmd(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=960x540:r=25', '-t', '5', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-y', source]);
  const annotations = [
    { id: 'heading', text: '建立中央层面', subtitle: '保护内侧十二指肠', start: 0, end: .9, x: .32, y: .76, size: 36, style: 'title' },
    { id: 'pointer', text: 'Toldt 筋膜', start: 1, end: 1.9, x: .35, y: .35, targetX: .61, targetY: .58, size: 29, style: 'anatomy' },
    { id: 'subtitle', text: '正在游离胃网膜右动脉', start: 2, end: 2.9, x: .5, y: .83, size: 28, font: 'editorial', style: 'lowerThird' },
    { id: 'contour', text: '', start: 3, end: 3.9, x: .5, y: .5, size: 28, style: 'outline', color: 'coral', points: [{x:.2,y:.2},{x:.5,y:.15},{x:.55,y:.55},{x:.2,y:.6}] },
    { id: 'zone', text: '', start: 4, end: 4.9, x: .5, y: .5, size: 28, style: 'region', color: 'teal', opacity: .2, points: [{x:.55,y:.2},{x:.85,y:.2},{x:.83,y:.68},{x:.5,y:.6}] },
  ];
  const result = await exportVideo({ source, clips: [{ id: 'all', name: '全片', start: 0, end: 5 }], annotations, mode: 'precise', output, duration: 5 });
  assert.ok(result.metadata.duration > 4.9);
  for (const [at, name] of [[.4, 'styled-title.png'], [1.4, 'styled-anatomy.png'], [2.4, 'styled-subtitle.png'], [3.4, 'styled-contour.png'], [4.4, 'styled-region.png']]) {
    cmd(['ffmpeg', '-v', 'error', '-ss', String(at), '-i', output, '-frames:v', '1', '-y', path.join(outDir, name)]);
  }
  const sharp = require('sharp');
  const title = await sharp(path.join(outDir, 'styled-title.png')).raw().toBuffer({ resolveWithObject: true });
  const anatomy = await sharp(path.join(outDir, 'styled-anatomy.png')).raw().toBuffer({ resolveWithObject: true });
  const subtitle = await sharp(path.join(outDir, 'styled-subtitle.png')).raw().toBuffer({ resolveWithObject: true });
  const contour = await sharp(path.join(outDir, 'styled-contour.png')).raw().toBuffer({ resolveWithObject: true });
  const zone = await sharp(path.join(outDir, 'styled-region.png')).raw().toBuffer({ resolveWithObject: true });
  const countChanged = image => {
    let count = 0;
    for (let i = 0; i < image.data.length; i += image.info.channels) {
      const [r, g, b] = image.data.subarray(i, i + 3);
      if (Math.max(r, g, b) - Math.min(r, g, b) > 40 || r > 185 || r < 70) count++;
    }
    return count;
  };
  assert.ok(countChanged(title) > 300, 'title should alter the exported frame');
  assert.ok(countChanged(anatomy) > 200, 'anatomical line and label should alter the exported frame');
  assert.ok(countChanged(subtitle) > 200, 'lower third should alter the exported frame');
  const bandPixel = (440 * subtitle.info.width + 300) * subtitle.info.channels;
  const [bandRed, bandGreen, bandBlue] = subtitle.data.subarray(bandPixel, bandPixel + 3);
  assert.ok(bandRed > bandGreen * 2 && bandRed > bandBlue * 1.7, `subtitle band should be red: ${bandRed},${bandGreen},${bandBlue}`);
  assert.ok(countChanged(contour) > 300, 'dashed contour should alter the exported frame');
  assert.ok(countChanged(zone) > 300, 'transparent region should alter the exported frame');
  await assert.rejects(() => exportVideo({ source, clips: [{ id: 'unfinished', name: '未完成', start: 0, end: 1 }],
    annotations: [{ id: 'unfinished', text: '', start: 0, end: 1, x: .5, y: .5, size: 28, style: 'region', points: [] }],
    mode: 'precise', output: path.join(outDir, 'unfinished-shape.mp4'), duration: 5 }), /未完成的区域标注/);
});

test('private notes do not leave a project', async () => {
  const dir = await fsp.mkdtemp(path.join(outDir, 'share-'));
  try {
    const project = {title:'演示', chapters:[{id:'a',start:0,name:'步骤',note:'private-test',other:'private-test'}]};
    const bundle = await makeBundle({ project, parent:dir, source:path.join(outDir,'source.mp4'), onProgress(){} });
    for (const file of ['index.html','chapters.json']) assert.doesNotMatch(await fsp.readFile(path.join(bundle.dir,file),'utf8'),/private-test/);
  } finally { await fsp.rm(dir,{recursive:true,force:true}); }
});

test('meeting target and mixed clip speeds',async()=>{
  const { runtime, rateForTarget, transitions } = await import('../src/timeline.mts');
  assert.equal(rateForTarget([{start:0,end:446}],300),1.48667);
  const clips=[{id:'a',start:8.4,end:11.4,speed:1},{id:'b',start:.2,end:3.6}];
  assert.equal(runtime(clips,1.7),5);
  assert.equal(transitions(clips,1.7)[0].start,9.4);
  const result=await exportVideo({source:path.join(outDir,'source.mp4'),output:path.join(outDir,'mixed.mp4'),duration:12,clips,speed:1.7});
  assert.ok(Math.abs(result.metadata.duration-5)<.13,result.metadata.duration);
  assert.ok(Math.abs(result.chapters[1].start-3)<.1);
});

test('freeze holds one frame with quiet audio, chapters stay grouped',async()=>{
  const source=path.join(outDir,'speed-source.mp4');
  const annotations=[{text:'讲解',start:1,end:1.8,freeze:2,style:'clean',size:28}];
  const result=await exportVideo({source,clips:[{id:'one',start:0,end:2},{id:'two',start:2,end:4}],annotations,output:path.join(outDir,'hold.mp4'),duration:4});
  assert.equal(result.chapters.length,2);
  assert.ok(Math.abs(result.chapters[1].start-4)<.12,result.chapters[1].start);
  assert.ok(Math.abs(result.metadata.duration-6)<.15,result.metadata.duration);
  const audio=spawnSync('ffmpeg',['-v','error','-ss','1.5','-i',result.output,'-t','1','-map','0:a','-f','s16le','pipe:1']).stdout;
  assert.ok(audio.length>50000 && audio.every(n=>!n));
  const frame=t=>spawnSync('ffmpeg',['-v','error','-ss',String(t),'-i',result.output,'-frames:v','1','-pix_fmt','gray','-f','rawvideo','pipe:1']).stdout;
  const a=frame(1.4),b=frame(2.4);
  assert.ok(a.length>50000 && a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0)/a.length<2);
});

test('captions follow the text and stay in the image at different aspect ratios', () => {
  const {captionLayout}=require('../electron/caption.mjs');
  const band={x:.5,y:.865,style:'lowerThird',text:'游离左结肠动脉',size:28};
  const small=captionLayout(band,16/9);
  assert.ok(small.width<380);
  assert.equal(small.x,.5);
  assert.ok(captionLayout({...band,text:band.text.repeat(2)},16/9).width>small.width);
  for(const ratio of [16/9,9/16,4/3,2.4]) {
    for(const style of ['title','lowerThird']){
      const note={...band,x:.03,y:.98,size:56,style,text:band.text.repeat(8),subtitle:'手术步骤回顾'};
      const model=captionLayout(note,ratio);
      assert.ok(model.x*960-model.width/2>=23);
      assert.ok(model.y*960/ratio+model.height/2<960/ratio);
      assert.equal(model.lines.map(l=>l.row).join(''),note.text);
      assert.ok(model.lines.length>1);
      assert.equal(model.subs.length,style==='title'?1:0);
    }
  }
});
