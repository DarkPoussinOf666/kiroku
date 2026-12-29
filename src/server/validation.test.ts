import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  validateCreateMediaBody,
  validateCreateUnitLogBody,
  validateUpdateMediaBody,
} from './validation.ts';

describe('validateCreateMediaBody', () => {
  it('accepts a valid media item payload', () => {
    const res = validateCreateMediaBody({
      title: ' Dune ',
      mediaType: 'book',
      status: 'in_progress',
      workStatus: 'ended',
      releaseDate: '1965-08',
      releaseYear: 1965,
      totalPages: 720,
      overallRating: 9,
      officialUrl: 'https://openlibrary.org/works/OL893415W',
      customRecapUrl: 'https://www.babelio.com/livres/Herbert-Dune/123',
      coverUrl: 'https://covers.openlibrary.org/b/id/1-L.jpg',
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.data.title, 'Dune');
      assert.equal(res.data.mediaType, 'book');
      assert.equal(res.data.overallRating, 9);
    }
  });

  it('rejects invalid enums, missing title, out-of-range ratings, and unsafe URLs', () => {
    assert.equal(validateCreateMediaBody({ mediaType: 'book' }).ok, false);
    assert.equal(validateCreateMediaBody({ title: 'X', mediaType: 'podcast' }).ok, false);
    assert.equal(
      validateCreateMediaBody({ title: 'X', mediaType: 'book', status: 'archived' }).ok,
      false
    );
    assert.equal(
      validateCreateMediaBody({ title: 'X', mediaType: 'book', workStatus: 'unknown' }).ok,
      false
    );
    assert.equal(
      validateCreateMediaBody({ title: 'X', mediaType: 'book', overallRating: 11 }).ok,
      false
    );
    assert.equal(
      validateCreateMediaBody({ title: 'X', mediaType: 'book', overallRating: 0 }).ok,
      false
    );
    assert.equal(
      validateCreateMediaBody({
        title: 'X',
        mediaType: 'book',
        customRecapUrl: 'javascript:alert(1)',
      }).ok,
      false
    );
    assert.equal(
      validateCreateMediaBody({
        title: 'X',
        mediaType: 'book',
        officialUrl: 'data:text/plain,hi',
      }).ok,
      false
    );
  });

  it('validates seasonsBreakdown entries', () => {
    assert.equal(
      validateCreateMediaBody({
        title: 'Severance',
        mediaType: 'series',
        seasonsBreakdown: [{ seasonNumber: 1, episodeCount: 9, airYear: 2022 }],
      }).ok,
      true
    );
    assert.equal(
      validateCreateMediaBody({
        title: 'Severance',
        mediaType: 'series',
        seasonsBreakdown: [{ seasonNumber: 0, episodeCount: 9 }],
      }).ok,
      false
    );
    assert.equal(
      validateCreateMediaBody({
        title: 'Severance',
        mediaType: 'series',
        seasonsBreakdown: [{ seasonNumber: 1, episodeCount: -2 }],
      }).ok,
      false
    );
  });
});

describe('validateUpdateMediaBody', () => {
  it('accepts partial updates and rejects empty title or invalid dates', () => {
    assert.equal(validateUpdateMediaBody({ currentPage: 42, status: 'paused' }).ok, true);
    assert.equal(validateUpdateMediaBody({ title: '' }).ok, false);
    assert.equal(validateUpdateMediaBody({ startedAt: '2026-13' }).ok, false);
    assert.equal(validateUpdateMediaBody({ coverUrl: '//evil.example/a.png' }).ok, false);
  });
});

describe('validateCreateUnitLogBody', () => {
  it('accepts valid unit log entries and defaults trackedDate', () => {
    const res = validateCreateUnitLogBody({
      mediaItemId: 5,
      unitType: 'reading_session',
      pageNumber: 120,
      chapterNumber: 4,
      rating: 8,
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.data.mediaItemId, 5);
      assert.equal(res.data.pageNumber, 120);
      assert.match(res.data.trackedDate, /^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('rejects invalid unitType, mediaItemId, rating, and date', () => {
    assert.equal(validateCreateUnitLogBody({ mediaItemId: 0, unitType: 'episode' }).ok, false);
    assert.equal(validateCreateUnitLogBody({ mediaItemId: 1, unitType: 'note' }).ok, false);
    assert.equal(
      validateCreateUnitLogBody({ mediaItemId: 1, unitType: 'episode', rating: 12 }).ok,
      false
    );
    assert.equal(
      validateCreateUnitLogBody({
        mediaItemId: 1,
        unitType: 'episode',
        trackedDate: '29/12/2026',
      }).ok,
      false
    );
  });
});
