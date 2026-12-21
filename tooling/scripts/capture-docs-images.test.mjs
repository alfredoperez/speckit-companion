import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PNG } from 'pngjs';
import { sameRender } from './capture-docs-images.mjs';

/** A 4x4 grey PNG with `count` pixels' red channel moved by `delta`. */
function png(count = 0, delta = 0, width = 4) {
    const img = new PNG({ width, height: 4 });
    img.data.fill(128);
    for (let p = 0; p < count; p++) img.data[p * 4] += delta;
    return PNG.sync.write(img);
}

test('a render within the noise tolerance is the same image', () => {
    assert.ok(sameRender(png(), png(12, 50)));
    assert.ok(sameRender(png(), png(16, 8)));
});

test('a real change, or a new size, is not', () => {
    assert.ok(!sameRender(png(), png(13, 50)));
    assert.ok(!sameRender(png(), png(0, 0, 5)));
});
