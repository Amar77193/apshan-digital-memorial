import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractSafeYouTubeVideoId,
  isValidOptionalArchiveUrl,
  sanitizeArchiveUrl,
  sanitizeExternalUrl,
} from './urlSecurity.ts';
import {
  extractDriveImageCandidates,
  validateGoogleDriveUrl,
  validateGoogleFormUrl,
} from './driveContributions.ts';

test('sanitizeExternalUrl accepts clean https URLs and rejects unsafe inputs', () => {
  assert.equal(sanitizeExternalUrl('https://example.com/memory?id=1'), 'https://example.com/memory?id=1');
  assert.equal(sanitizeExternalUrl('https://youtu.be/dQw4w9WgXcQ'), 'https://youtu.be/dQw4w9WgXcQ');

  // Dangerous schemes / downgrade / non-external refs
  assert.equal(sanitizeExternalUrl('http://example.com/insecure'), '');
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeExternalUrl('JAVASCRIPT:alert(1)'), '');
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(sanitizeExternalUrl('vbscript:msgbox(1)'), '');
  assert.equal(sanitizeExternalUrl('//evil.com/path'), '');
  assert.equal(sanitizeExternalUrl('fsmedia:abc123_def'), '');
  assert.equal(sanitizeExternalUrl('/assets/photo.jpg'), '');

  // Credential spoofing, custom ports, backslashes, control chars, malformed hosts
  assert.equal(sanitizeExternalUrl('https://google.com:pass@evil.com/path'), '');
  assert.equal(sanitizeExternalUrl('https://user@example.com/'), '');
  assert.equal(sanitizeExternalUrl('https://example.com:8443/path'), '');
  assert.equal(sanitizeExternalUrl('https://example.com\\@evil.com'), '');
  assert.equal(sanitizeExternalUrl('https://example.com/\r\nSet-Cookie:a=1'), '');
  assert.equal(sanitizeExternalUrl('https://localhost/admin'), '');
  assert.equal(sanitizeExternalUrl('https://example..com/path'), '');
});

test('sanitizeArchiveUrl allows valid local assets and fsmedia IDs without traversal', () => {
  assert.equal(sanitizeArchiveUrl('fsmedia:img_01-abc'), 'fsmedia:img_01-abc');
  assert.equal(sanitizeArchiveUrl('/assets/gallery/photo.webp'), '/assets/gallery/photo.webp');
  assert.equal(sanitizeArchiveUrl('/src/assets/cover.jpg'), '/src/assets/cover.jpg');
  assert.equal(sanitizeArchiveUrl('/assets/../../etc/passwd'), '');
  assert.equal(sanitizeArchiveUrl('/assets/..\\secret.png'), '');
  assert.equal(sanitizeArchiveUrl('fsmedia:bad/id'), '');
  assert.equal(sanitizeArchiveUrl('http://example.com/x.png'), '');
  assert.equal(isValidOptionalArchiveUrl(''), true);
  assert.equal(isValidOptionalArchiveUrl('javascript:alert(1)'), false);
});

test('extractSafeYouTubeVideoId blocks spoofed hostnames', () => {
  assert.equal(extractSafeYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractSafeYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractSafeYouTubeVideoId('https://m.youtube.com/shorts/abc123XYZ_9'), 'abc123XYZ_9');
  assert.equal(extractSafeYouTubeVideoId('https://evil.com/?youtube.com/watch?v=dQw4w9WgXcQ'), '');
  assert.equal(extractSafeYouTubeVideoId('https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ'), '');
  assert.equal(extractSafeYouTubeVideoId('https://user@youtube.com/watch?v=dQw4w9WgXcQ'), '');
});

test('Drive and Form validators block embedded credentials, backslashes, and unsafe image fallbacks', () => {
  assert.equal(
    validateGoogleDriveUrl('https://drive.google.com/file/d/1aBcDeFgHiJkLmNoPq/view').valid,
    true,
  );
  assert.equal(
    validateGoogleDriveUrl('https://user:pass@drive.google.com/file/d/1aBcDeFgHiJkLmNoPq/view').valid,
    false,
  );
  assert.equal(
    validateGoogleDriveUrl('https://drive.google.com:8080/file/d/1aBcDeFgHiJkLmNoPq/view').valid,
    false,
  );
  assert.equal(
    validateGoogleFormUrl('https://user@docs.google.com/forms/d/e/12345/viewform').valid,
    false,
  );
  assert.deepEqual(extractDriveImageCandidates('javascript:alert(1)'), []);
  assert.deepEqual(extractDriveImageCandidates('http://example.com/a.jpg'), []);
  assert.deepEqual(extractDriveImageCandidates('https://drive.google.com/drive/folders/123456789012'), []);
});
