// Design units are relative to a 960-wide image, never to its letterbox.
export const inkStops = [
  [0, '#bb1531', 0], [.08, '#bb1531', .4], [.145, '#a20a25', .88],
  [.5, '#850b22', .93], [.855, '#a20a25', .88], [.92, '#bb1531', .4], [1, '#bb1531', 0],
];
export const ribbon = 'linear-gradient(90deg,' + inkStops.map(([position,color,opacity]) =>
  color+Math.round(Number(opacity)*255).toString(16).padStart(2,'0')+' '+(Number(position)*100)+'%').join(',')+')';

function wrap(text,limit,spacing) {
  const measure = c => (/[^\x00-\x7F]|[MW@%]/.test(c) ? 1 : .62)+spacing;
  return String(text).split('\n').flatMap(line=>{
    const chars=Array.from(line);
    const length=chars.reduce((n,c)=>n+measure(c),0);
    // Balance a short last line against the preceding line.
    const target=length / Math.max(1,Math.ceil(length/limit));
    const result=[];
    let row='', width=0;
    for(const c of chars){
      const next=width+measure(c);
      if(row && (next>limit || (next>target+.54 && !/[，。！？、：；）]/.test(c)))){
        result.push({row,width}); row=''; width=0;
      }
      width+=measure(c); row+=c;
    }
    result.push({row,width});
    return result;
  });
}

export function captionLayout(a,ratio){
  const title=a.style==='title';
  const tracking=title ? .024 : .065;
  const frame=960/ratio;
  let size=Math.max(16,Math.min(72,Number(a.size)||28));
  for(;;){
    const lines=wrap(a.text||'',(title?618:570)/size,tracking);
    const subSize=size*.57;
    const subs=title&&a.subtitle?wrap(a.subtitle,618/subSize,.04):[];
    const leading=size*(title?1.26:1.36);
    const height=size*(title?1:.52)+leading*lines.length+(subs.length?subSize*(subs.length*1.4+.32):0);
    if(height>frame*.87 && size>5){size--;continue}
    const textWidth=Math.max(...lines.map(l=>l.width*size),...subs.map(l=>l.width*subSize));
    const width=title?Math.max(538,textWidth+size):Math.max(296,Math.min(892,Math.max(textWidth,180)*1.56));
    const safe=(v,half)=>Math.max(half,Math.min(v,1-half));
    const x=safe(Number(a.x??.5),width/1920+.025), y=safe(Number(a.y??.85),height/(2*frame)+.035);
    return {size,lines,subs,width,height,x,y,tracking,leading,subSize};
  }
}
