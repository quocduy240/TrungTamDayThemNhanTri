#!/usr/bin/env node
/**
 * Deterministic Public Image Optimizer for Trung Tâm Nhân Trí.
 * Converts JPEG/PNG assets in public/assets/activities & public/assets/stem
 * into max-1280px WebP (target < 100 KB) and optimizes legacy .jpg copies
 * (target < 150 KB) for Facebook/Zalo OG crawlers & existing D1 records.
 *
 * Usage:
 *   node scripts/optimize-public-images.mjs
 *   node scripts/optimize-public-images.mjs --check
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const TARGET_DIRS = [
  path.resolve('public/assets/activities'),
  path.resolve('public/assets/stem'),
];
const MAX_WIDTH = 1280;
const WEBP_QUALITY = 80;
const JPEG_QUALITY = 76;
const TARGET_WEBP_KB = 100;
const TARGET_JPG_KB = 150;

const checkOnly = process.argv.includes('--check');

function hasCommand(cmd) {
  try {
    execFileSync('which', [cmd], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function tryLoadSharp() {
  try {
    const mod = await import('sharp');
    return mod.default || mod;
  } catch {
    return null;
  }
}

function formatKb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

async function convertWithSharp(sharp, srcPath, webpPath, jpgPath) {
  const inputBuffer = fs.readFileSync(srcPath);
  await sharp(inputBuffer)
    .rotate()
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY, effort: 5 })
    .toFile(webpPath);

  let q = JPEG_QUALITY;
  while (q >= 55) {
    const buf = await sharp(inputBuffer)
      .rotate()
      .resize({ width: MAX_WIDTH, withoutEnlargement: true })
      .jpeg({ quality: q, progressive: true, mozjpeg: true })
      .toBuffer();
    fs.writeFileSync(jpgPath, buf);
    if (buf.length <= TARGET_JPG_KB * 1024 || q <= 55) break;
    q -= 8;
  }
}

function convertWithImageMagick(srcPath, webpPath, jpgPath) {
  let webpQ = WEBP_QUALITY;
  while (webpQ >= 55) {
    execFileSync('convert', [
      srcPath,
      '-auto-orient',
      '-strip',
      '-resize',
      `${MAX_WIDTH}x${MAX_WIDTH}>`,
      '-quality',
      String(webpQ),
      webpPath,
    ]);
    if (fs.statSync(webpPath).size <= TARGET_WEBP_KB * 1024 || webpQ <= 55) break;
    webpQ -= 8;
  }

  let jpgQ = JPEG_QUALITY;
  const tmpJpg = `${jpgPath}.opt.tmp.jpg`;
  while (jpgQ >= 55) {
    execFileSync('convert', [
      srcPath,
      '-auto-orient',
      '-strip',
      '-resize',
      `${MAX_WIDTH}x${MAX_WIDTH}>`,
      '-sampling-factor',
      '4:2:0',
      '-interlace',
      'Plane',
      '-quality',
      String(jpgQ),
      tmpJpg,
    ]);
    if (fs.statSync(tmpJpg).size <= TARGET_JPG_KB * 1024 || jpgQ <= 55) break;
    jpgQ -= 8;
  }
  fs.renameSync(tmpJpg, jpgPath);
}

function convertWithFfmpeg(srcPath, webpPath, jpgPath) {
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-i',
    srcPath,
    '-vf',
    `scale='min(${MAX_WIDTH},iw)':-2`,
    '-c:v',
    'libwebp',
    '-quality',
    String(WEBP_QUALITY),
    webpPath,
  ]);
  const tmpJpg = `${jpgPath}.opt.tmp.jpg`;
  execFileSync('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-i',
    srcPath,
    '-vf',
    `scale='min(${MAX_WIDTH},iw)':-2`,
    '-q:v',
    '6',
    tmpJpg,
  ]);
  fs.renameSync(tmpJpg, jpgPath);
}

async function main() {
  const sharp = await tryLoadSharp();
  const useConvert = !sharp && hasCommand('convert');
  const useFfmpeg = !sharp && !useConvert && hasCommand('ffmpeg');

  if (!checkOnly && !sharp && !useConvert && !useFfmpeg) {
    console.error('[optimize-public-images] Không tìm thấy sharp, ImageMagick (convert) hoặc ffmpeg.');
    process.exit(1);
  }

  const engine = sharp ? 'sharp' : useConvert ? 'imagemagick' : useFfmpeg ? 'ffmpeg' : 'check-only';
  let totalBefore = 0;
  let totalWebp = 0;
  let totalJpg = 0;
  let count = 0;

  for (const dir of TARGET_DIRS) {
    if (!fs.existsSync(dir)) continue;
    const files = fs
      .readdirSync(dir)
      .filter((f) => /\.(jpe?g|png)$/i.test(f))
      .sort();

    for (const file of files) {
      const srcPath = path.join(dir, file);
      const base = file.replace(/\.(jpe?g|png)$/i, '');
      const webpPath = path.join(dir, `${base}.webp`);
      const beforeBytes = fs.statSync(srcPath).size;
      totalBefore += beforeBytes;

      if (!checkOnly) {
        if (sharp) {
          await convertWithSharp(sharp, srcPath, webpPath, srcPath);
        } else if (useConvert) {
          convertWithImageMagick(srcPath, webpPath, srcPath);
        } else if (useFfmpeg) {
          convertWithFfmpeg(srcPath, webpPath, srcPath);
        }
      }

      const afterJpgBytes = fs.statSync(srcPath).size;
      const afterWebpBytes = fs.existsSync(webpPath) ? fs.statSync(webpPath).size : 0;
      totalJpg += afterJpgBytes;
      totalWebp += afterWebpBytes;
      count += 1;

      console.log(
        `[${engine}] ${path.relative(process.cwd(), srcPath)}: ${formatKb(beforeBytes)} -> jpg ${formatKb(afterJpgBytes)} | webp ${formatKb(afterWebpBytes)}`,
      );
    }
  }

  console.log(
    `\nSummary (${count} images): before=${formatKb(totalBefore)}, optimized-jpg=${formatKb(totalJpg)}, webp=${formatKb(totalWebp)}`,
  );
}

main().catch((err) => {
  console.error('[optimize-public-images] Lỗi:', err instanceof Error ? err.message : err);
  process.exit(1);
});
