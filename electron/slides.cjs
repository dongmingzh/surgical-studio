const PptxGenJS = require('pptxgenjs');
const { stamp } = require('./media.cjs');

const colors = {
  paper: 'F7F6F2',
  ink: '242421',
  muted: '5B5853',
  line: 'DEDAD1',
  accent: '9C2436',
  matte: '17181B',
};
const bodyFont = process.platform === 'win32' ? 'Microsoft YaHei' : 'Hiragino Sans GB';
const titleFont = process.platform === 'win32' ? 'SimSun' : '宋体-简';
const chaptersPerSlide = 6;

async function slides(project, thumb, meta, url, file) {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = project.conference?.surgeon || 'Surgical Studio';
  pptx.title = project.title;
  pptx.lang = 'zh-CN';

  const title = project.title || '手术视频回顾';
  const conference = project.conference || {};
  function page() {
    const slide = pptx.addSlide();
    slide.background = { color: colors.paper };
    return slide;
  }
  function rect(slide, x, y, w, h, color) {
    slide.addShape(pptx.ShapeType.rect, {
      x, y, w, h, line: { transparency: 100 }, fill: { color },
    });
  }
  function text(slide, value, x, y, w, h, fontSize, options = {}) {
    if (!value) return;
    slide.addText(String(value), {
      x, y, w, h, fontSize, margin: 0, lang: 'zh-CN',
      fontFace: bodyFont, color: colors.ink, valign: 'middle',
      paraSpaceAfter: 0, paraSpaceBefore: 0, fit: 'shrink', ...options,
    });
  }
  function link(slide, label, x, y, w, h, href) {
    slide.addShape(pptx.ShapeType.rect, {
      x, y, w, h, altText: label, fill: { color: colors.paper, transparency: 99 },
      line: { transparency: 100 }, hyperlink: { url: href },
    });
  }

  const cover = page();
  text(cover, conference.meeting, .72, 1.26, 4.02, .55, 16, { color: colors.muted });
  text(cover, title, .70, 1.96, 4.0, 1.90, title.length > 36 ? 27 : 38,
    { fontFace: titleFont, bold: true });
  const credit = [conference.hospital, conference.department].filter(Boolean).join(' · ');
  text(cover, conference.surgeon, .72, 4.15, 3.95, .60, 19);
  text(cover, credit, .72, conference.surgeon ? 4.81 : 4.15, 4.0, .67, 15, { color: colors.muted });

  const frame = { x: 5.06, y: 1.26, w: 7.55, h: 4.25 };
  const ratio = meta.width / meta.height || 16 / 9;
  const w = Math.min(frame.w, frame.h * ratio);
  const h = w / ratio;
  rect(cover, frame.x, frame.y, frame.w, frame.h, colors.matte);
  cover.addImage({
    path: thumb, x: frame.x + (frame.w - w) / 2, y: frame.y + (frame.h - h) / 2,
    w, h, hyperlink: { url }, altText: '视频封面',
  });
  rect(cover, .72, 6.16, 11.89, .012, colors.line);
  text(cover, '播放视频  →', .72, 6.36, 2.5, .40, 18, { color: colors.accent, bold: true });
  link(cover, '播放视频', .71, 6.32, 2.55, .56, url);
  text(cover, stamp(meta.duration), 9.98, 6.37, 2.63, .39, 17, { align: 'right', color: colors.muted });

  const chapters = project.chapters;
  const pageCount = Math.ceil(chapters.length / chaptersPerSlide);
  for (let index = 0; index < pageCount; index++) {
    const slide = page();
    const offset = index * chaptersPerSlide;
    const entries = chapters.slice(offset, offset + chaptersPerSlide);
    text(slide, title, .72, .48, 10, .38, 14, { color: colors.muted });
    text(slide, '关键步骤', .69, .96, 8, .80, 39, { fontFace: titleFont, bold: true });
    if (pageCount > 1) text(slide, `${index + 1} / ${pageCount}`, 10.2, 1.21, 2.4, .45, 15,
      { align: 'right', color: colors.muted });

    const rowHeight = entries.length > 4 ? .73 : 1.08;
    entries.forEach((chapter, row) => {
      const y = 2.04 + row * rowHeight;
      rect(slide, .72, y, 11.89, .012, colors.line);
      text(slide, String(offset + row + 1).padStart(2, '0'), .74, y + .02, .59, rowHeight, 17,
        { color: colors.muted });
      text(slide, chapter.name, 1.48, y + .02, 8.4, rowHeight, chapter.name.length > 25 ? 20 : 26,
        { bold: true });
      text(slide, stamp(chapter.start), 9.95, y + .02, 1.99, rowHeight, 18,
        { align: 'right', color: colors.muted });
      text(slide, '→', 12.10, y + .02, .48, rowHeight, 21, { align: 'right', color: colors.accent });
      link(slide, chapter.name, .72, y + .014, 11.89, rowHeight - .014,
        url + '?chapter=' + encodeURIComponent(chapter.id));
    });
    rect(slide, .72, 2.04 + entries.length * rowHeight, 11.89, .012, colors.line);
    text(slide, '放映时点击步骤名称，跳到对应画面。', .72, 6.70, 9.5, .35, 14, { color: colors.muted });
  }
  await pptx.writeFile({ fileName: file });
}

module.exports = { slides };
