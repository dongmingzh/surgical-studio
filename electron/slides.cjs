const PptxGenJS = require('pptxgenjs');
const { stamp } = require('./media.cjs');

async function slides(project,thumb,meta,url,file){
  const pptx=new PptxGenJS();
  pptx.layout='LAYOUT_WIDE';
  pptx.author=project.conference?.surgeon || 'Surgical Studio';
  pptx.title=project.title;
  pptx.lang='zh-CN';
  const paper='111113', white='F7F6F2', gray='B9B9C1', red='EF4555';
  const heading={fontFace:process.platform==='win32'?'SimSun':'宋体-简',charSpacing:1};
  const conf=project.conference||{};
  const page=()=>{
    const slide=pptx.addSlide();slide.background={color:paper};
    return slide;
  };
  const line=(s,x,y,w,h,color)=>s.addShape(pptx.ShapeType.rect,{x,y,w,h,line:{transparency:100},fill:{color}});
  const text=(s,value,x,y,w,h,size,color=white,bold=false,more={})=>{
    if(!value)return;
    s.addText(String(value),{x,y,w,h,lang:'zh-CN',fontFace:process.platform==='win32'?'Microsoft YaHei':'Hiragino Sans GB',fontSize:size,bold,color,margin:0,paraSpaceAfter:0,paraSpaceBefore:0,valign:'middle',fit:'shrink',...more});
  };
  const link=(s,label,x,y,w,h,href)=>s.addShape(pptx.ShapeType.rect,{
    x,y,w,h,altText:label,fill:{color:paper,transparency:99},line:{transparency:100},hyperlink:{url:href},
  });
  const cover=page(),title=project.title||'手术视频回顾';
  line(cover,.78,.81,.56,.055,red);
  text(cover,conf.meeting||'手术视频演示',.78,1.04,5.05,.55,14,gray);
  text(cover,title,.76,1.7,4.96,1.89,title.length>23?22:30,white,true,heading);
  text(cover,conf.surgeon,.78,3.94,5,.46,18);
  text(cover,[conf.hospital,conf.department].filter(Boolean).join('   '),.78,4.44,5,.76,14,gray);
  const w=Math.min(6.62,5.94*meta.width/meta.height),h=w*meta.height/meta.width;
  const x=9.27-w/2,y=3.75-h/2;
  cover.addImage({path:thumb,x,y,w,h,hyperlink:{url}});
  cover.addShape(pptx.ShapeType.triangle,{x:.8,y:6.03,w:.21,h:.22,rotate:90,fill:{color:red},line:{transparency:100}});
  text(cover,'播放手术视频',1.18,5.87,2.18,.54,15,white);
  link(cover,'播放手术视频',.76,5.84,2.65,.76,url);
  text(cover,stamp(meta.duration),3.22,5.93,1.95,.42,13,gray);
  const chapters=project.chapters;
  for(let pageIndex=0;pageIndex<Math.ceil(chapters.length/6);pageIndex++){
    const slide=page(),entries=chapters.slice(pageIndex*6,pageIndex*6+6);
    line(slide,.78,.64,.56,.055,red);
    text(slide,title,.76,.93,9.68,.63,title.length>28?18:25,white,true,heading);
    text(slide,'关键步骤    '+(pageIndex+1)+' / '+Math.ceil(chapters.length/6),10.6,.95,1.95,.52,13,gray,false,{align:'right'});
    const step=Math.min(1.18,5.05/entries.length);
    entries.forEach((c,i)=>{
      const top=1.85+i*step;
      const href=url+'?chapter='+encodeURIComponent(c.id);
      line(slide,.78,top,11.78,.009,'303033');
      text(slide,String(pageIndex*6+i+1).padStart(2,'0'),.78,top,.67,step,15,'FF7783');
      text(slide,c.name,1.62,top,8.5,step,c.name.length>32?14:entries.length<5?21:18);
      text(slide,stamp(c.start),10.14,top,1.58,step,15,gray,false,{align:'right'});
      text(slide,'→',11.95,top,.58,step,18,white,false,{align:'right'});
      link(slide,c.name,.76,top,11.8,step,href);
    });
  }
  await pptx.writeFile({fileName:file});
}
module.exports={slides};
