const { app, BrowserWindow, dialog, ipcMain, protocol, shell } = require('electron');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const { Readable } = require('node:stream');
const { probe, run, exportVideo } = require('./media.cjs');
const {outputTime} = require('./holds.mjs');
const { makeBundle } = require('./presentation.cjs');

// Keep the beta recovery file and proxies separate from the earlier local installation.
const dataDir = process.env.SURGICAL_STUDIO_DATA_DIR ? path.resolve(process.env.SURGICAL_STUDIO_DATA_DIR)
  : path.join(app.getPath('appData'), 'Surgical Studio 2');
fs.mkdirSync(dataDir,{recursive:true});
app.setPath('userData',dataDir);

protocol.registerSchemesAsPrivileged([{ scheme: 'surgical', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } }]);
let win, currentVideo, currentJob, lastExport;
const allowed = new Set();
const videoURL = file => { allowed.add(path.resolve(file)); return `surgical://media/${encodeURIComponent(path.resolve(file))}`; };
function sendProgress(phase, percent) { if(win && !win.isDestroyed()) win.webContents.send('job:progress', { phase, percent }); }
async function initialMetadata(file, cached) {
  const stat = await fsp.stat(file);
  return cached && cached.size === stat.size ? cached : {
    name: path.basename(file), duration: 0, width: 0, height: 0, size: stat.size,
    videoCodec: 'unknown', audioCodec: null, format: path.extname(file).slice(1),
  };
}
const pendingProbes = new Set();
function probeInBackground(file) {
  if (pendingProbes.has(file)) return;
  pendingProbes.add(file);
  setTimeout(() => {
    probe(file).then(metadata => {
      if (currentVideo === file && !win?.isDestroyed()) win?.webContents.send('video:metadata', { path: file, metadata });
    }).catch(() => {}).finally(() => pendingProbes.delete(file));
  }, 200);
}
function makeWindow() {
  win = new BrowserWindow({ width: 1500, height: 920, minWidth: 1050, minHeight: 680, backgroundColor: '#16191e', titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 18 }, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: false } });
  if (!app.isPackaged && process.env.VITE_DEV_SERVER_URL) win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else if (fs.existsSync(path.join(__dirname, '../dist/index.html')) && (app.isPackaged || !process.argv.includes('--dev'))) win.loadFile(path.join(__dirname, '../dist/index.html'));
  else if (!app.isPackaged) win.loadURL('http://127.0.0.1:5173');
  win.webContents.on('will-navigate', event=>{if(app.isPackaged)event.preventDefault()});
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('leave-full-screen', () => win.webContents.send('window:escape'));
}
app.whenReady().then(() => {
  protocol.handle('surgical', async request => {
    try {
      const url = new URL(request.url);
      const file = path.resolve(decodeURIComponent(url.pathname.slice(1)));
      if (url.hostname !== 'media' || !allowed.has(file)) return new Response('Forbidden', { status: 403 });
      const stat = await fsp.stat(file);
      const range = request.headers.get('range');
      let start = 0, end = stat.size - 1, status = 200;
      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (!match) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${stat.size}` } });
        if (match[1]) start = Number(match[1]);
        if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
        if (!match[1] && match[2]) start = Math.max(0, stat.size - Number(match[2]));
        if (start > end || start >= stat.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${stat.size}` } });
        status = 206;
      }
      const headers = { 'Content-Type': /\.mov$/i.test(file) ? 'video/quicktime' : 'video/mp4', 'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' };
      if (status === 206) headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
      return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), { status, headers });
    } catch { return new Response('Not found', { status: 404 }); }
  });
  makeWindow();
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) makeWindow(); });

