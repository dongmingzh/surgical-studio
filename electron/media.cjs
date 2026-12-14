const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { splitHolds } = require('./holds.mjs');
const { captionLayout, inkStops } = require('./caption.mjs');
const sharp = require('sharp');

function binaryPath(name) {
  const override = process.env.SURGICAL_STUDIO_FFMPEG_DIR;
  const paths = [override && path.join(override, name), process.resourcesPath && path.join(process.resourcesPath, 'media', name), '/opt/homebrew/bin/' + name, '/usr/local/bin/' + name, ...String(process.env.PATH || '').split(path.delimiter).map(dir => path.join(dir, name))].filter(Boolean);
  const found = paths.find(file => fs.existsSync(file));
  if (!found) throw new Error(`未找到 ${name}。请安装 FFmpeg，或设置 SURGICAL_STUDIO_FFMPEG_DIR。`);
  return found;
}

function seconds(value) {
  if (typeof value === 'number') return value;
  const parts = String(value).trim().split(':').map(Number);
  if (!parts.length || parts.some(x => !Number.isFinite(x)) || parts.length > 3) return NaN;
  return parts.reduce((sum, x) => sum * 60 + x, 0);
}
function stamp(value) {
  const n = Math.max(0, Number(value) || 0);
  const h = Math.floor(n / 3600), m = Math.floor(n % 3600 / 60), s = Math.floor(n % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
function run(binary, args, { onLine, signal } = {}) {
  return new Promise((resolve, reject) => {
    const executable = binary === 'ffmpeg' || binary === 'ffprobe' ? binaryPath(binary) : binary;
    const child = spawn(executable, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let output = '', error = '', lineBuffer = '';
    const abort = () => child.kill('SIGTERM');
    if (signal) { if (signal.aborted) abort(); else signal.addEventListener('abort', abort, { once: true }); }
    child.stdout.on('data', data => { if (onLine) { lineBuffer += data.toString(); const lines = lineBuffer.split(/\r?\n/); lineBuffer = lines.pop(); lines.forEach(onLine); } else output += data; });
    child.stderr.on('data', data => { error += data; if (error.length > 12000) error = error.slice(-12000); });
    child.on('error', reject);
    child.on('close', code => { if (signal) signal.removeEventListener('abort', abort); code === 0 ? resolve(output) : reject(new Error(signal?.aborted ? '任务已取消' : `${binary} 退出码 ${code}: ${error.slice(-1000)}`)); });
  });
}
async function probe(file) {
  const raw = await run('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file]);
  const data = JSON.parse(raw), video = data.streams.find(x => x.codec_type === 'video'), audio = data.streams.find(x => x.codec_type === 'audio');
  if (!video) throw new Error('文件中没有可识别的视频轨道。');
  const stat = await fsp.stat(file);
  const [num, den] = String(video.avg_frame_rate || '').split('/').map(Number);
  const fps = num / den;
  const portrait = Math.abs(Number(video.side_data_list?.find(x => x.rotation != null)?.rotation || 0)) % 180 === 90;
  return { fps: fps > 0 && fps <= 240 ? fps : null, name: path.basename(file), duration: Number(data.format.duration || video.duration || 0), width: portrait ? video.height : video.width, height: portrait ? video.width : video.height, size: stat.size, videoCodec: video.codec_name, audioCodec: audio?.codec_name || null, format: data.format.format_name };
}
function validateClips(clips, duration) {
  if (!Array.isArray(clips) || clips.length < 1) throw new Error('请至少选择一个有起止时间的片段。');
  return clips.map((c, i) => {
    const start = seconds(c.start), end = seconds(c.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || (duration > 0 && end > duration + .25)) throw new Error(`第 ${i + 1} 个片段的时间无效。`);
    return { ...c, start, end, name: String(c.name || `片段 ${i + 1}`) };
  });
}
function xml(s) { return String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;'); }
const annotationColors = { coral: '#E78979', teal: '#80C9C2', amber: '#E9CA80' };
function smoothClosedPath(points) {
  return `M ${points[0].x} ${points[0].y} ` + points.map((p, i) => {
    const prev = points[(i - 1 + points.length) % points.length], next = points[(i + 1) % points.length], after = points[(i + 2) % points.length];
    return `C ${p.x + (next.x - prev.x) / 6} ${p.y + (next.y - prev.y) / 6} ${next.x - (after.x - p.x) / 6} ${next.y - (after.y - p.y) / 6} ${next.x} ${next.y}`;
  }).join(' ') + ' Z';
}
function annotationSvg(a, videoWidth, videoHeight) {
  const scale = videoWidth / 960;
  let size = Math.max(16, Math.min(72, Number(a.size) || 28)) * scale;
  const style = a.style || 'clean';
  if (style === 'outline' || style === 'region') {
    const points = (a.points || []).filter(p => Number.isFinite(p.x) && Number.isFinite(p.y)).map(p => ({ x: Math.max(0, Math.min(1, p.x)) * videoWidth, y: Math.max(0, Math.min(1, p.y)) * videoHeight }));
    if (points.length < 3) throw new Error('区域标注至少需要三个轮廓点。请先在画面上完成绘制。');
    const bounds = points.flatMap((p, i) => {
      const prev = points[(i - 1 + points.length) % points.length], next = points[(i + 1) % points.length], after = points[(i + 2) % points.length];
      return [p, { x: p.x + (next.x - prev.x) / 6, y: p.y + (next.y - prev.y) / 6 },
        { x: next.x - (after.x - p.x) / 6, y: next.y - (after.y - p.y) / 6 }];
    });
    const padding = Math.max(12, 11 * scale);
    const left = Math.max(0, Math.floor(Math.min(...bounds.map(p => p.x)) - padding));
    const top = Math.max(0, Math.floor(Math.min(...bounds.map(p => p.y)) - padding));
    const right = Math.min(videoWidth, Math.ceil(Math.max(...bounds.map(p => p.x)) + padding));
    const bottom = Math.min(videoHeight, Math.ceil(Math.max(...bounds.map(p => p.y)) + padding));
    const d = smoothClosedPath(points.map(p => ({ x: p.x - left, y: p.y - top })));
    const color = annotationColors[a.color] || annotationColors.teal;
    const fill = style === 'region' ? ` fill="${color}" fill-opacity="${Math.max(.07, Math.min(.35, Number(a.opacity) || .16))}"` : ' fill="none"';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${right - left}" height="${bottom - top}"><path d="${d}"${fill} stroke="#0a1720" stroke-opacity=".54" stroke-width="${4.2 * scale}" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${color}" stroke-width="${2 * scale}" stroke-dasharray="${style === 'outline' ? `${7 * scale} ${5 * scale}` : `${8 * scale} ${5 * scale}`}" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
    return { svg, left, top };
  }
  const units = line => [...line].reduce((n, ch) => n + (/[^\x00-\x7F]/.test(ch) ? 1 : .58), 0);
  const wrap = (text, maxUnits) => String(text).split('\n').flatMap(line => {
    const result = []; let current = '', width = 0;
    for (const ch of line) {
      const unit = units(ch);
      if (width + unit > maxUnits && current) { result.push(current); current = ''; width = 0; }
      current += ch; width += unit;
    }
    result.push(current); return result;
  });
  const title = style === 'title', band = style === 'lowerThird';
  const layout = title || band ? captionLayout(a,videoWidth/videoHeight) : null;
  if(layout) size=layout.size*scale;
  const lines = layout ? layout.lines.map(l=>l.row) : wrap(a.text || '', Math.max(5,650*scale/size));
  const padding = layout ? (title ? size*.5 : 0) : 15*scale;
  const width = layout ? layout.width*scale : Math.max(70*scale,Math.min(700*scale,Math.max(...lines.map(units))*size+padding*2));
  const lineHeight = layout ? layout.leading*scale : size*1.24;
  const height = layout ? layout.height*scale : lines.length*lineHeight+padding*2;
  const x = Math.max(.02, Math.min(.95, Number(a.x ?? .5)));
  const y = Math.max(.02, Math.min(.95, Number(a.y ?? .85)));
  const dx = style === 'anatomy' ? ((Number(a.targetX ?? x + .08) - x) * videoWidth) : 0;
  const dy = style === 'anatomy' ? ((Number(a.targetY ?? y + .10) - y) * videoHeight) : 0;
  const left = Math.floor(Math.min(-width / 2 - 7 * scale, dx - 9 * scale));
  const top = Math.floor(Math.min(-height / 2 - 7 * scale, dy - 9 * scale));
  const right = Math.ceil(Math.max(width / 2 + 7 * scale, dx + 9 * scale));
  const bottom = Math.ceil(Math.max(height / 2 + 7 * scale, dy + 9 * scale));
  const fadeX=title?Math.ceil(width*.36):0, fadeY=title?Math.ceil(height*1.1):0;
  const canvasWidth = right - left+2*fadeX, canvasHeight = bottom - top+2*fadeY;
  const labelX = -width / 2 - left + fadeX, labelY = -height / 2 - top + fadeY;
  const mainX = labelX + (band ? width/2 : padding);
  const mainY = labelY + (title ? .78*size : band ? .26*size : padding) + lineHeight/2 + .355*size;
  const font = a.font === 'editorial' ? 'Songti SC,STSong,Noto Serif CJK SC,serif' : 'PingFang SC,Heiti SC,Microsoft YaHei,Noto Sans CJK SC,sans-serif';
  const spans = lines.map((line, i) => `<tspan x="${mainX}" y="${mainY + i * lineHeight}">${xml(line)}</tspan>`).join('');
  const stops=inkStops.map(([offset,color,opacity])=>`<stop offset="${offset}" stop-color="${color}" stop-opacity="${opacity}"/>`).join('');
  const background = style === 'label' ? `<rect x="${labelX}" y="${labelY}" width="${width}" height="${height}" rx="${8 * scale}" fill="#152028" fill-opacity=".76"/>`
    : band ? `<defs><linearGradient id="ink">${stops}</linearGradient></defs><rect x="${labelX}" y="${labelY}" width="${width}" height="${height}" fill="url(#ink)"/>`
    : title ? `<defs><radialGradient id="fade" cx=".37" cy=".55" r=".58"><stop stop-color="#110f14" stop-opacity=".77"/><stop offset=".42" stop-color="#110f14" stop-opacity=".51"/><stop offset="1" stop-color="#110f14" stop-opacity="0"/></radialGradient></defs><rect width="${canvasWidth}" height="${canvasHeight}" fill="url(#fade)"/><rect x="${mainX}" y="${labelY+size*.2}" width="${size*1.12}" height="${size*.09}" rx="${size*.04}" fill="#ff4c5b"/>` : '';
  const stroke = style === 'clean' || style === 'anatomy' ? ` paint-order="stroke" stroke="#10151b" stroke-opacity=".72" stroke-width="${Math.max(1.3, size * .065)}" stroke-linejoin="round"` : '';
  const subSize=(layout?.subSize||0)*scale;
  const sub=layout?.subs.length ? `<text font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="${subSize}" letter-spacing="${subSize*.04}" fill="#f3efed">${layout.subs.map(({row},i)=>`<tspan x="${mainX}" y="${labelY+.78*size+lineHeight*lines.length+subSize*(1.375+1.4*i)}">${xml(row)}</tspan>`).join('')}</text>` : '';
  const pointX = dx - left, pointY = dy - top;
  const startX = (Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? width / 2 : -width / 2) : 0) - left;
  const startY = (Math.abs(dx) >= Math.abs(dy) ? 0 : (dy >= 0 ? height / 2 : -height / 2)) - top;
  const leader = style === 'anatomy' ? `<path d="M ${startX} ${startY} L ${pointX} ${pointY}" fill="none" stroke="#f2f3ee" stroke-opacity=".95" stroke-width="${1.6 * scale}" stroke-dasharray="${5 * scale} ${4 * scale}"/><circle cx="${pointX}" cy="${pointY}" r="${3.5 * scale}" fill="#f2f3ee" stroke="#29383a" stroke-width="${1.1 * scale}"/>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasWidth}" height="${canvasHeight}">${leader}${background}<text font-family="${font}" text-anchor="${band?"middle":"start"}" letter-spacing="${(layout?.tracking||0)*size}" font-size="${size}" font-weight="${a.font === 'editorial' ? 400 : style === 'title' ? 580 : 480}" fill="#f5f5f2"${stroke}>${spans}</text>${sub}</svg>`;
  return { svg, left:left-fadeX, top:top-fadeY, ...(layout ? {x:layout.x,y:layout.y} : {}) };
}
async function annotationImage(a, videoWidth, videoHeight, file) {
  const { svg, ...offset } = annotationSvg(a, videoWidth, videoHeight);
  await sharp(Buffer.from(svg)).png().toFile(file);
  return offset;
}
function ffProgress(callback, base, span, duration) {
  return line => {
    if (!line.startsWith('out_time=')) return;
    const value = seconds(line.slice(9));
    if (Number.isFinite(value)) callback(Math.min(99, Math.round(base + span * Math.min(1, value / Math.max(.01, duration)))));
  };
}
async function exportVideo({ source, clips, intro, conference={}, title,  annotations = [], mode = 'precise', speed = 1, output, duration, onProgress = () => {}, signal }) {
  const segments = splitHolds(validateClips(clips, duration),annotations);
  if (![speed, ...segments.map(c=>c.speed ?? speed)].every(v=>Number.isFinite(v) && v>=.5 && v<=2)) throw new Error('请选择支持的导出倍速。');
  if (path.resolve(output) === path.resolve(source)) throw new Error('输出文件不能覆盖原视频。');
  const temp = await fsp.mkdtemp(path.join(os.tmpdir(), 'surgical-studio-'));
  const precise = intro || mode === 'precise' || annotations.length > 0 || speed !== 1 || segments.some(c=>c.speed && c.speed !== 1);
  const dimensions = annotations.length || intro ? await probe(source) : null;
  let cumulative = 0;
  const outputChapters = [];
  try {
    const files = [];
    for (let i = 0; i < segments.length; i++) {
      if (signal?.aborted) throw new Error('任务已取消');
      const clip = segments[i], file = path.join(temp, `segment-${String(i).padStart(3, '0')}.mp4`);
      const length = clip.end - clip.start, rate = clip.speed ?? speed;
      const seekBase = precise ? clip.start : Math.max(0, clip.start - 5);
      const args = ['-hide_banner', '-loglevel', 'error', '-progress', 'pipe:1', '-nostats', '-ss', String(seekBase)];
      if (precise) args.push('-t', String(length));
      args.push('-i', source);
      if (!precise) args.push('-ss', String(clip.start - seekBase));
      if (precise) {
        const filters = [];
        if (rate !== 1) filters.push(`setpts=(PTS-STARTPTS)/${rate}`);
        if (clip.hold) filters.push(`tpad=start_mode=clone:start_duration=${clip.hold}`);
        const overlays = [];
        for (let j = 0; j < annotations.length; j++) {
          const a = annotations[j], from = Math.max(0, Number(a.start) - clip.start), to = Math.min(length, Number(a.end) - clip.start);
          if ((!(a.style === 'outline' || a.style === 'region') && !a.text) || to <= from) continue;
          if ((a.style === 'outline' || a.style === 'region') && (a.points || []).length < 3) throw new Error('有未完成的区域标注。请返回画面标注，至少放置三个轮廓点。');
          const png = path.join(temp, `text-${i}-${j}.png`);
          const offset = await annotationImage(a, dimensions.width, dimensions.height, png);
          args.push('-loop', '1', '-framerate', '25', '-i', png);
          const vector = a.style === 'outline' || a.style === 'region';
          const x = vector ? 0 : Math.max(.02, Math.min(.95, Number(a.x ?? .5)));
          const y = vector ? 0 : Math.max(.02, Math.min(.95, Number(a.y ?? .85)));
          overlays.push({ soft:a.style==='title'||a.style==='lowerThird', input: overlays.length + 1, x, y, ...offset, from, to });
        }
        if (intro && cumulative < 3) {
          const png=path.join(temp,`intro-${i}.png`);
          const subtitle=[conference.surgeon,conference.hospital,conference.department,conference.meeting].filter(Boolean).join(' · ');
          const offset=await annotationImage({style:'title',x:.36,y:.22,text:title,subtitle,size:title.length>18?26:34},dimensions.width,dimensions.height,png);
          args.push('-loop','1','-framerate','25','-i',png);
          overlays.push({input:overlays.length+1,x:.36,y:.22,soft:true,...offset,from:0,to:(3-cumulative)*rate});
        }
        if (overlays.length) {
          const chain = overlays.map((o, index) => `[${index === 0 ? '0:v' : `v${index}`}][${o.input}:v]overlay=x='${o.soft?`W*${o.x}+${o.left}`:`max(0,min(W-w,W*${o.x}+${o.left}))`}':y='${o.soft?`H*${o.y}+${o.top}`:`max(0,min(H-h,H*${o.y}+${o.top}))`}':enable='gte(t,${o.from})*lt(t,${o.to})':shortest=1[v${index + 1}]`).join(';');
          args.push('-filter_complex', filters.length ? `${chain};[v${overlays.length}]${filters.join(',')}[sped]` : chain, '-map', filters.length ? '[sped]' : `[v${overlays.length}]`);
        } else {
          if (filters.length) args.push('-vf',filters.join(','));
          args.push('-map','0:v:0');
        }
        args.push('-map', '0:a:0?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart');
        if (rate !== 1 || clip.hold) {
          const audio = [`atempo=${rate}`];
          if (clip.hold) audio.push(`adelay=${Math.round(clip.hold*1000)}:all=1,asetnsamples=n=1024:p=0,asetpts=N/SR/TB`);
          args.push('-af',audio.join(','),'-t',String(length/rate+clip.hold));
        }
      } else args.push('-t', String(length), '-map', '0:v:0', '-map', '0:a?', '-avoid_negative_ts', 'make_zero', '-c', 'copy');
      args.push('-map_chapters', '-1', '-map_metadata', '-1', '-y', file);
      let actual;
      try {
        await run('ffmpeg', args, { signal, onLine: ffProgress(onProgress, i / segments.length * 90, 90 / segments.length, length / rate + clip.hold) });
        actual = await probe(file);
        if (!precise && (actual.duration < length * .75 || actual.duration > length + .5)) throw new Error('快速模式的关键帧位置不适合这些片段。');
      } catch (error) {
        if (!precise && !signal?.aborted) return exportVideo({ source, clips, annotations, mode: 'precise', speed, output, duration, onProgress, signal });
        throw error;
      }
      files.push(file);
      clip.offset=cumulative;
      clip.outputEnd=cumulative+actual.duration;
      if (outputChapters[clip.group]) outputChapters[clip.group].end=clip.outputEnd;
      else outputChapters.push({id:clip.id || `clip-${i}`,name:clip.name,start:cumulative,end:clip.outputEnd});
      cumulative += actual.duration;
    }
    const list = path.join(temp, 'concat.txt');
    await fsp.writeFile(list, files.map(f => `file '${f.replaceAll("'", "'\\''")}'`).join('\n'));
    const partial = `${output}.${require('node:crypto').randomUUID()}.partial.mp4`;
    try {
      await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-progress', 'pipe:1', '-nostats', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', '-y', partial], { signal, onLine: ffProgress(onProgress, 90, 9, cumulative) });
      if (signal?.aborted) throw new Error('任务已取消');
      await fsp.rename(partial, output);
    } finally { await fsp.rm(partial, { force: true }); }
    const metadata = await probe(output);
    onProgress(100);
    return { output, metadata, chapters: outputChapters, parts:segments };
  } finally { await fsp.rm(temp, { recursive: true, force: true }); }
}
module.exports = { seconds, stamp, probe, validateClips, exportVideo, run };
