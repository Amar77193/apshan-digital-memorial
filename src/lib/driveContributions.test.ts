import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSubmissionReferenceId,
  getDrivePreviewUrl,
  resolveTargetArchiveCollection,
  validateEmailOptional,
  validateGoogleDriveUrl,
} from './driveContributions';

describe('driveContributions', () => {
  it('accepts valid HTTPS Google Drive file, folder, docs, and open?id links', () => {
    const fileRes = validateGoogleDriveUrl(
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456/view?usp=sharing',
    );
    assert.equal(fileRes.valid, true);
    assert.equal(fileRes.fileId, '1AbCdEfGhIjKlMnOpQrStUvWxYz123456');
    assert.equal(fileRes.isFolder, false);

    const folderRes = validateGoogleDriveUrl(
      'https://drive.google.com/drive/folders/1FolderIdExample_9876543210?usp=drive_link',
    );
    assert.equal(folderRes.valid, true);
    assert.equal(folderRes.isFolder, true);

    const openRes = validateGoogleDriveUrl('https://drive.google.com/open?id=1OpenIdExample_123456789');
    assert.equal(openRes.valid, true);
    assert.equal(openRes.fileId, '1OpenIdExample_123456789');

    const docsRes = validateGoogleDriveUrl(
      'https://docs.google.com/document/d/1DocExampleId_1234567890/edit?usp=sharing',
    );
    assert.equal(docsRes.valid, true);
  });

  it('rejects empty, non-HTTPS, non-Google, javascript:, and executable links', () => {
    assert.equal(validateGoogleDriveUrl('').valid, false);
    assert.equal(validateGoogleDriveUrl('http://drive.google.com/file/d/1AbCdEfGhIjKlMnOp').valid, false);
    assert.equal(validateGoogleDriveUrl('javascript:alert(1)').valid, false);
    assert.equal(validateGoogleDriveUrl('https://dropbox.com/s/1234567890/photo.jpg').valid, false);
    assert.equal(validateGoogleDriveUrl('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/malware.exe').valid, false);
    assert.equal(validateGoogleDriveUrl('https://drive.google.com/drive/my-drive').valid, false);
  });

  it('generates valid CON-XXXXXX reference IDs and validates optional emails', () => {
    const id = generateSubmissionReferenceId();
    assert.match(id, /^CON-[A-Z0-9]{8}$/);
    assert.equal(validateEmailOptional(''), true);
    assert.equal(validateEmailOptional('family@example.com'), true);
    assert.equal(validateEmailOptional('not-an-email'), false);
  });

  it('routes approved content types to the right public archive collection', () => {
    assert.equal(resolveTargetArchiveCollection('photograph'), 'mediaItems');
    assert.equal(resolveTargetArchiveCollection('video'), 'mediaItems');
    assert.equal(resolveTargetArchiveCollection('audio_recording'), 'audioRecordings');
    assert.equal(resolveTargetArchiveCollection('voice_message'), 'audioRecordings');
    assert.equal(resolveTargetArchiveCollection('document'), 'documents');
    assert.equal(resolveTargetArchiveCollection('personal_record'), 'documents');
    assert.equal(resolveTargetArchiveCollection('conversation'), 'sharedLinks');
    assert.equal(resolveTargetArchiveCollection('other'), 'sharedLinks');
    assert.equal(
      getDrivePreviewUrl('1AbCdEfGhIjKlMnOpQrSt'),
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrSt/preview',
    );
  });
});
