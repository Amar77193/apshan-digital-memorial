import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatAudioTime,
  parseAudioTime,
  parseAvailableTracksJson,
  parsePageAssignmentsJson,
  resolveMusicPageKey,
  validateAudioFile,
  validateTrimRange,
  validateYoutubeUrl,
} from './musicSystem';

describe('musicSystem', () => {
  it('validates supported audio formats and size limits', () => {
    assert.equal(validateAudioFile({ name: 'piano.mp3', size: 2_000_000, type: 'audio/mpeg' }).valid, true);
    assert.equal(validateAudioFile({ name: 'ambient.wav', size: 5_000_000, type: 'audio/wav' }).valid, true);
    assert.equal(validateAudioFile({ name: 'flute.ogg', size: 1_000_000, type: 'audio/ogg' }).valid, true);
    assert.equal(validateAudioFile({ name: 'memo.m4a', size: 1_000_000, type: 'audio/mp4' }).valid, true);
    assert.equal(validateAudioFile({ name: 'script.exe', size: 500_000, type: 'application/octet-stream' }).valid, false);
    assert.equal(validateAudioFile({ name: 'huge.wav', size: 40 * 1024 * 1024, type: 'audio/wav' }).valid, false);
    assert.equal(validateAudioFile({ name: 'empty.mp3', size: 0, type: 'audio/mpeg' }).valid, false);
  });

  it('parses and formats MM:SS times and validates trim segments', () => {
    assert.equal(formatAudioTime(75), '01:15');
    assert.equal(formatAudioTime(160), '02:40');
    assert.equal(parseAudioTime('01:15'), 75);
    assert.equal(parseAudioTime('02:40'), 160);
    assert.equal(parseAudioTime('45'), 45);
    assert.equal(parseAudioTime('99:99'), null);

    assert.equal(validateTrimRange(75, 160, 275).valid, true);
    assert.equal(validateTrimRange(160, 75, 275).valid, false);
    assert.equal(validateTrimRange(10, 300, 275).valid, false);
    assert.equal(validateTrimRange(-5, 30, 275).valid, false);
  });

  it('validates YouTube URLs and extracts video IDs safely', () => {
    const watch = validateYoutubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s');
    assert.equal(watch.valid, true);
    assert.equal(watch.videoId, 'dQw4w9WgXcQ');

    const short = validateYoutubeUrl('https://youtu.be/dQw4w9WgXcQ');
    assert.equal(short.valid, true);
    assert.equal(short.videoId, 'dQw4w9WgXcQ');

    const music = validateYoutubeUrl('https://music.youtube.com/watch?v=dQw4w9WgXcQ');
    assert.equal(music.valid, true);

    assert.equal(validateYoutubeUrl('https://vimeo.com/123456789').valid, false);
    assert.equal(validateYoutubeUrl('javascript:alert(1)').valid, false);
    assert.equal(validateYoutubeUrl('http://youtube.com/watch?v=dQw4w9WgXcQ').valid, false);
  });

  it('parses bounded track/page JSON configs and resolves MusicPageKey cleanly', () => {
    const tracks = parseAvailableTracksJson(
      JSON.stringify([{ assetId: 'aud_1', label: 'Quiet Piano', startTime: 30, endTime: 105, loopEnabled: true }]),
    );
    assert.equal(tracks.length, 1);
    assert.equal(tracks[0].startTime, 30);
    assert.equal(tracks[0].endTime, 105);

    const pages = parsePageAssignmentsJson(JSON.stringify(['home', 'garden', 'not-a-page']));
    assert.deepEqual(pages, ['home', 'garden']);

    assert.equal(resolveMusicPageKey('home'), 'home');
    assert.equal(resolveMusicPageKey('admin'), null);
    assert.equal(resolveMusicPageKey('home', { companionOpen: true }), 'companion');
    assert.equal(resolveMusicPageKey('garden', { candleTerraceActive: true }), 'candles');
  });
});
