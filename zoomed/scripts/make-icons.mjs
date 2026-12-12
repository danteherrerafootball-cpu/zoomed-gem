import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const publicDir = path.join(root, 'public');
const svgPath = path.join(publicDir, 'icon.svg');

const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <rect width="512" height="512" fill="#1A1612"/>
  <rect x="122" y="122" width="268" height="268" rx="46" stroke="#FFD60A" stroke-width="22"/>
  <path
    d="M256 184C261 221 291 251 328 256C291 261 261 291 256 328C251 291 221 261 184 256C221 251 251 221 256 184Z"
    fill="#FFD60A"
  />
</svg>`;

async function main() {
  const svgBuffer = fs.readFileSync(svgPath);

  await sharp(svgBuffer)
    .resize(192, 192)
    .png()
    .toFile(path.join(publicDir, 'icon-192.png'));

  await sharp(svgBuffer)
    .resize(512, 512)
    .png()
    .toFile(path.join(publicDir, 'icon-512.png'));

  await sharp(Buffer.from(maskableSvg))
    .resize(512, 512)
    .png()
    .toFile(path.join(publicDir, 'icon-maskable-512.png'));

  await sharp(svgBuffer)
    .resize(180, 180)
    .png()
    .toFile(path.join(publicDir, 'apple-touch-icon.png'));

  console.log('Generated PWA icons in public/');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
