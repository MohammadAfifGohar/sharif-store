import assert from "node:assert/strict";
import test from "node:test";

import {
  isLightWordpressFormat,
  parseWordpressSrcset,
  pickWordpressImage,
} from "../src/lib/wordpress-image";

const base = "https://api.thesharifstore.in/wp-content/uploads/2026/12";
const srcset = [
  `${base}/perfume.jpg 2000w`,
  `${base}/perfume-300x300.jpg 300w`,
  `${base}/perfume-1024x1024.jpg 1024w`,
  `${base}/perfume-150x150.jpg 150w`,
  `${base}/perfume-600x600.jpg 600w`,
].join(", ");

test("reads a WordPress srcset smallest first", () => {
  assert.deepEqual(
    parseWordpressSrcset(srcset).map((size) => size.width),
    [150, 300, 600, 1024, 2000],
  );
});

test("skips broken entries and handles a missing srcset", () => {
  assert.deepEqual(parseWordpressSrcset(undefined), []);
  assert.deepEqual(parseWordpressSrcset(""), []);
  assert.deepEqual(
    parseWordpressSrcset(`${base}/a.jpg, ${base}/b.jpg 2x, ${base}/c.jpg 0w`),
    [],
  );
});

test("picks the smallest size that is wide enough", () => {
  const sizes = parseWordpressSrcset(srcset);
  assert.equal(pickWordpressImage(sizes, 96), `${base}/perfume-150x150.jpg`);
  assert.equal(pickWordpressImage(sizes, 300), `${base}/perfume-300x300.jpg`);
  assert.equal(pickWordpressImage(sizes, 384), `${base}/perfume-600x600.jpg`);
  assert.equal(pickWordpressImage(sizes, 1080), `${base}/perfume.jpg`);
});

test("falls back to the largest size when none is wide enough", () => {
  const sizes = parseWordpressSrcset(`${base}/a-300x300.jpg 300w, ${base}/a.jpg 800w`);
  assert.equal(pickWordpressImage(sizes, 3840), `${base}/a.jpg`);
  assert.equal(pickWordpressImage([], 300), undefined);
});

test("only JPEG and WebP use WordPress sizes; PNG stays with the optimizer", () => {
  assert.equal(isLightWordpressFormat(`${base}/a.jpg`), true);
  assert.equal(isLightWordpressFormat(`${base}/a.JPEG`), true);
  assert.equal(isLightWordpressFormat(`${base}/a.webp`), true);
  assert.equal(isLightWordpressFormat(`${base}/a.png`), false);
  assert.equal(isLightWordpressFormat(`${base}/a.gif`), false);
  assert.equal(isLightWordpressFormat("not a url"), false);
});
