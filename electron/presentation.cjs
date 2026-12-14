const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const {slides}=require('./slides.cjs');
const {randomInt}=require('node:crypto');
const { probe, run, stamp } = require('./media.cjs');

function safeName(name) { return String(name || '手术演示').replace(/[\\/:*?"<>|]/g, '-').slice(0, 70); }
function publicChapters(chapters) {
  return chapters.map(({ id, name, start, end }) => ({ id: String(id), name: String(name), start: Number(start), end: end == null ? null : Number(end) }));
}
function html(project) {
  const {surgeon,hospital,department,meeting}=project.conference||{};
  const data=JSON.stringify({title:project.title,meeting,credit:[surgeon,hospital,department].filter(Boolean).join(' · '),chapters:publicChapters(project.chapters)}).replaceAll('<','\\u003c');
  return fs.readFileSync(path.join(__dirname,'player.html'),'utf8').replace('/*PROJECT*/',()=>data);
}

const server = `# Surgical Studio offline range server — Python 3 standard library only
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import os, re, webbrowser, threading

os.chdir(Path(__file__).resolve().parent)
class Handler(SimpleHTTPRequestHandler):
    def send_head(self):
        path = self.translate_path(self.path.split('?')[0])
        if path.rstrip(os.sep) == os.getcwd(): path = 'index.html'
        if Path(path).name not in ('index.html','video.mp4','封面.jpg') or Path(path).resolve().parent != Path.cwd() or not os.path.isfile(path):
            self.send_error(404); return None
        f = open(path, 'rb')
        size = os.fstat(f.fileno()).st_size
        match = re.fullmatch(r'bytes=(\\d*)-(\\d*)', self.headers.get('Range', ''))
        if match:
            start = int(match.group(1) or 0)
            end = min(size - 1, int(match.group(2) or size - 1))
            if not match.group(1) and match.group(2):
                start = max(0,size-int(match.group(2))); end = size-1
            if start >= size or end < start:
                self.send_response(416); self.send_header('Content-Range', f'bytes */{size}'); self.end_headers(); f.close(); return None
            self.send_response(206)
            self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
            self.send_header('Content-Length', str(end-start+1))
            self.send_header('Content-Type', self.guess_type(path))
            self.send_header('Accept-Ranges', 'bytes')
            self.end_headers(); f.seek(start); self.remaining = end-start+1; return f
        self.remaining = size
        self.send_response(200); self.send_header('Content-Type', self.guess_type(path)); self.send_header('Content-Length', str(size)); self.send_header('Accept-Ranges', 'bytes'); self.end_headers(); return f
    def copyfile(self, source, outputfile):
        if not hasattr(self, 'remaining'):
            return super().copyfile(source, outputfile)
        while self.remaining > 0:
            chunk = source.read(min(1024*1024, self.remaining))
            if not chunk: break
            outputfile.write(chunk); self.remaining -= len(chunk)

server = ThreadingHTTPServer(('127.0.0.1', 8765), Handler)
if not os.environ.get('STUDIO_NO_BROWSER'):
    threading.Timer(0.3, lambda: webbrowser.open('http://127.0.0.1:8765/')).start()
print('Surgical Studio: http://127.0.0.1:8765/  — Ctrl+C to stop')
server.serve_forever()
`;
async function makeBundle({ project, source, parent, signal, onProgress }) {
  project = { ...project, chapters: publicChapters(project.chapters) };
  const dir = path.join(parent, safeName(project.folder||project.title) + '-演示包');
  if (fs.existsSync(dir)) throw new Error('目标位置已有同名演示包。请更换目录或项目标题。');
  await fsp.mkdir(dir);
  try {
    const target = path.join(dir, 'video.mp4'), meta = await probe(source);
    if (path.extname(source).toLowerCase() === '.mp4' && meta.videoCodec === 'h264' && (!meta.audioCodec || meta.audioCodec === 'aac')) {
      const size = meta.size;
      let done = 0;
      const rs = fs.createReadStream(source), ws = fs.createWriteStream(target);
      rs.on('data', b => { done += b.length; onProgress('复制演示视频', Math.round(done / size * 70)); });
      if (signal) signal.addEventListener('abort', () => rs.destroy(new Error('任务已取消')), { once: true });
      await pipeline(rs, ws);
    } else {
      await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-progress', 'pipe:1', '-nostats', '-i', source, '-map', '0:v:0', '-map', '0:a?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-y', target], { signal, onLine: line => { if (line.startsWith('out_time=')) { const sec = line.slice(9).split(':').map(Number).reduce((a,b)=>a*60+b,0); onProgress('转换演示视频', Math.min(70, Math.round(sec / meta.duration * 70))); } } });
    }
    await fsp.writeFile(path.join(dir, 'index.html'), html(project));
    await fsp.writeFile(path.join(dir, 'chapters.json'), JSON.stringify(project.chapters, null, 2));
    const port=randomInt(18000,39000), url='http://127.0.0.1:'+port+'/';
    await fsp.writeFile(path.join(dir, 'server.py'), server.replaceAll('8765',String(port)));
    await fsp.writeFile(path.join(dir, '启动演示.command'), '#!/bin/sh\ncd "$(dirname "$0")"\npython3 server.py\n', { mode: 0o755 });
    await fsp.writeFile(path.join(dir, 'Start Presentation.bat'), '@echo off\ncd /d "%~dp0"\npy -3 server.py\npause\n');
    await fsp.writeFile(path.join(dir, '使用说明.txt'), '先运行“启动演示.command”(Mac) 或 “Start Presentation.bat”(Windows，需安装 Python 3)，再打开 PPT。保持启动窗口运行。PPT 中的章节链接指向本机 ' + url + ' 。若启动失败，请检查 Python 3 是否已安装及端口是否可用。也可双击 index.html 在浏览器中手动选章播放。视频及章节数据均在本文件夹内，无需互联网。\n');
    onProgress('生成演示幻灯片', 80);
    const thumb = path.join(dir,'封面.jpg');
    const at=Math.min(Math.max(0,meta.duration-.12),Math.max(0,project.conference?.cover??Math.min(1,meta.duration/2)));
    await run('ffmpeg',['-v','error','-ss',String(at),'-i',target,'-frames:v','1','-q:v','3','-y',thumb],{signal});
    if (!fs.existsSync(thumb)) await run('ffmpeg',['-v','error','-i',target,'-frames:v','1','-y',thumb],{signal});
    await slides(project,thumb,meta,url,path.join(dir,'手术视频章节演示.pptx'));
    if(signal?.aborted) throw new Error('任务已取消');
    onProgress('完成', 100);
    return { dir, pptx: path.join(dir, '手术视频章节演示.pptx') };
  } catch (error) { await fsp.rm(dir, { recursive: true, force: true }); throw error; }
}
module.exports = { makeBundle, html };
