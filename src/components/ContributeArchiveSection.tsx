import { useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Link2,
  Settings,
  Shield,
  Upload,
} from 'lucide-react';
import {
  CONTRIBUTION_CONTENT_TYPES,
  CONTRIBUTION_RELATIONSHIPS,
  DEFAULT_UPLOAD_INSTRUCTIONS,
  deriveGoogleFormEmbedUrl,
  getContentTypeLabel,
  validateEmailOptional,
  validateGoogleDriveUrl,
  validateGoogleFormUrl,
} from '../lib/driveContributions';
import { submitDriveContribution } from '../lib/musicService';
import { launchBoat } from './nav/MemoryBoatsLayer';
import type {
  ContributionConfig,
  ContributionContentType,
  ContributionDisplayPreference,
  ContributionRelationship,
  SectionId,
} from '../types/memorial';

interface ContributeArchiveSectionProps {
  curatorDriveEmail?: string;
  contributionConfig?: ContributionConfig;
  isAdmin?: boolean;
  onNavigate: (section: SectionId) => void;
}

export function ContributeArchiveSection({
  curatorDriveEmail = '',
  contributionConfig,
  isAdmin = false,
  onNavigate,
}: ContributeArchiveSectionProps) {
  const [embedOpen, setEmbedOpen] = useState(false);
  const [formConfirmed, setFormConfirmed] = useState(false);
  const [linkFallbackOpen, setLinkFallbackOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  // Optional legacy Drive link form state
  const [title, setTitle] = useState('');
  const [driveUrl, setDriveUrl] = useState('');
  const [contentType, setContentType] = useState<ContributionContentType>('photograph');
  const [description, setDescription] = useState('');
  const [approximateDate, setApproximateDate] = useState('');
  const [dateUnknown, setDateUnknown] = useState(false);
  const [contributorName, setContributorName] = useState('');
  const [relationship, setRelationship] = useState<ContributionRelationship>('friend');
  const [displayPreference, setDisplayPreference] = useState<ContributionDisplayPreference>('show_name');
  const [contactEmail, setContactEmail] = useState('');
  const [consentPermission, setConsentPermission] = useState(false);
  const [consentReview, setConsentReview] = useState(false);
  const [consentPublic, setConsentPublic] = useState(false);
  const [consentDriveOnly, setConsentDriveOnly] = useState(false);
  const [consentPrivacy, setConsentPrivacy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [linkConfirmation, setLinkConfirmation] = useState<{
    submissionId: string;
    submittedAtIso: string;
    title: string;
  } | null>(null);

  const formCheck = useMemo(
    () => validateGoogleFormUrl(contributionConfig?.googleFormUrl || ''),
    [contributionConfig?.googleFormUrl],
  );
  const validFormUrl =
    contributionConfig?.isFormEnabled !== false && formCheck.valid ? formCheck.normalizedUrl : '';
  const embedUrl = useMemo(
    () =>
      validFormUrl
        ? deriveGoogleFormEmbedUrl(validFormUrl, contributionConfig?.googleFormEmbedUrl)
        : '',
    [validFormUrl, contributionConfig?.googleFormEmbedUrl],
  );

  const acceptedCategories = useMemo(() => {
    const raw = contributionConfig?.acceptedCategories;
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.map((c) => getContentTypeLabel(c));
    }
    return CONTRIBUTION_CONTENT_TYPES.map((c) => c.label);
  }, [contributionConfig?.acceptedCategories]);

  const maxFiles = contributionConfig?.maxFiles ?? 0;
  const maxFileSizeMb = contributionConfig?.maxFileSizeMb ?? 0;
  const instructionsText = (contributionConfig?.uploadInstructions || '').trim() || DEFAULT_UPLOAD_INSTRUCTIONS;
  const contactInfo = (contributionConfig?.contactInfo || '').trim();
  const cleanCuratorEmail = (contributionConfig?.curatorDriveEmail || curatorDriveEmail).trim();

  const handleCopyEmail = async () => {
    if (!cleanCuratorEmail) return;
    try {
      await navigator.clipboard.writeText(cleanCuratorEmail);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  const resetLinkForm = () => {
    setTitle('');
    setDriveUrl('');
    setContentType('photograph');
    setDescription('');
    setApproximateDate('');
    setDateUnknown(false);
    setContributorName('');
    setRelationship('friend');
    setDisplayPreference('show_name');
    setContactEmail('');
    setConsentPermission(false);
    setConsentReview(false);
    setConsentPublic(false);
    setConsentDriveOnly(false);
    setConsentPrivacy(false);
    setErrorMsg('');
    setLinkConfirmation(null);
  };

  const handleSubmitLink = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg('Please enter an item title.');
      return;
    }
    const driveCheck = validateGoogleDriveUrl(driveUrl);
    if (!driveCheck.valid) {
      setErrorMsg(driveCheck.error || 'Please paste a valid Google Drive sharing link.');
      return;
    }
    if (!description.trim()) {
      setErrorMsg('Please add a brief description of what this item contains.');
      return;
    }
    if (!validateEmailOptional(contactEmail)) {
      setErrorMsg('Please enter a valid contact email address or leave the field blank.');
      return;
    }
    if (!consentPermission || !consentReview || !consentPublic || !consentDriveOnly || !consentPrivacy) {
      setErrorMsg('Please confirm all five required consent statements before submitting.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await submitDriveContribution({
        title: cleanTitle,
        driveUrl: driveCheck.normalizedUrl,
        contentType,
        description: description.trim(),
        approximateDate: dateUnknown ? 'Unknown date' : approximateDate.trim(),
        contributorName: contributorName.trim(),
        relationship,
        contactEmail: contactEmail.trim(),
        displayPreference,
        consent: {
          permission: consentPermission,
          review: consentReview,
          publicDisplay: consentPublic,
          driveOnly: consentDriveOnly,
          privacyPolicy: consentPrivacy,
        },
      });
      setLinkConfirmation({
        submissionId: res.submissionId,
        submittedAtIso: res.submittedAtIso,
        title: cleanTitle,
      });
      launchBoat();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Your contribution could not be submitted right now. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#F5F1E9] text-[#232323]">
      {/* Editorial Header */}
      <section className="border-b border-[#D8D1C6]">
        <div className="max-w-[1060px] mx-auto px-4 sm:px-6 md:px-10 py-10 sm:py-14 space-y-4">
          <button
            type="button"
            onClick={() => onNavigate('wall')}
            className="inline-flex items-center gap-1.5 text-xs text-[#6E5B4A] hover:text-[#232323] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Memory Archive</span>
          </button>

          <div className="space-y-2.5">
            <h1 className="font-serif text-[clamp(1.85rem,4.4vw,3.1rem)] leading-[1.08] tracking-[-0.01em] text-balance">
              CONTRIBUTE TO THE ARCHIVE
            </h1>
            <p className="font-serif italic text-base sm:text-xl text-[#5E584F] max-w-2xl leading-relaxed">
              Help preserve the moments, photographs, conversations and records connected to Apshan&apos;s life.
            </p>
          </div>
        </div>
      </section>

      <div className="max-w-[1060px] mx-auto px-4 sm:px-6 md:px-10 py-8 sm:py-12 space-y-8">
        {/* Post-submission Confirmation (only shown when visitor confirms Google Form showed its receipt) */}
        {formConfirmed && (
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-[#FAF7F2] border border-[#617565] p-6 sm:p-9 space-y-4"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-[#445648] shrink-0 mt-0.5" strokeWidth={1.6} />
              <div className="space-y-2">
                <h2 className="font-serif text-2xl sm:text-3xl text-[#232323]">
                  Thank You for Contributing
                </h2>
                <p className="text-sm text-[#4A4640] leading-relaxed">
                  Your files and information have been submitted successfully.
                </p>
                <p className="text-sm text-[#5E584F] leading-relaxed max-w-2xl">
                  Your contribution is now awaiting review. The material will not appear publicly until it has been reviewed and approved.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setFormConfirmed(false);
                  setEmbedOpen(false);
                }}
                className="px-4 py-2 bg-[#232323] text-[#F5F1E9] text-xs hover:bg-[#445648] cursor-pointer"
              >
                Upload another memory
              </button>
              <button
                type="button"
                onClick={() => onNavigate('wall')}
                className="px-4 py-2 border border-[#D8D1C6] bg-[#F5F1E9] text-[#232323] text-xs hover:border-[#232323] cursor-pointer"
              >
                Return to Memory Archive
              </button>
            </div>
          </motion.section>
        )}

        {/* Primary Direct Upload Experience */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Instructions Column */}
          <aside className="lg:col-span-5 space-y-5">
            <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-5 sm:p-6 space-y-4">
              <h2 className="font-serif text-2xl text-[#232323]">How to Share Your Memories</h2>
              <div className="text-xs sm:text-sm text-[#4A4640] leading-relaxed whitespace-pre-line">
                {instructionsText}
              </div>
              <div className="pt-3 border-t border-[#E4DDD1] space-y-2.5 text-xs text-[#4A4640] leading-relaxed">
                <p>
                  Your selected files will be uploaded directly to the private Google Drive associated with this memorial project. You do not need to create a Google Drive sharing link or change any file permissions yourself.
                </p>
                <p>
                  Every submission is reviewed before publication. Your files will not automatically appear on this website. Only material approved by the administrator will become publicly visible in the archive.
                </p>
                <p className="font-medium text-[#232323]">
                  Please contribute only material you have permission to share.
                </p>
              </div>
            </div>

            <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-5 space-y-3 text-xs text-[#4A4640]">
              <div className="flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-[#445648] shrink-0 mt-0.5" strokeWidth={1.6} />
                <div className="space-y-1.5">
                  <h3 className="font-serif text-base text-[#232323]">Privacy &amp; Upload Details</h3>
                  <p>
                    Google requires visitors to sign in to a Google Account when uploading files directly from a phone or computer through Google Forms.
                  </p>
                  <p>
                    Other contributors cannot browse, view, edit, or delete the files you submit.
                  </p>
                </div>
              </div>
              <div className="pt-2 border-t border-[#E4DDD1] space-y-1 text-[11.5px] text-[#5E584F]">
                <div>
                  <strong className="text-[#232323]">Accepted categories:</strong>{' '}
                  {acceptedCategories.join(', ')}.
                </div>
                {(maxFiles > 0 || maxFileSizeMb > 0) && (
                  <div>
                    <strong className="text-[#232323]">Form limits:</strong>{' '}
                    {maxFiles > 0 ? `Up to ${maxFiles} file${maxFiles === 1 ? '' : 's'} per submission` : ''}
                    {maxFiles > 0 && maxFileSizeMb > 0 ? ' · ' : ''}
                    {maxFileSizeMb > 0 ? `Max ${maxFileSizeMb} MB per file` : ''}
                  </div>
                )}
                {contactInfo && (
                  <div>
                    <strong className="text-[#232323]">Questions:</strong> {contactInfo}
                  </div>
                )}
              </div>
            </div>
          </aside>

          {/* Upload Action Card + Embedded Google Form */}
          <section className="lg:col-span-7 space-y-5">
            {validFormUrl ? (
              <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-5 sm:p-8 space-y-5">
                <div className="space-y-2 border-b border-[#E4DDD1] pb-4">
                  <h2 className="font-serif text-2xl sm:text-3xl text-[#232323]">
                    Direct Device Upload
                  </h2>
                  <p className="text-xs sm:text-sm text-[#5E584F] leading-relaxed">
                    Select photographs, videos, audio recordings, voice messages, screenshots, or documents straight from your phone or computer.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={validFormUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    referrerPolicy="no-referrer"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 min-h-[48px] bg-[#232323] text-[#F5F1E9] text-sm font-medium tracking-[0.04em] hover:bg-[#445648] transition-colors"
                  >
                    <Upload className="w-4 h-4" />
                    <span>UPLOAD YOUR MEMORY</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-85" />
                  </a>

                  {embedUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormConfirmed(false);
                        setEmbedOpen((prev) => !prev);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-3 min-h-[48px] border border-[#D8D1C6] bg-[#F5F1E9] text-xs text-[#4A4640] hover:border-[#232323] transition-colors cursor-pointer"
                    >
                      <span>{embedOpen ? 'Hide preview' : 'Preview form here'}</span>
                    </button>
                  )}
                </div>

                <p className="text-[11.5px] text-[#5E584F] leading-relaxed">
                  Google opens the upload form securely in a new tab so you can sign in to Google and upload files directly from your phone or computer. This page stays open so you can return easily when finished.
                </p>

                {embedUrl && embedOpen && (
                  <div className="space-y-2.5 pt-2 border-t border-[#E4DDD1]">
                    <p className="text-[11px] text-[#6B645A] leading-relaxed">
                      Because this form includes file upload, Google may display a <strong>Fill out form</strong> button below to open it in a full tab.
                    </p>
                    <div className="w-full bg-white border border-[#D8D1C6] overflow-hidden">
                      <iframe
                        src={embedUrl}
                        title="Upload Your Memory — Google Form"
                        className="w-full h-[380px] sm:h-[420px] border-0"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        allow="camera; microphone"
                      >
                        Loading upload form...
                      </iframe>
                    </div>
                  </div>
                )}

                <div className="pt-3 border-t border-[#E4DDD1] flex flex-wrap items-center justify-between gap-3 text-xs text-[#5E584F]">
                  <span>Already received Google Forms&apos; confirmation message?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEmbedOpen(false);
                      setFormConfirmed(true);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="px-3.5 py-2 border border-[#617565] text-[#2F4E37] bg-[#E8F1EB] hover:bg-[#DAE8DE] cursor-pointer"
                  >
                    I finished submitting the form
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-[#FAF7F2] border border-[#D8D1C6] p-6 sm:p-8 space-y-4">
                <h2 className="font-serif text-2xl text-[#232323]">Direct Uploads Coming Soon</h2>
                {isAdmin ? (
                  <div className="space-y-3 text-xs sm:text-sm text-[#4A4640] leading-relaxed">
                    <div className="border border-[#D9B684] bg-[#FAF0E1] p-4 text-[#6B4716] space-y-1.5">
                      <p className="font-medium">Administrator Setup Required</p>
                      <p className="text-xs">
                        The direct-upload Google Form has not been configured yet. Visitors do not see an active upload button until you add your Google Form URL in <strong>Admin → Contribution Settings</strong>.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('admin')}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#232323] text-[#F5F1E9] text-xs hover:bg-[#445648] cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>Open Admin Panel</span>
                    </button>
                  </div>
                ) : (
                  <p className="text-xs sm:text-sm text-[#5E584F] leading-relaxed">
                    The memorial curators are currently finalizing the direct-upload form for photographs, videos, audio recordings, and documents. Please check back shortly{contactInfo ? ` or reach out: ${contactInfo}` : '.'}
                  </p>
                )}
              </div>
            )}

            {/* Optional secondary fallback for people who already have a Google Drive sharing link */}
            <div className="bg-[#FAF7F2] border border-[#D8D1C6]">
              <button
                type="button"
                onClick={() => setLinkFallbackOpen((o) => !o)}
                aria-expanded={linkFallbackOpen}
                className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#F1ECE2] transition-colors"
              >
                <span className="inline-flex items-center gap-2 font-serif text-lg text-[#232323]">
                  <Link2 className="w-4 h-4 text-[#617565]" />
                  <span>Already have a Google Drive link? Submit it here</span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[#6E5B4A] shrink-0 transition-transform ${
                    linkFallbackOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatePresence initial={false}>
                {linkFallbackOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden border-t border-[#E4DDD1]"
                  >
                    <div className="p-5 sm:p-6 space-y-5">
                      {linkConfirmation ? (
                        <div className="border border-[#617565] bg-[#E8F1EB]/60 p-5 space-y-3 text-xs">
                          <h3 className="font-serif text-xl text-[#232323]">
                            Your contribution has been received.
                          </h3>
                          <p className="text-[#4A4640]">
                            Reference ID: <strong className="font-mono select-all">{linkConfirmation.submissionId}</strong>
                          </p>
                          <p className="text-[#5E584F]">
                            Status: Pending Review. Nothing is made public until approved by the administrator.
                          </p>
                          <button
                            type="button"
                            onClick={resetLinkForm}
                            className="px-4 py-2 bg-[#232323] text-[#F5F1E9] text-xs cursor-pointer"
                          >
                            Submit another link
                          </button>
                        </div>
                      ) : (
                        <>
                          <div>
                            <button
                              type="button"
                              onClick={() => setGuideOpen((o) => !o)}
                              className="text-xs text-[#445648] underline cursor-pointer"
                            >
                              {guideOpen ? 'Hide sharing instructions' : 'How to get a Google Drive sharing link'}
                            </button>
                            {guideOpen && (
                              <div className="mt-2.5 bg-[#F5F1E9] border border-[#D8D1C6] p-3.5 text-[11.5px] text-[#4A4640] space-y-2">
                                <p>
                                  Open Google Drive → select file → Share → choose either Restricted (grant Viewer access to the curator email below) or Anyone with the link (Viewer).
                                </p>
                                {cleanCuratorEmail && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FAF7F2] border border-[#D8D1C6] px-2.5 py-1.5">
                                    <span className="font-mono text-[11px] break-all">{cleanCuratorEmail}</span>
                                    <button
                                      type="button"
                                      onClick={() => void handleCopyEmail()}
                                      className="inline-flex items-center gap-1 text-[11px] text-[#445648] cursor-pointer"
                                    >
                                      <Copy className="w-3 h-3" />
                                      <span>{copiedEmail ? 'Copied' : 'Copy'}</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          <form onSubmit={(e) => void handleSubmitLink(e)} noValidate className="space-y-4 text-xs">
                            {errorMsg && (
                              <div role="alert" className="border border-[#A44835] bg-[#F7E8E4] px-3.5 py-2.5 text-[#7D2614]">
                                {errorMsg}
                              </div>
                            )}
                            <label className="block space-y-1 text-[#5E584F]">
                              <span className="font-medium text-[#232323]">Item Title *</span>
                              <input
                                type="text"
                                required
                                maxLength={180}
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
                              />
                            </label>
                            <label className="block space-y-1 text-[#5E584F]">
                              <span className="font-medium text-[#232323]">Google Drive Link *</span>
                              <input
                                type="url"
                                required
                                maxLength={1200}
                                value={driveUrl}
                                onChange={(e) => setDriveUrl(e.target.value)}
                                placeholder="https://drive.google.com/file/d/..."
                                className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
                              />
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <label className="block space-y-1 text-[#5E584F]">
                                <span className="font-medium text-[#232323]">Content Type</span>
                                <select
                                  value={contentType}
                                  onChange={(e) => setContentType(e.target.value as ContributionContentType)}
                                  className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
                                >
                                  {CONTRIBUTION_CONTENT_TYPES.map((opt) => (
                                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                                  ))}
                                </select>
                              </label>
                              <div className="space-y-1 text-[#5E584F]">
                                <label className="block font-medium text-[#232323]" htmlFor="contrib-approx-date">
                                  Approximate Date
                                </label>
                                <input
                                  id="contrib-approx-date"
                                  type="text"
                                  disabled={dateUnknown}
                                  maxLength={80}
                                  value={dateUnknown ? '' : approximateDate}
                                  onChange={(e) => setApproximateDate(e.target.value)}
                                  placeholder="e.g. Summer 2021"
                                  className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323] disabled:opacity-50"
                                />
                                <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={dateUnknown}
                                    onChange={(e) => setDateUnknown(e.target.checked)}
                                  />
                                  <span>Date is unknown</span>
                                </label>
                              </div>
                            </div>
                            <label className="block space-y-1 text-[#5E584F]">
                              <span className="font-medium text-[#232323]">Description *</span>
                              <textarea
                                rows={3}
                                maxLength={2500}
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
                              />
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <label className="block space-y-1 text-[#5E584F]">
                                <span className="font-medium text-[#232323]">Your Name (optional)</span>
                                <input
                                  maxLength={120}
                                  value={contributorName}
                                  onChange={(e) => setContributorName(e.target.value)}
                                  className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
                                />
                              </label>
                              <label className="block space-y-1 text-[#5E584F]">
                                <span className="font-medium text-[#232323]">Relationship</span>
                                <select
                                  value={relationship}
                                  onChange={(e) => setRelationship(e.target.value as ContributionRelationship)}
                                  className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
                                >
                                  {CONTRIBUTION_RELATIONSHIPS.map((opt) => (
                                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                                  ))}
                                </select>
                              </label>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <fieldset className="space-y-1.5">
                                <legend className="font-medium text-[#232323]">Public Name Display</legend>
                                <label className="flex items-center gap-2 cursor-pointer">
                                  <input
                                    type="radio"
                                    name="linkDisplayPref"
                                    checked={displayPreference === 'show_name'}
                                    onChange={() => setDisplayPreference('show_name')}
                                  />
                                  <span>Show my name</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                  <input
                                    type="radio"
                                    name="linkDisplayPref"
                                    checked={displayPreference === 'anonymous'}
                                    onChange={() => setDisplayPreference('anonymous')}
                                  />
                                  <span>Submit anonymously</span>
                                </label>
                              </fieldset>
                              <label className="block space-y-1 text-[#5E584F]">
                                <span className="font-medium text-[#232323]">Contact Email (optional, private)</span>
                                <input
                                  type="email"
                                  maxLength={160}
                                  value={contactEmail}
                                  onChange={(e) => setContactEmail(e.target.value)}
                                  className="w-full bg-[#F5F1E9] border border-[#D8D1C6] px-3 py-2 text-sm text-[#232323]"
                                />
                              </label>
                            </div>
                            <div className="space-y-2 pt-2 border-t border-[#E4DDD1]">
                              {[
                                { checked: consentPermission, set: setConsentPermission, text: 'I have permission to share this material.' },
                                { checked: consentReview, set: setConsentReview, text: 'I understand every contribution is reviewed before publication.' },
                                { checked: consentPublic, set: setConsentPublic, text: 'I agree the item may be displayed publicly if approved.' },
                                { checked: consentDriveOnly, set: setConsentDriveOnly, text: 'I understand this link is submitted for manual archive review.' },
                                { checked: consentPrivacy, set: setConsentPrivacy, text: 'I understand materials with private information may be kept private or rejected.' },
                              ].map((c) => (
                                <label key={c.text} className="flex items-start gap-2 cursor-pointer text-[#4A4640]">
                                  <input
                                    type="checkbox"
                                    checked={c.checked}
                                    onChange={(e) => c.set(e.target.checked)}
                                    className="mt-0.5 shrink-0"
                                  />
                                  <span>{c.text}</span>
                                </label>
                              ))}
                            </div>
                            <div className="flex justify-end">
                              <button
                                type="submit"
                                disabled={submitting}
                                className="px-5 py-2.5 bg-[#232323] text-[#F5F1E9] text-xs hover:bg-[#445648] disabled:opacity-50 cursor-pointer"
                              >
                                {submitting ? 'Submitting...' : 'SUBMIT FOR REVIEW'}
                              </button>
                            </div>
                          </form>
                        </>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
