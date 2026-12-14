// A hold belongs to a source frame. Multiple labels on it share the longest pause.
export function splitHolds(clips, annotations) {
  const holds = new Map();
  for (const a of annotations) {
    if (!Number.isFinite(a.freeze) || a.freeze <= 0 || a.freeze > 60) continue;
    holds.set(a.start, Math.max(holds.get(a.start) || 0,a.freeze));
  }
  const times=[...holds.keys()].sort((a,b)=>a-b);
  return clips.flatMap((clip,group)=>{
    const points=[clip.start,...times.filter(t=>t>clip.start && t<clip.end)];
    return points.map((start,i)=>({...clip,group,start,end:points[i+1]??clip.end,hold:holds.get(start)||0}));
  });
}
export function outputTime(parts,group,time,base) {
  const ranges=parts.filter(p=>p.group===group);
  const part=ranges.find(p=>p.end>time) || ranges.at(-1);
  if (!part) return 0;
  if (time>=part.end) return part.outputEnd;
  return part.offset + Math.max(0,time-part.start)/(part.speed??base) + (time>part.start?part.hold:0);
}
