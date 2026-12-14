const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const sharp = require('sharp');
const root = path.resolve(__dirname, '..'), set = path.join(root, 'assets', 'icon.iconset');
fs.mkdirSync(set, { recursive: true });
const input = path.join(root, 'assets', 'icon.svg');
(async () => {
  for (const size of [16, 32, 128, 256, 512]) {
    await sharp(input).resize(size, size).png().toFile(path.join(set, `icon_${size}x${size}.png`));
    await sharp(input).resize(size * 2, size * 2).png().toFile(path.join(set, `icon_${size}x${size}@2x.png`));
  }
  const result = spawnSync('iconutil', ['-c', 'icns', set, '-o', path.join(root, 'assets', 'icon.icns')], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.stderr);
  fs.rmSync(set, { recursive: true, force: true });
  console.log('Created assets/icon.icns');
})().catch(e => { console.error(e); process.exit(1); });
