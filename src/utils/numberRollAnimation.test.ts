import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseFormattedMetric,
  interpolateFormattedMetric,
} from './numberRollAnimation';

test('parseFormattedMetric and interpolateFormattedMetric animate Vietnamese compact stats cleanly', () => {
  const likes = parseFormattedMetric('679');
  assert.equal(likes.animatable, true);
  assert.equal(likes.numericValue, 679);
  assert.equal(interpolateFormattedMetric(likes, 0), '0');
  assert.equal(interpolateFormattedMetric(likes, 1), '679');

  const views = parseFormattedMetric('40,1 N');
  assert.equal(views.animatable, true);
  assert.equal(views.numericValue, 40.1);
  assert.equal(views.decimals, 1);
  assert.equal(views.decimalSeparator, ',');
  assert.equal(views.suffix, ' N');
  assert.equal(interpolateFormattedMetric(views, 0), '0,0 N');
  assert.equal(interpolateFormattedMetric(views, 1), '40,1 N');

  const dotted = parseFormattedMetric('214.041');
  assert.equal(dotted.animatable, true);
  assert.equal(dotted.numericValue, 214041);
  assert.equal(dotted.thousandSeparator, '.');
  assert.equal(interpolateFormattedMetric(dotted, 1), '214.041');

  const dateTop = parseFormattedMetric('5 thg 11');
  assert.equal(dateTop.animatable, true);
  assert.equal(dateTop.numericValue, 5);
  assert.equal(dateTop.suffix, ' thg 11');
  assert.equal(interpolateFormattedMetric(dateTop, 1), '5 thg 11');

  const year = parseFormattedMetric('2026');
  assert.equal(year.animatable, true);
  assert.equal(interpolateFormattedMetric(year, 0), '2012');
  assert.equal(interpolateFormattedMetric(year, 1), '2026');
});

test('parseFormattedMetric gracefully preserves non-numeric labels', () => {
  const live = parseFormattedMetric('Đang phát');
  assert.equal(live.animatable, false);
  assert.equal(interpolateFormattedMetric(live, 0.5), 'Đang phát');
});
