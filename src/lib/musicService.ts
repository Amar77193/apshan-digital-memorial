import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
  type UploadTaskSnapshot,
} from 'firebase/storage';
import {
  auth,
  createDocumentId,
  db,
  handleFirestoreError,
  OperationType,
  storage,
} from './firebase';
import {
  DEFAULT_UPLOAD_INSTRUCTIONS,
  deriveGoogleFormEmbedUrl,
  extractGoogleDriveFolderId,
  extractGoogleSpreadsheetId,
  generateSubmissionReferenceId,
  getContentTypeLabel,
  getRelationshipLabel,
  getSubmissionFiles,
  resolveTargetArchiveCollection,
  validateEmailOptional,
  validateGoogleDriveUrl,
  validateGoogleFormUrl,
} from './driveContributions';
import {
  copyDriveFileToWebsiteStorage,
  fetchDriveFileMeta,
  fetchSpreadsheetValues,
  parseSheetRowsToSubmissions,
  revokeDriveFilePublicViewer,
  setDriveFilePublicViewer,
} from './googleWorkspace';
import {
  AUDIO_MAX_UPLOAD_BYTES,
  parseAvailableTracksJson,
  parsePageAssignmentsJson,
  validateAudioFile,
  validateYoutubeUrl,
} from './musicSystem';
import type {
  AudioAsset,
  ContentSubmission,
  ContributionAdminSettings,
  ContributionConfig,
  ContributionConnectionStatus,
  ContributionContentType,
  ContributionDisplayPreference,
  ContributionPublicationMethod,
  ContributionRelationship,
  ContributionStatus,
  DatePrecision,
  MusicPageKey,
  PageMusicSettings,
  YoutubeMusicTrack,
} from '../types/memorial';

// -----------------------------------------------------------------------------
// Contribution Config (Public Google Form Settings — NO private Drive/Sheet IDs)
// -----------------------------------------------------------------------------
export const DEFAULT_CONTRIBUTION_CONFIG: ContributionConfig = {
  curatorDriveEmail: '',
  googleFormUrl: '',
  googleFormEmbedUrl: '',
  uploadInstructions: DEFAULT_UPLOAD_INSTRUCTIONS,
  acceptedCategories: [
    'photograph',
    'video',
    'audio_recording',
    'voice_message',
    'conversation',
    'document',
    'personal_record',
    'other',
  ],
  maxFiles: 5,
  maxFileSizeMb: 100,
  contactInfo: '',
  isFormEnabled: true,
};

export const DEFAULT_CONTRIBUTION_ADMIN_SETTINGS: ContributionAdminSettings = {
  spreadsheetUrl: '',
  spreadsheetId: '',
  sheetTabName: '',
  driveFolderUrl: '',
  driveFolderId: '',
  connectionStatus: 'not_configured',
  lastSyncSummary: '',
  lastErrorMessage: '',
};

export async function fetchContributionConfig(): Promise<ContributionConfig> {
  try {
    const snap = await getDoc(doc(db, 'contributionConfig', 'main'));
    if (!snap.exists()) return { ...DEFAULT_CONTRIBUTION_CONFIG };
    const d = snap.data() || {};
    return {
      curatorDriveEmail: typeof d.curatorDriveEmail === 'string' ? d.curatorDriveEmail.trim() : '',
      googleFormUrl: typeof d.googleFormUrl === 'string' ? d.googleFormUrl.trim() : '',
      googleFormEmbedUrl: typeof d.googleFormEmbedUrl === 'string' ? d.googleFormEmbedUrl.trim() : '',
      uploadInstructions:
        typeof d.uploadInstructions === 'string' && d.uploadInstructions.trim()
          ? d.uploadInstructions
          : DEFAULT_UPLOAD_INSTRUCTIONS,
      acceptedCategories: Array.isArray(d.acceptedCategories)
        ? (d.acceptedCategories.filter((x) => typeof x === 'string') as ContributionContentType[])
        : DEFAULT_CONTRIBUTION_CONFIG.acceptedCategories,
      maxFiles: typeof d.maxFiles === 'number' ? d.maxFiles : 5,
      maxFileSizeMb: typeof d.maxFileSizeMb === 'number' ? d.maxFileSizeMb : 100,
      contactInfo: typeof d.contactInfo === 'string' ? d.contactInfo.trim() : '',
      isFormEnabled: typeof d.isFormEnabled === 'boolean' ? d.isFormEnabled : true,
      updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
      updatedAt: d.updatedAt,
    };
  } catch {
    return { ...DEFAULT_CONTRIBUTION_CONFIG };
  }
}

export async function fetchCuratorDriveEmail(): Promise<string> {
  const cfg = await fetchContributionConfig();
  return cfg.curatorDriveEmail || '';
}

