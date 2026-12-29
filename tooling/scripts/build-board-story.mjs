#!/usr/bin/env node
// Turns the board's own recording of one run into the board-story clip: content/media/web/board-story.webm, .mp4 and -poster.png, and docs/screenshots/board-story.gif.
//
//   npm run record:board && node tooling/scripts/build-board-story.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { REPO_ROOT } from './lib/storybook-browser.mjs';

const RECORDING = join(REPO_ROOT, '.record', 'board-spec-journey');
if (!existsSync(join(RECORDING, 'recording.json'))) {
    console.error('no .record/board-spec-journey; run npm run record:board first');
    process.exit(2);
}
const { fps, frames } = JSON.parse(readFileSync(join(RECORDING, 'recording.json'), 'utf8'));
const web = (suffix) => join(REPO_ROOT, 'content', 'media', 'web', `board-story${suffix}`);
const gif = join(REPO_ROOT, 'docs', 'screenshots', 'board-story.gif');
const tmp = mkdtempSync(join(tmpdir(), 'board-story-'));
const ffmpeg = (...args) => execFileSync('ffmpeg', ['-y', '-v', 'error', ...args], { stdio: 'inherit' });
// The board on the site's ground, 1920 by 1080.
const input = ['-framerate', String(fps), '-i', join(RECORDING, '%04d.png')];
const frame = 'scale=1672:-2:flags=lanczos,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x1d1642,setsar=1';
try {
    const vp9 = ['-vf', `${frame},format=yuv420p`, '-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '34', '-row-mt', '1', '-g', '120', '-deadline', 'good', '-cpu-used', '2', '-passlogfile', join(tmp, 'pass')];
    ffmpeg(...input, ...vp9, '-pass', '1', '-f', 'null', '-');
    ffmpeg(...input, ...vp9, '-pass', '2', web('.webm'));
    ffmpeg(...input, '-vf', `${frame},format=yuv420p`, '-an', '-c:v', 'libx264', '-crf', '22', '-preset', 'veryslow', '-profile:v', 'main', '-level', '4.0', '-movflags', '+faststart', web('.mp4'));
    ffmpeg('-i', web('.webm'), '-frames:v', '1', '-compression_level', '100', '-pred', 'mixed', web('-poster.png'));
    ffmpeg(...input, '-vf', `${frame},scale=880:-2:flags=lanczos,palettegen=stats_mode=diff:max_colors=128`, join(tmp, 'pal.png'));
    ffmpeg(...input, '-i', join(tmp, 'pal.png'), '-lavfi', `${frame},scale=880:-2:flags=lanczos[x];[x][1:v]paletteuse=dither=none:diff_mode=rectangle`, join(tmp, 'raw.gif'));
    execFileSync('gifsicle', ['-O3', '--lossy=30', '--loop', join(tmp, 'raw.gif'), '-o', gif], { stdio: 'inherit' });
} finally {
    rmSync(tmp, { recursive: true, force: true });
}
console.log(`board-story: ${frames} frames, ${(frames / fps).toFixed(1)} s`);