async function selectVideo() {
  const result = await dialog.showOpenDialog(win, { title: '选择手术视频', properties: ['openFile'], filters: [{ name: '视频', extensions: ['mp4', 'mov', 'm4v'] }] });
  if (result.canceled) return null;
  const file = result.filePaths[0], metadata = await initialMetadata(file);
  currentVideo = file;
  return { path: file, metadata, url: videoURL(file) };
}
ipcMain.handle('video:open', selectVideo);
ipcMain.handle('video:relink', selectVideo);
ipcMain.handle('video:fromPath', async (_e, file) => {
  if (!file || !/\.(mp4|mov|m4v)$/i.test(file)) throw new Error('请选择 MP4 或 MOV 视频。');
  const metadata = await initialMetadata(file);
  currentVideo = file;
  return { path: file, metadata, url: videoURL(file) };
});
ipcMain.handle('project:open', async () => {
  const result = await dialog.showOpenDialog(win, { title: '打开 Surgical Studio 项目', properties: ['openFile'], filters: [{ name: '项目', extensions: ['json'] }] });
  if (result.canceled) return null;
  const file = result.filePaths[0], project = JSON.parse(await fsp.readFile(file, 'utf8'));
  if (project.version !== 1 || !Array.isArray(project.chapters)) throw new Error('不是有效的 Surgical Studio 项目文件。');
  const exists = project.videoPath && fs.existsSync(project.videoPath);
  currentVideo = exists ? project.videoPath : null;
  return { project, path: file, metadata: exists ? await initialMetadata(currentVideo, project.videoMetadata) : null, url: exists ? videoURL(currentVideo) : null };
});
ipcMain.handle('project:save', async (_e, project, file) => {
  if (!file) {
    const result = await dialog.showSaveDialog(win, { title: '保存项目', defaultPath: `${project.title || '手术视频'}.surgicalstudio.json`, filters: [{ name: 'Surgical Studio 项目', extensions: ['json'] }] });
    if (result.canceled) return null;
    file = result.filePath;
  }
  if (currentVideo && path.resolve(file)===path.resolve(currentVideo)) throw new Error('项目文件不能覆盖视频。');
  const temp = `${file}.${crypto.randomUUID()}.tmp`;
  await fsp.writeFile(temp, JSON.stringify({ ...project, version: 1, updatedAt: new Date().toISOString() }, null, 2), 'utf8');
  await fsp.rename(temp, file);
  return file;
});
let pendingSave=Promise.resolve();
ipcMain.handle('project:autosave', (_e,project)=>{
  const file=path.join(app.getPath('userData'),'recovery.json');
  pendingSave=pendingSave.catch(()=>{}).then(async()=>{
    await fsp.writeFile(file+'.tmp',JSON.stringify(project),{mode:0o600});
    await fsp.rename(file+'.tmp',file);
    return true;
  });
  return pendingSave;
});
ipcMain.handle('project:recover', async () => {
  const file = path.join(app.getPath('userData'), 'recovery.json');
  if (!fs.existsSync(file)) return null;
  const project = JSON.parse(await fsp.readFile(file, 'utf8'));
  const exists = project.videoPath && fs.existsSync(project.videoPath);
  currentVideo = exists ? project.videoPath : null;
  return { project, metadata: exists ? await initialMetadata(currentVideo, project.videoMetadata) : null, url: exists ? videoURL(currentVideo) : null };
});
ipcMain.handle('video:probe', () => { if (currentVideo) probeInBackground(currentVideo); return true; });
ipcMain.handle('video:proxy', async () => {
  if (!currentVideo) throw new Error('请先导入视频。');
  if (currentJob) throw new Error('已有任务在运行。');
  const hash = crypto.createHash('sha256').update(currentVideo + String((await fsp.stat(currentVideo)).mtimeMs)).digest('hex').slice(0, 20);
  const dir = path.join(app.getPath('userData'), 'proxies');
  await fsp.mkdir(dir, { recursive: true });
  const output = path.join(dir, `${hash}.mp4`);
  if (fs.existsSync(output)) return { path: output, url: videoURL(output), metadata: await probe(output) };
  const controller = new AbortController(); currentJob = controller;
  try {
    const meta = await probe(currentVideo);
    const args = ['-hide_banner', '-loglevel', 'error', '-progress', 'pipe:1', '-nostats', '-i', currentVideo, '-map', '0:v:0', '-map', '0:a?', '-vf', 'scale=w=min(1920\\,iw):h=min(1080\\,ih):force_original_aspect_ratio=decrease:force_divisible_by=2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', '-y', `${output}.partial.mp4`];
    await run('ffmpeg', args, { signal: controller.signal, onLine: line => { if (line.startsWith('out_time=')) { const parts = line.slice(9).split(':').map(Number); const sec = parts.reduce((s, x) => s * 60 + x, 0); sendProgress('生成兼容预览', Math.min(99, Math.round(sec / meta.duration * 100))); } } });
    await fsp.rename(`${output}.partial.mp4`, output);
    sendProgress('完成', 100);
    return { path: output, url: videoURL(output), metadata: await probe(output) };
  } finally { await fsp.rm(`${output}.partial.mp4`, { force: true }); currentJob = null; }
});
async function renderMovie(options, source, output, signal, progress) {
  if (!/\.mp4$/i.test(output)) throw new Error('请以 .mp4 为扩展名保存成片。');
  const result = await exportVideo({ ...options, source, output, signal, onProgress: progress });
  if (options.fullVideo && options.chapters?.length) {
    result.chapters = options.chapters.map(({ id, name, start, end }) => ({
      id, name, start: outputTime(result.parts,0,start,options.speed), end: end == null ? null : outputTime(result.parts,0,end,options.speed),
    }));
  }
  const cover=options.conference?.cover;
  const group=options.clips.findIndex(c=>cover>=c.start && cover<c.end);
  result.conference={...options.conference,cover:group>=0?outputTime(result.parts,group,cover,options.speed):undefined};
  return result;
}
ipcMain.handle('export:video', async (_e, options) => {
  if (!currentVideo || currentJob) throw new Error('请先导入视频，或等待当前任务结束。');
  const source = currentVideo;
  const choice = await dialog.showSaveDialog(win, { title: options.fullVideo ? '导出完整视频' : '导出保留片段', defaultPath: `${path.parse(source).name}-${options.fullVideo ? '完整' : '精选'}.mp4`, filters: [{ name: 'MP4 视频', extensions: ['mp4'] }] });
  if (choice.canceled) return null;
  const controller = new AbortController(); currentJob = controller;
  try {
    const result = await renderMovie(options, source, choice.filePath, controller.signal, percent => sendProgress('生成视频', percent));
    const projectFile = choice.filePath.replace(/\.mp4$/i, '.surgicalstudio.json');
    const mappedAnnotations = options.clips.flatMap((clip, index) => options.annotations.flatMap(annotation => {
      const from = Math.max(annotation.start, clip.start), to = Math.min(annotation.end, clip.end);
      if (to <= from) return [];
      return [{ ...annotation, freeze:undefined, id:crypto.randomUUID(), start:outputTime(result.parts,index,from,options.speed), end:outputTime(result.parts,index,to,options.speed) }];
    }));
    const project = { version: 1, conference:result.conference, title: options.title || path.parse(choice.filePath).name, videoPath: choice.filePath, chapters: result.chapters, clips: [], annotations: mappedAnnotations, selectedChapters: [], clipOrder: [], renderedAnnotations: !!mappedAnnotations.length };
    let saved = projectFile;
    for (let i = 2; fs.existsSync(saved); i++) saved = projectFile.replace('.surgicalstudio.json', `-${i}.surgicalstudio.json`);
    await fsp.writeFile(saved, JSON.stringify(project, null, 2), { flag: 'wx' });
    lastExport = { output:result.output, project, name:path.parse(choice.filePath).name };
    return { ...result, projectFile: saved };
  } finally { currentJob = null; }
});
ipcMain.handle('export:bundle', async (_e, options) => {
  if (!currentVideo || currentJob) throw new Error('请先导入视频，或等待当前任务结束。');
  const source = currentVideo;
  const choice = await dialog.showOpenDialog(win, { title: '选择演示包保存位置', properties: ['openDirectory', 'createDirectory'] });
  if (choice.canceled) return null;
  const controller = new AbortController(); currentJob = controller;
  let temp;
  try {
    temp = await fsp.mkdtemp(path.join(os.tmpdir(), 'studio-share-'));
    const result = await renderMovie({ ...options, mode: 'precise' }, source, path.join(temp, 'video.mp4'), controller.signal, percent => sendProgress('生成演示视频', Math.round(percent * .85)));
    return await makeBundle({ project: { title:options.title,conference:result.conference,chapters:result.chapters }, source: result.output, parent: choice.filePaths[0], signal: controller.signal, onProgress: (phase, percent) => sendProgress(phase, 85 + Math.round(percent * .15)) });
  } finally { currentJob = null; if (temp) await fsp.rm(temp, {recursive:true, force:true}); }
});
ipcMain.handle('export:bundleFromOutput', async () => {
  if (!lastExport || currentJob) throw new Error('请先导出视频，或等待当前任务结束。');
  const project = { ...lastExport.project, folder:lastExport.name };
  const choice = await dialog.showOpenDialog(win, { title: '选择成片演示包保存位置', properties: ['openDirectory', 'createDirectory'] });
  if (choice.canceled) return null;
  const controller = new AbortController(); currentJob = controller;
  try { return await makeBundle({ project, source: lastExport.output, parent: choice.filePaths[0], signal: controller.signal, onProgress: (phase, percent) => sendProgress(phase, percent) }); }
  finally { currentJob = null; }
});
ipcMain.handle('job:cancel', () => { currentJob?.abort(); return true; });
ipcMain.handle('window:fullscreen', () => { win.setFullScreen(!win.isFullScreen()); return win.isFullScreen(); });
ipcMain.handle('window:exitFullscreen', () => { if (win.isFullScreen()) win.setFullScreen(false); return true; });
ipcMain.handle('file:reveal', (_e, file) => { shell.showItemInFolder(file); });
ipcMain.handle('file:open', async (_e, file) => { const error = await shell.openPath(file); if (error) throw new Error(error); });
ipcMain.handle('project:confirmSwitch', async () => {
  const answer = await dialog.showMessageBox(win, { type: 'question', title: '保存当前项目？', message: '切换视频或项目之前，是否保存当前修改？', detail: '未保存的章节、片段和文字可能丢失。', buttons: ['保存并继续', '放弃修改', '取消'], defaultId: 0, cancelId: 2 });
  return ['save', 'discard', 'cancel'][answer.response];
});