export async function saveContributionConfig(input: Partial<ContributionConfig>): Promise<void> {
  const uid = auth.currentUser?.uid || '';
  if (!uid) throw new Error('You must be signed in as an administrator.');

  const existing = await fetchContributionConfig();
  const cleanEmail = (input.curatorDriveEmail ?? existing.curatorDriveEmail).trim().slice(0, 160);
  if (!validateEmailOptional(cleanEmail)) {
    throw new Error('Please enter a valid curator email address or leave it empty.');
  }

  const formCheck = validateGoogleFormUrl(input.googleFormUrl ?? existing.googleFormUrl ?? '');
  if (!formCheck.valid) {
    throw new Error(formCheck.error || 'Please enter a valid Google Form URL.');
  }

  const embedRaw = (input.googleFormEmbedUrl ?? existing.googleFormEmbedUrl ?? '').trim();
  const embedCheck = validateGoogleFormUrl(embedRaw);
  if (!embedCheck.valid) {
    throw new Error(embedCheck.error || 'Please enter a valid Embedded Google Form URL.');
  }

  const derivedEmbed = embedCheck.normalizedUrl
    ? deriveGoogleFormEmbedUrl(formCheck.normalizedUrl, embedCheck.normalizedUrl)
    : '';

  const categories = (input.acceptedCategories ?? existing.acceptedCategories ?? []).slice(0, 12);
  const maxFiles = Math.max(0, Math.min(50, Math.round(Number(input.maxFiles ?? existing.maxFiles ?? 5) || 0)));
  const maxFileSizeMb = Math.max(
    0,
    Math.min(10240, Math.round(Number(input.maxFileSizeMb ?? existing.maxFileSizeMb ?? 100) || 0)),
  );

  try {
    await setDoc(doc(db, 'contributionConfig', 'main'), {
      curatorDriveEmail: cleanEmail,
      googleFormUrl: formCheck.normalizedUrl,
      googleFormEmbedUrl: derivedEmbed,
      uploadInstructions: (input.uploadInstructions ?? existing.uploadInstructions ?? DEFAULT_UPLOAD_INSTRUCTIONS).slice(0, 2500),
      acceptedCategories: categories,
      maxFiles,
      maxFileSizeMb,
      contactInfo: (input.contactInfo ?? existing.contactInfo ?? '').trim().slice(0, 400),
      isFormEnabled: input.isFormEnabled ?? existing.isFormEnabled ?? true,
      updatedBy: uid.slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'contributionConfig/main');
  }
}

export async function saveCuratorDriveEmail(email: string): Promise<void> {
  await saveContributionConfig({ curatorDriveEmail: email });
}

// -----------------------------------------------------------------------------
// Private Admin-Only Sync Settings (Spreadsheet & Drive Folder IDs)
// -----------------------------------------------------------------------------
export async function fetchContributionAdminSettings(): Promise<ContributionAdminSettings> {
  try {
    const snap = await getDoc(doc(db, 'contributionAdminSettings', 'main'));
    if (!snap.exists()) return { ...DEFAULT_CONTRIBUTION_ADMIN_SETTINGS };
    const d = snap.data() || {};
    return {
      spreadsheetUrl: typeof d.spreadsheetUrl === 'string' ? d.spreadsheetUrl : '',
      spreadsheetId: typeof d.spreadsheetId === 'string' ? d.spreadsheetId : '',
      sheetTabName: typeof d.sheetTabName === 'string' ? d.sheetTabName : '',
      driveFolderUrl: typeof d.driveFolderUrl === 'string' ? d.driveFolderUrl : '',
      driveFolderId: typeof d.driveFolderId === 'string' ? d.driveFolderId : '',
      connectionStatus: (['not_configured', 'configuration_required', 'connected', 'connection_error'].includes(
        d.connectionStatus,
      )
        ? d.connectionStatus
        : 'not_configured') as ContributionConnectionStatus,
      lastSyncAt: d.lastSyncAt,
      lastSyncSummary: typeof d.lastSyncSummary === 'string' ? d.lastSyncSummary : '',
      lastErrorMessage: typeof d.lastErrorMessage === 'string' ? d.lastErrorMessage : '',
      updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : undefined,
      updatedAt: d.updatedAt,
    };
  } catch {
    return { ...DEFAULT_CONTRIBUTION_ADMIN_SETTINGS };
  }
}

export async function saveContributionAdminSettings(
  input: Partial<ContributionAdminSettings>,
): Promise<ContributionAdminSettings> {
  const uid = auth.currentUser?.uid || '';
  if (!uid) throw new Error('You must be signed in as an administrator.');

  const current = await fetchContributionAdminSettings();
  const sheetParsed = extractGoogleSpreadsheetId(input.spreadsheetUrl ?? current.spreadsheetUrl);
  if (!sheetParsed.valid) throw new Error(sheetParsed.error || 'Invalid Google Sheets URL.');

  const folderParsed = extractGoogleDriveFolderId(input.driveFolderUrl ?? current.driveFolderUrl);
  if (!folderParsed.valid) throw new Error(folderParsed.error || 'Invalid Google Drive folder URL.');

  const nextStatus: ContributionConnectionStatus =
    input.connectionStatus ||
    (!sheetParsed.id && !folderParsed.id
      ? 'not_configured'
      : sheetParsed.id
        ? current.connectionStatus === 'connected'
          ? 'connected'
          : 'configuration_required'
        : 'configuration_required');

  const payload: Record<string, unknown> = {
    spreadsheetUrl: sheetParsed.normalizedUrl,
    spreadsheetId: sheetParsed.id,
    sheetTabName: (input.sheetTabName ?? current.sheetTabName).trim().slice(0, 120),
    driveFolderUrl: folderParsed.normalizedUrl,
    driveFolderId: folderParsed.id,
    connectionStatus: nextStatus,
    lastSyncSummary: (input.lastSyncSummary ?? current.lastSyncSummary).slice(0, 500),
    lastErrorMessage: (input.lastErrorMessage ?? current.lastErrorMessage).slice(0, 1000),
    updatedBy: uid.slice(0, 128),
    updatedAt: serverTimestamp(),
  };
  if (input.lastSyncAt === 'NOW') {
    payload.lastSyncAt = serverTimestamp();
  }

  try {
    await setDoc(doc(db, 'contributionAdminSettings', 'main'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'contributionAdminSettings/main');
  }

  return {
    spreadsheetUrl: sheetParsed.normalizedUrl,
    spreadsheetId: sheetParsed.id,
    sheetTabName: (input.sheetTabName ?? current.sheetTabName).trim().slice(0, 120),
    driveFolderUrl: folderParsed.normalizedUrl,
    driveFolderId: folderParsed.id,
    connectionStatus: nextStatus,
    lastSyncSummary: (input.lastSyncSummary ?? current.lastSyncSummary).slice(0, 500),
    lastErrorMessage: (input.lastErrorMessage ?? current.lastErrorMessage).slice(0, 1000),
  };
}

// -----------------------------------------------------------------------------
// Synchronize Google Form Responses Spreadsheet → Private contentSubmissions
// -----------------------------------------------------------------------------
export async function syncGoogleFormResponses(
  settings: ContributionAdminSettings,
): Promise<{ imported: number; skippedExisting: number; skippedNoFiles: number; tabName: string }> {
  const uid = auth.currentUser?.uid || '';
  if (!uid) throw new Error('You must be signed in as an administrator.');
  if (!settings.spreadsheetId) {
    throw new Error('Configure a Google Form response spreadsheet URL first.');
  }

  const { tabName, rows } = await fetchSpreadsheetValues(settings.spreadsheetId, settings.sheetTabName);
  const existing = await fetchAdminContentSubmissions(500);
  const parsed = parseSheetRowsToSubmissions(rows, existing);

  let imported = 0;
  for (const item of parsed.newRows) {
    // Best-effort metadata enrichment from private Drive so admins see real filenames
    const names = [...item.driveFileNames];
    const urls = [...item.driveFileUrls];
    for (let i = 0; i < item.driveFileIds.length; i += 1) {
      try {
        const meta = await fetchDriveFileMeta(item.driveFileIds[i]);
        names[i] = meta.name.slice(0, 180);
        if (meta.webViewLink) urls[i] = meta.webViewLink.slice(0, 1200);
      } catch {
        // Keep fallback name/url if individual file metadata is unavailable
      }
    }

    const docId = createDocumentId('gfsub');
    const primaryUrl = urls[0] || item.driveFileUrls[0] || '';
    const primaryId = item.driveFileIds[0] || '';
    if (!primaryUrl) continue;

    await setDoc(doc(db, 'contentSubmissions', docId), {
      submissionId: generateSubmissionReferenceId(),
      sourceType: 'google_form',
      googleFormResponseId: item.googleFormResponseId,
      title: item.title,
      driveUrl: primaryUrl.slice(0, 1200),
      driveFileId: primaryId.slice(0, 160),
      driveFileIds: item.driveFileIds.slice(0, 30),
      driveFileNames: names.slice(0, 30),
      driveFileUrls: urls.slice(0, 30),
      contentType: item.contentType,
      description: item.description,
      approximateDate: item.approximateDate,
      contributorName: item.contributorName,
      relationship: item.relationship,
      contactEmail: item.contactEmail,
      displayPreference: item.displayPreference,
      consent: item.consent,
      status: 'pending_review' as ContributionStatus,
      publicationMethod: '' as ContributionPublicationMethod,
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    imported += 1;
  }

  const summary = `Synced ${imported} new submission${imported === 1 ? '' : 's'} from "${tabName}" (${parsed.skippedExisting} already synced).`;
  await saveContributionAdminSettings({
    spreadsheetUrl: settings.spreadsheetUrl,
    driveFolderUrl: settings.driveFolderUrl,
    sheetTabName: tabName,
    connectionStatus: 'connected',
    lastSyncSummary: summary,
    lastErrorMessage: '',
    lastSyncAt: 'NOW' as unknown,
  });

  return {
    imported,
    skippedExisting: parsed.skippedExisting,
    skippedNoFiles: parsed.skippedNoFiles,
    tabName,
  };
}

// -----------------------------------------------------------------------------
// Visitor Contributions (Google Drive Link Fallback — Private Review Queue)
// -----------------------------------------------------------------------------
export interface SubmitContributionInput {
  title: string;
  driveUrl: string;
  contentType: ContributionContentType;
  description: string;
  approximateDate: string;
  contributorName: string;
  relationship: ContributionRelationship;
  contactEmail: string;
  displayPreference: ContributionDisplayPreference;
  consent: {
    permission: boolean;
    review: boolean;
    publicDisplay: boolean;
    driveOnly: boolean;
    privacyPolicy: boolean;
  };
}

export async function submitDriveContribution(
  input: SubmitContributionInput,
): Promise<{ id: string; submissionId: string; submittedAtIso: string }> {
  const title = input.title.trim().slice(0, 180);
  if (!title) throw new Error('Please enter a title for this item.');

  const driveCheck = validateGoogleDriveUrl(input.driveUrl);
  if (!driveCheck.valid) {
    throw new Error(driveCheck.error || 'Please paste a valid Google Drive sharing link.');
  }

  const description = input.description.trim().slice(0, 2500);
  if (!description) {
    throw new Error('Please include a brief description of what this item contains.');
  }

  const contactEmail = input.contactEmail.trim().slice(0, 160);
  if (!validateEmailOptional(contactEmail)) {
    throw new Error('Please provide a valid contact email or leave it blank.');
  }

  const c = input.consent;
  if (!c.permission || !c.review || !c.publicDisplay || !c.driveOnly || !c.privacyPolicy) {
    throw new Error('Please confirm all five consent statements before submitting.');
  }

  const id = createDocumentId('sub');
  const submissionId = generateSubmissionReferenceId();
  const payload = {
    submissionId,
    sourceType: 'drive_link',
    title,
    driveUrl: driveCheck.normalizedUrl,
    driveFileId: driveCheck.fileId,
    driveFileIds: driveCheck.fileId ? [driveCheck.fileId] : [],
    driveFileNames: [],
    driveFileUrls: [driveCheck.normalizedUrl],
    contentType: input.contentType,
    description,
    approximateDate: input.approximateDate.trim().slice(0, 80),
    contributorName: input.contributorName.trim().slice(0, 120),
    relationship: input.relationship,
    contactEmail,
    displayPreference: input.displayPreference,
    consent: {
      permission: true,
      review: true,
      publicDisplay: true,
      driveOnly: true,
      privacyPolicy: true,
    },
    status: 'pending_review' as ContributionStatus,
    submittedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'contentSubmissions', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `contentSubmissions/${id}`);
  }

  return { id, submissionId, submittedAtIso: new Date().toISOString() };
}

export async function fetchAdminContentSubmissions(maxDocs = 250): Promise<ContentSubmission[]> {
  try {
    const snap = await getDocs(query(collection(db, 'contentSubmissions'), limit(maxDocs)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ContentSubmission, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'contentSubmissions');
  }
}

function inferDatePrecision(approxDate: string): DatePrecision {
  const clean = (approxDate || '').trim();
  if (!clean) return 'unknown';
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return 'exact';
  return 'approximate';
}

/**
 * Update a submission's metadata, status, or private notes.
 * Does NOT automatically publish — use publishSubmissionWithMethod for explicit publication.
 */
export async function updateContentSubmissionReview(
  submission: ContentSubmission,
  updates: {
    title?: string;
    description?: string;
    contentType?: ContributionContentType;
    approximateDate?: string;
    displayPreference?: ContributionDisplayPreference;
    status?: ContributionStatus;
    publicationMethod?: ContributionPublicationMethod;
    adminNotes?: string;
  },
): Promise<void> {
  const uid = auth.currentUser?.uid || '';
  if (!uid) throw new Error('You must be signed in as an administrator.');
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
    reviewedAt: serverTimestamp(),
    reviewedBy: uid.slice(0, 128),
  };
  if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 180) || submission.title;
  if (updates.description !== undefined) payload.description = updates.description.trim().slice(0, 2500) || submission.description;
  if (updates.contentType !== undefined) payload.contentType = updates.contentType;
  if (updates.approximateDate !== undefined) payload.approximateDate = updates.approximateDate.trim().slice(0, 80);
  if (updates.displayPreference !== undefined) payload.displayPreference = updates.displayPreference;
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.publicationMethod !== undefined) payload.publicationMethod = updates.publicationMethod;
  if (updates.adminNotes !== undefined) payload.adminNotes = updates.adminNotes.trim().slice(0, 2000);

  try {
    await updateDoc(doc(db, 'contentSubmissions', submission.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `contentSubmissions/${submission.id}`);
  }
}

/**
 * Explicitly publish a vetted submission using one of three controlled methods:
 * - 'website_storage' (Option A): copy approved file from private Drive into public Firebase Storage.
 * - 'google_drive'    (Option B): grant "Anyone with the link → Viewer" on the single approved file ONLY.
 * - 'link_only'       (Legacy):   publish an already-verified public sharing URL without touching permissions.
 */
export async function approveAndPublishSubmission(
  submission: ContentSubmission,
  overrides: {
    title: string;
    description: string;
    contentType: ContributionContentType;
    approximateDate: string;
    displayPreference: ContributionDisplayPreference;
    adminNotes: string;
    accessVerified: boolean;
    publicationMethod?: ContributionPublicationMethod;
  },
): Promise<{ collectionName: string; archiveId: string; publicMediaUrl: string; method: ContributionPublicationMethod }> {
  if (!overrides.accessVerified) {
    throw new Error('Please confirm public access compatibility before publishing this item.');
  }
  const uid = auth.currentUser?.uid || '';
  if (!uid) throw new Error('You must be signed in as an administrator.');

  const safeTitle = overrides.title.trim().slice(0, 160);
  if (!safeTitle) throw new Error('Title is required before publishing.');
  const safeDesc = overrides.description.trim().slice(0, 1900);
  const safeDate = overrides.approximateDate.trim().slice(0, 60);
  const datePrecision = inferDatePrecision(safeDate);
  const method: ContributionPublicationMethod = overrides.publicationMethod || 'link_only';
  const files = getSubmissionFiles(submission);
  const primaryFile = files[0];
  let publicMediaUrl = (primaryFile?.url || submission.driveUrl || '').slice(0, 1500);

  if (method === 'website_storage') {
    if (!primaryFile?.id) {
      throw new Error('This submission has no Google Drive file ID to copy into website storage.');
    }
    try {
      const copied = await copyDriveFileToWebsiteStorage(primaryFile.id, primaryFile.name || safeTitle);
      publicMediaUrl = copied.publicUrl.slice(0, 1500);
    } catch (err) {
      // Keep submission as 'approved' (still private) and explain honestly why publication stopped.
      await updateContentSubmissionReview(submission, {
        title: overrides.title,
        description: overrides.description,
        contentType: overrides.contentType,
        approximateDate: overrides.approximateDate,
        displayPreference: overrides.displayPreference,
        adminNotes: overrides.adminNotes,
        status: 'approved',
      }).catch(() => {});
      throw err;
    }
  } else if (method === 'google_drive') {
    if (!primaryFile?.id) {
      throw new Error('This submission has no Google Drive file ID to publish.');
    }
    try {
      for (const f of files) {
        if (f.id) {
          const url = await setDriveFilePublicViewer(f.id);
          if (f.id === primaryFile.id) publicMediaUrl = url.slice(0, 1500);
        }
      }
    } catch (err) {
      await updateContentSubmissionReview(submission, {
        title: overrides.title,
        description: overrides.description,
        contentType: overrides.contentType,
        approximateDate: overrides.approximateDate,
        displayPreference: overrides.displayPreference,
        adminNotes: overrides.adminNotes,
        status: 'approved',
      }).catch(() => {});
      throw err;
    }
  }

  const contributorLabel =
    overrides.displayPreference === 'anonymous'
      ? 'Anonymous contributor'
      : submission.contributorName.trim().slice(0, 100) || getRelationshipLabel(submission.relationship);

  const sourceLabel =
    method === 'website_storage'
      ? `Archive Upload (${contributorLabel})`
      : `Google Drive (${contributorLabel})`;

  const targetCol = resolveTargetArchiveCollection(overrides.contentType);
  const archiveId =
    submission.publishedArchiveCollection === targetCol && submission.publishedArchiveId
      ? submission.publishedArchiveId
      : createDocumentId('pub');

  try {
    if (targetCol === 'mediaItems') {
      await setDoc(doc(db, 'mediaItems', archiveId), {
        mediaType: overrides.contentType === 'video' ? 'video' : 'photo',
        album: 'Visitor Contributions',
        source: sourceLabel.slice(0, 120),
        title: safeTitle,
        caption: safeDesc,
        originalDate: safeDate,
        datePrecision,
        locationName: '',
        peopleTags: [],
        mediaUrl: publicMediaUrl,
        isFeatured: false,
        isSharedFromChat: false,
        status: 'approved',
        isPrivate: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (targetCol === 'audioRecordings') {
      await setDoc(doc(db, 'audioRecordings', archiveId), {
        title: safeTitle,
        contributorName: overrides.displayPreference === 'anonymous' ? '' : submission.contributorName.trim().slice(0, 100),
        isAnonymous: overrides.displayPreference === 'anonymous',
        category: 'remembered',
        description: safeDesc.slice(0, 1200),
        durationSeconds: 0,
        audioUrl: publicMediaUrl,
        relatedPhotoUrl: '',
        transcript: '',
        status: 'approved',
        isPrivate: false,
        consentGiven: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (targetCol === 'documents') {
      await setDoc(doc(db, 'documents', archiveId), {
        collectionType: overrides.contentType === 'personal_record' ? 'object' : 'writing',
        title: safeTitle,
        description: safeDesc,
        originalDate: safeDate,
        datePrecision,
        mediaUrl: publicMediaUrl,
        relatedNote: `Contributed by ${contributorLabel}.`.slice(0, 1200),
        status: 'approved',
        isPrivate: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'sharedLinks', archiveId), {
        url: publicMediaUrl,
        platform: `${method === 'website_storage' ? 'Archive Upload' : 'Google Drive'} · ${getContentTypeLabel(overrides.contentType)}`.slice(0, 80),
        title: safeTitle,
        previewUrl: '',
        sharedDate: safeDate,
        datePrecision,
        sharedBy: contributorLabel.slice(0, 100),
        conversationRef: submission.submissionId,
        description: safeDesc.slice(0, 1600),
        availability: 'live',
        status: 'approved',
        isPrivate: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await updateDoc(doc(db, 'contentSubmissions', submission.id), {
      title: overrides.title.trim().slice(0, 180),
      description: overrides.description.trim().slice(0, 2500),
      contentType: overrides.contentType,
      approximateDate: overrides.approximateDate.trim().slice(0, 80),
      displayPreference: overrides.displayPreference,
      adminNotes: overrides.adminNotes.trim().slice(0, 2000),
      status: 'published',
      publicationMethod: method,
      reviewedAt: serverTimestamp(),
      reviewedBy: uid.slice(0, 128),
      publishedArchiveCollection: targetCol,
      publishedArchiveId: archiveId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `contentSubmissions/${submission.id}`);
  }

  return { collectionName: targetCol, archiveId, publicMediaUrl, method };
}

/**
 * Unpublish a previously published submission: removes its public archive record,
 * optionally revokes public Drive viewer permission if published via Option B,
 * and retains the original submission privately as 'unpublished'.
 */
export async function unpublishSubmission(
  submission: ContentSubmission,
  nextStatus: 'unpublished' | 'pending_review' | 'rejected' = 'unpublished',
  revokeDriveAccess = false,
): Promise<void> {
  const uid = auth.currentUser?.uid || '';
  if (!uid) throw new Error('You must be signed in as an administrator.');
  try {
    if (submission.publishedArchiveCollection && submission.publishedArchiveId) {
      await deleteDoc(
        doc(db, submission.publishedArchiveCollection, submission.publishedArchiveId),
      ).catch(() => {});
    }
    if (revokeDriveAccess && submission.publicationMethod === 'google_drive') {
      const files = getSubmissionFiles(submission);
      for (const f of files) {
        if (f.id) {
          await revokeDriveFilePublicViewer(f.id).catch(() => {});
        }
      }
    }
    await updateDoc(doc(db, 'contentSubmissions', submission.id), {
      status: nextStatus,
      reviewedAt: serverTimestamp(),
      reviewedBy: uid.slice(0, 128),
      publishedArchiveCollection: '',
      publishedArchiveId: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `contentSubmissions/${submission.id}`);
  }
}

export async function deleteContentSubmission(submission: ContentSubmission): Promise<void> {
  try {
    if (submission.publishedArchiveCollection && submission.publishedArchiveId) {
      await deleteDoc(
        doc(db, submission.publishedArchiveCollection, submission.publishedArchiveId),
      ).catch(() => {});
    }
    await deleteDoc(doc(db, 'contentSubmissions', submission.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `contentSubmissions/${submission.id}`);
  }
}

// -----------------------------------------------------------------------------
// Music & Sound Management — Admin Audio Uploads & Library
// -----------------------------------------------------------------------------
async function measureAudioDuration(file: File): Promise<number> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return 0;
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const el = new Audio();
    el.preload = 'metadata';
    const done = (dur: number) => {
      URL.revokeObjectURL(objectUrl);
      resolve(Number.isFinite(dur) && dur > 0 ? Math.round(dur * 10) / 10 : 0);
    };
    const timer = window.setTimeout(() => done(0), 6000);
    el.onloadedmetadata = () => {
      window.clearTimeout(timer);
      done(el.duration);
    };
    el.onerror = () => {
      window.clearTimeout(timer);
      done(0);
    };
    el.src = objectUrl;
  });
}

function uploadAudioToStorage(
  file: File,
  mimeType: string,
  onProgress?: (pct: number) => void,
): Promise<{ storageUrl: string; storagePath: string }> {
  const safeBase = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'track.mp3';
  const storagePath = `memorial/music/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeBase}`;
  const storageRef = ref(storage, storagePath);

  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: mimeType,
      cacheControl: 'public, max-age=31536000',
    });
    task.on(
      'state_changed',
      (snap: UploadTaskSnapshot) => {
        if (onProgress && snap.totalBytes > 0) {
          onProgress(Math.min(100, Math.round((snap.bytesTransferred / snap.totalBytes) * 100)));
        }
      },
      (err) => {
        const errObj = err as {
          code?: string;
          message?: string;
          customData?: { serverResponse?: string };
        };
        const code = errObj?.code || '';
        const serverResp = errObj?.customData?.serverResponse || '';
        const rawMsg = err instanceof Error ? err.message : String(err);
        const detail = [code, serverResp ? serverResp.slice(0, 180) : ''].filter(Boolean).join(' · ');

        const isUnavailable =
          code === 'storage/unknown' ||
          code === 'storage/bucket-not-found' ||
          serverResp.includes('404') ||
          serverResp.toLowerCase().includes('not found');

        if (isUnavailable) {
          reject(
            new Error(
              `STORAGE_NOT_ENABLED: Direct audio file uploads require Firebase Storage (Blaze plan) to be activated for this project (${detail || rawMsg}). You can still add background music right now by pasting a direct https:// audio link below or using the YouTube Music tab.`,
            ),
          );
        } else if (code === 'storage/unauthorized' || code === 'storage/unauthenticated') {
          reject(
            new Error(
              `STORAGE_UNAUTHORIZED: Firebase Storage blocked this upload (${detail || rawMsg}). Ensure you are signed in as a verified administrator and that Storage rules permit audio uploads under /memorial/music/.`,
            ),
          );
        } else if (code === 'storage/canceled') {
          reject(new Error('Upload was canceled.'));
        } else if (code === 'storage/retry-limit-exceeded') {
          reject(
            new Error(
              `Upload timed out (${detail || rawMsg}). Check your connection or Storage CORS settings, or paste a direct https:// audio link instead.`,
            ),
          );
        } else {
          reject(
            new Error(
              `Audio upload failed (${detail || rawMsg}). Check your Firebase Storage setup and connection, or add a direct https:// audio link below.`,
            ),
          );
        }
      },
      async () => {
        try {
          const storageUrl = await getDownloadURL(task.snapshot.ref);
          resolve({ storageUrl, storagePath });
        } catch (err) {
          reject(
            new Error(
              `Could not retrieve uploaded audio URL (${err instanceof Error ? err.message : String(err)}).`,
            ),
          );
        }
      },
    );
  });
}

async function measureAudioUrlDuration(url: string): Promise<number> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return 0;
  return new Promise((resolve) => {
    const el = new Audio();
    el.preload = 'metadata';
    const done = (dur: number) => {
      el.onloadedmetadata = null;
      el.onerror = null;
      el.removeAttribute('src');
      resolve(Number.isFinite(dur) && dur > 0 ? Math.min(7200, Math.round(dur * 10) / 10) : 0);
    };
    const timer = window.setTimeout(() => done(0), 5000);
    el.onloadedmetadata = () => {
      window.clearTimeout(timer);
      done(el.duration);
    };
    el.onerror = () => {
      window.clearTimeout(timer);
      done(0);
    };
    el.src = url;
  });
}

function guessAudioMimeFromUrl(url: string): string {
  const lower = url.split('?')[0].toLowerCase();
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg') || lower.endsWith('.oga')) return 'audio/ogg';
  if (lower.endsWith('.m4a') || lower.endsWith('.mp4')) return 'audio/mp4';
  if (lower.endsWith('.aac')) return 'audio/aac';
  if (lower.endsWith('.webm')) return 'audio/webm';
  return 'audio/mpeg';
}

async function resolveArchiveOrgAudioUrl(
  rawUrl: string,
): Promise<{ url: string; fileName: string; durationHint: number; fileSize: number } | null> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (!/(^|\.)archive\.org$/i.test(parsed.hostname)) return null;
  const match = parsed.pathname.match(/^\/details\/([^/?#]+)/i);
  if (!match) return null;
  const identifier = decodeURIComponent(match[1]);
  const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}/files`);
  if (!res.ok) {
    throw new Error('Could not read files from that Archive.org page. Try pasting the direct .mp3 download link instead.');
  }
  const data = (await res.json()) as {
    result?: Array<{
      name?: string;
      source?: string;
      format?: string;
      length?: string | number;
      size?: string | number;
    }>;
  };
  const files = Array.isArray(data.result) ? data.result : [];
  const audioExtRe = /\.(mp3|m4a|ogg|oga|wav|aac|flac|webm)$/i;
  const candidates = files.filter((f) => typeof f.name === 'string' && audioExtRe.test(f.name));
  if (candidates.length === 0) {
    throw new Error('No playable audio file (.mp3, .m4a, .ogg, .wav) was found on that Archive.org page.');
  }
  const score = (f: (typeof candidates)[number]) => {
    const name = (f.name || '').toLowerCase();
    let s = 0;
    if (f.source === 'original') s += 4;
    if (name.endsWith('.mp3')) s += 3;
    else if (name.endsWith('.m4a') || name.endsWith('.ogg')) s += 2;
    else if (name.endsWith('.wav')) s += 1;
    return s;
  };
  candidates.sort((a, b) => score(b) - score(a));
  const best = candidates[0];
  const fileName = best.name!;
  const encodedPath = fileName
    .split('/')
    .map((part) => encodeURIComponent(part).replace(/'/g, '%27'))
    .join('/');
  const durationHint = Math.max(0, Number(best.length) || 0);
  const fileSize = Math.max(0, Number(best.size) || 0);
  return {
    url: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodedPath}`,
    fileName: fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180) || 'archive-audio.mp3',
    durationHint,
    fileSize,
  };
}

export async function addExternalAudioAsset(input: {
  title: string;
  audioUrl: string;
  rightsInformation?: string;
}): Promise<AudioAsset> {
  const uid = auth.currentUser?.uid || '';
  if (!uid) throw new Error('You must be signed in as an administrator to add audio.');

  let cleanUrl = (input.audioUrl || '').trim().replace(/[\r\n]/g, '');
  if (!cleanUrl || cleanUrl.length > 1500) {
    throw new Error('Please enter a valid direct https:// audio URL (up to 1500 characters).');
  }
  let parsed: URL;
  try {
    parsed = new URL(cleanUrl);
  } catch {
    throw new Error('Invalid URL. Paste a full https:// link to an MP3, WAV, OGG, M4A, or Archive.org page.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('Only secure https:// audio links are accepted.');
  }

  const cleanTitle = (input.title || '').trim().slice(0, 160);
  if (!cleanTitle) {
    throw new Error('Please enter a title for this audio track.');
  }

  let resolvedFileName =
    parsed.pathname.split('/').filter(Boolean).pop()?.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180) ||
    'external-audio.mp3';
  let resolvedDurationHint = 0;
  let resolvedSize = 0;

  const archiveResolved = await resolveArchiveOrgAudioUrl(cleanUrl);
  if (archiveResolved) {
    cleanUrl = archiveResolved.url;
    resolvedFileName = archiveResolved.fileName;
    resolvedDurationHint = archiveResolved.durationHint;
    resolvedSize = archiveResolved.fileSize;
  }

  const duration = resolvedDurationHint > 0
    ? Math.round(resolvedDurationHint * 100) / 100
    : await measureAudioUrlDuration(cleanUrl);
  const id = createDocumentId('aud');
  const mimeType = guessAudioMimeFromUrl(cleanUrl);

  const docData = {
    audioAssetId: id,
    title: cleanTitle,
    storageUrl: cleanUrl,
    storagePath: '',
    fileName: resolvedFileName,
    fileSize: resolvedSize,
    duration,
    mimeType,
    uploadedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    uploadedBy: uid.slice(0, 128),
    status: 'enabled' as const,
    rightsInformation: (input.rightsInformation || 'Hosted external audio / rights-cleared')
      .trim()
      .slice(0, 400),
    defaultStartTime: 0,
    defaultEndTime: duration,
  };

  try {
    await setDoc(doc(db, 'audioAssets', id), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `audioAssets/${id}`);
  }

  return {
    id,
    ...docData,
    uploadedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function uploadAudioAsset(input: {
  file: File;
  title?: string;
  rightsInformation?: string;
  onProgress?: (pct: number) => void;
}): Promise<AudioAsset> {
  const uid = auth.currentUser?.uid || '';
  if (!uid) throw new Error('You must be signed in as an administrator to upload audio.');

  const check = validateAudioFile(input.file);
  if (!check.valid) {
    throw new Error(check.error || 'Unsupported audio file.');
  }
  if (input.file.size > AUDIO_MAX_UPLOAD_BYTES) {
    throw new Error('File exceeds the 25 MB upload limit.');
  }

  const [duration, uploaded] = await Promise.all([
    measureAudioDuration(input.file),
    uploadAudioToStorage(input.file, check.normalizedMime, input.onProgress),
  ]);

  const id = createDocumentId('aud');
  const titleBase = (input.title || input.file.name.replace(/\.[^.]+$/, '') || 'Untitled Track')
    .trim()
    .slice(0, 160);

  const docData = {
    audioAssetId: id,
    title: titleBase,
    storageUrl: uploaded.storageUrl,
    storagePath: uploaded.storagePath,
    fileName: input.file.name.slice(0, 220),
    fileSize: input.file.size,
    duration,
    mimeType: check.normalizedMime,
    uploadedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    uploadedBy: uid.slice(0, 128),
    status: 'enabled' as const,
    rightsInformation: (input.rightsInformation || 'Rights-cleared / authorized memorial audio')
      .trim()
      .slice(0, 400),
    defaultStartTime: 0,
    defaultEndTime: duration,
  };

  try {
    await setDoc(doc(db, 'audioAssets', id), docData);
  } catch (error) {
    await deleteObject(ref(storage, uploaded.storagePath)).catch(() => {});
    handleFirestoreError(error, OperationType.CREATE, `audioAssets/${id}`);
  }

  return {
    id,
    ...docData,
    uploadedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function replaceAudioAssetFile(
  asset: AudioAsset,
  file: File,
  onProgress?: (pct: number) => void,
): Promise<AudioAsset> {
  const check = validateAudioFile(file);
  if (!check.valid) throw new Error(check.error || 'Unsupported audio file.');

  const [duration, uploaded] = await Promise.all([
    measureAudioDuration(file),
    uploadAudioToStorage(file, check.normalizedMime, onProgress),
  ]);

  const oldPath = asset.storagePath;
  const endTime = duration > 0 && asset.defaultEndTime > duration ? duration : asset.defaultEndTime || duration;
  const startTime = Math.min(asset.defaultStartTime || 0, Math.max(0, endTime - 1));

  try {
    await updateDoc(doc(db, 'audioAssets', asset.id), {
      storageUrl: uploaded.storageUrl,
      storagePath: uploaded.storagePath,
      fileName: file.name.slice(0, 220),
      fileSize: file.size,
      duration,
      mimeType: check.normalizedMime,
      defaultStartTime: startTime,
      defaultEndTime: endTime,
      updatedAt: serverTimestamp(),
    });
    if (oldPath && oldPath !== uploaded.storagePath) {
      await deleteObject(ref(storage, oldPath)).catch(() => {});
    }
  } catch (error) {
    await deleteObject(ref(storage, uploaded.storagePath)).catch(() => {});
    handleFirestoreError(error, OperationType.UPDATE, `audioAssets/${asset.id}`);
  }

  return {
    ...asset,
    storageUrl: uploaded.storageUrl,
    storagePath: uploaded.storagePath,
    fileName: file.name.slice(0, 220),
    fileSize: file.size,
    duration,
    mimeType: check.normalizedMime,
    defaultStartTime: startTime,
    defaultEndTime: endTime,
  };
}

export async function updateAudioAssetMeta(
  asset: AudioAsset,
  updates: Partial<
    Pick<
      AudioAsset,
      'title' | 'status' | 'rightsInformation' | 'defaultStartTime' | 'defaultEndTime' | 'duration'
    >
  >,
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 160) || asset.title;
  if (updates.status !== undefined) payload.status = updates.status;
  if (updates.rightsInformation !== undefined) payload.rightsInformation = updates.rightsInformation.trim().slice(0, 400);
  if (updates.defaultStartTime !== undefined) payload.defaultStartTime = Math.max(0, updates.defaultStartTime);
  if (updates.defaultEndTime !== undefined) payload.defaultEndTime = Math.max(0, updates.defaultEndTime);
  if (updates.duration !== undefined && Number.isFinite(updates.duration) && updates.duration >= 0) {
    payload.duration = Math.min(7200, Math.round(updates.duration * 10) / 10);
  }
  try {
    await updateDoc(doc(db, 'audioAssets', asset.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `audioAssets/${asset.id}`);
  }
}

export async function deleteAudioAsset(asset: AudioAsset): Promise<void> {
  try {
    await deleteDoc(doc(db, 'audioAssets', asset.id));
    if (asset.storagePath) {
      await deleteObject(ref(storage, asset.storagePath)).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `audioAssets/${asset.id}`);
  }
}

export async function fetchPublicAudioAssets(): Promise<AudioAsset[]> {
  try {
    const q = query(collection(db, 'audioAssets'), where('status', '==', 'enabled'), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AudioAsset, 'id'>) }));
  } catch {
    return [];
  }
}

export async function fetchAdminAudioAssets(): Promise<AudioAsset[]> {
  try {
    const snap = await getDocs(query(collection(db, 'audioAssets'), limit(120)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AudioAsset, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'audioAssets');
  }
}

// -----------------------------------------------------------------------------
// Page-Specific Music Settings
// -----------------------------------------------------------------------------
export async function fetchPublicPageMusicSettings(): Promise<PageMusicSettings[]> {
  try {
    const q = query(collection(db, 'pageMusicSettings'), where('isPublic', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...(d.data() as PageMusicSettings),
      pageKey: d.id as MusicPageKey,
    }));
  } catch {
    return [];
  }
}

export async function savePageMusicSettings(settings: PageMusicSettings): Promise<void> {
  const uid = auth.currentUser?.uid || '';
  if (!uid) throw new Error('You must be signed in as an administrator.');
  const safeTracks = parseAvailableTracksJson(settings.availableTracksJson);
  const payload = {
    pageKey: settings.pageKey,
    enabled: Boolean(settings.enabled),
    isPublic: true,
    playbackMode: settings.playbackMode,
    defaultTrackId: settings.defaultTrackId.trim().slice(0, 128),
    availableTracksJson: JSON.stringify(safeTracks).slice(0, 12000),
    visitorSelectionEnabled: Boolean(settings.visitorSelectionEnabled),
    volume: Math.max(0, Math.min(1, Number(settings.volume) || 0)),
    loopEnabled: Boolean(settings.loopEnabled),
    startTime: Math.max(0, Math.min(7200, Number(settings.startTime) || 0)),
    endTime: Math.max(0, Math.min(7200, Number(settings.endTime) || 0)),
    fadeInDuration: Math.max(0, Math.min(15, Number(settings.fadeInDuration) || 0)),
    fadeOutDuration: Math.max(0, Math.min(15, Number(settings.fadeOutDuration) || 0)),
    youtubeTrackId: settings.youtubeTrackId.trim().slice(0, 128),
    updatedAt: serverTimestamp(),
    updatedBy: uid.slice(0, 128),
  };
  try {
    await setDoc(doc(db, 'pageMusicSettings', settings.pageKey), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pageMusicSettings/${settings.pageKey}`);
  }
}

// -----------------------------------------------------------------------------
// Separate YouTube Music Tracks (Official Visible Player Only)
// -----------------------------------------------------------------------------
export async function fetchPublicYoutubeTracks(): Promise<YoutubeMusicTrack[]> {
  try {
    const q = query(collection(db, 'youtubeMusicTracks'), where('enabled', '==', true), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<YoutubeMusicTrack, 'id'>),
    }));
  } catch {
    return [];
  }
}

export async function fetchAdminYoutubeTracks(): Promise<YoutubeMusicTrack[]> {
  try {
    const snap = await getDocs(query(collection(db, 'youtubeMusicTracks'), limit(100)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<YoutubeMusicTrack, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'youtubeMusicTracks');
  }
}

export async function saveYoutubeMusicTrack(input: {
  id?: string;
  title: string;
  youtubeUrl: string;
  channelName?: string;
  startTime: number;
  endTime: number;
  pageAssignments: MusicPageKey[];
  enabled: boolean;
}): Promise<string> {
  const parsed = validateYoutubeUrl(input.youtubeUrl);
  if (!parsed.valid) {
    throw new Error(parsed.error || 'Please provide a valid YouTube URL.');
  }
  const safeTitle = input.title.trim().slice(0, 180);
  if (!safeTitle) throw new Error('Please enter a title for this YouTube track.');

  const start = Math.max(0, Math.min(36000, Math.round(Number(input.startTime) || 0)));
  const end = Math.max(0, Math.min(36000, Math.round(Number(input.endTime) || 0)));
  if (end > 0 && end <= start) {
    throw new Error('End time must be greater than start time (or 0 to play to end).');
  }

  const id = input.id || createDocumentId('ytt');
  const safePages = parsePageAssignmentsJson(JSON.stringify(input.pageAssignments));

  try {
    if (input.id) {
      await updateDoc(doc(db, 'youtubeMusicTracks', id), {
        title: safeTitle,
        youtubeVideoId: parsed.videoId,
        youtubeUrl: parsed.normalizedUrl,
        thumbnailUrl: parsed.thumbnailUrl,
        channelName: (input.channelName || '').trim().slice(0, 160),
        startTime: start,
        endTime: end,
        pageAssignmentsJson: JSON.stringify(safePages).slice(0, 4000),
        enabled: Boolean(input.enabled),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'youtubeMusicTracks', id), {
        trackId: id,
        title: safeTitle,
        youtubeVideoId: parsed.videoId,
        youtubeUrl: parsed.normalizedUrl,
        thumbnailUrl: parsed.thumbnailUrl,
        channelName: (input.channelName || '').trim().slice(0, 160),
        startTime: start,
        endTime: end,
        pageAssignmentsJson: JSON.stringify(safePages).slice(0, 4000),
        enabled: Boolean(input.enabled),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `youtubeMusicTracks/${id}`);
  }
}

export async function deleteYoutubeMusicTrack(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'youtubeMusicTracks', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `youtubeMusicTracks/${id}`);
  }
}
