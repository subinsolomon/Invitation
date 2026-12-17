import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import PageHeader from '../components/PageHeader';
import { shareMemoriesService } from '../services/api';
import { useWeddingPhase } from '../context/WeddingPhaseContext';

export const ShareMemoriesPage = () => {
  const { weddingPhase } = useWeddingPhase();
  const isAfterWedding = weddingPhase === 'after';
  const prefersReducedMotion = useReducedMotion();
  const inputRef = useRef(null);
  const [sharingEnabled, setSharingEnabled] = useState(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState('');
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    let active = true;

    const checkStatus = async () => {
      try {
        const status = await shareMemoriesService.getStatus();
        if (active) setSharingEnabled(status.enabled);
      } catch {
        if (active) setSharingEnabled(false);
      }
    };

    checkStatus();
    const intervalId = window.setInterval(checkStatus, 3000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => () => {
    selectedFiles.forEach((file) => URL.revokeObjectURL(file.preview));
  }, [selectedFiles]);

  const handleFiles = (event) => {
    setUploadMessage('');
    setUploadError('');
    const files = Array.from(event.target.files || []);

    if (files.length > 10) {
      setUploadError('You can upload up to 10 images at a time.');
      return;
    }

    const oversized = files.find((file) => file.size > 10 * 1024 * 1024);
    if (oversized) {
      setUploadError('Each image must be 10 MB or smaller.');
      return;
    }

    const nonImages = files.find((file) => !file.type.startsWith('image/'));
    if (nonImages) {
      setUploadError('Please choose image files only.');
      return;
    }

    setSelectedFiles(files.map((file) => ({ file, preview: URL.createObjectURL(file) })));
  };

  const handleUpload = async () => {
    if (!selectedFiles.length) return;
    setUploading(true);
    setUploadMessage('');
    setUploadError('');

    try {
      await shareMemoriesService.uploadPhotos(selectedFiles.map(({ file }) => file));
      setUploadMessage('Your images were submitted and are waiting for admin approval.');
      setSelectedFiles([]);
      if (inputRef.current) inputRef.current.value = '';
    } catch (error) {
      setUploadError(error.message || 'Your images could not be uploaded. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="shell pb-24">
      <PageHeader
        eyebrow="A little more of the day"
        title="Share Your"
        accent="Memories"
        lede={isAfterWedding
          ? 'A place for guests to share their photographs from the day we celebrated together.'
          : 'A place for guests to share their photographs after the celebration.'}
      />

      <motion.section
        className="card mx-auto mt-12 max-w-2xl px-6 py-10 text-center sm:px-10"
        initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.45 }}
        role="status"
        aria-live="polite"
      >
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full border border-gold-300/30 bg-gold-300/[0.06] text-gold-200" aria-hidden="true">
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none">
            <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v5h14v-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        {sharingEnabled === null ? (
          <p className="mt-6 text-sm text-ink-400">Checking photo sharing availability...</p>
        ) : sharingEnabled === false ? (
          <>
            <h2 className="mt-6 font-serif text-2xl text-ink-50">Photo sharing is currently unavailable</h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-400">Please check back later for updates.</p>
          </>
        ) : (
          <>
            <h2 className="mt-6 font-serif text-2xl text-ink-50">Add your photographs</h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-400">
              Choose up to 10 images. Each image can be 10 MB or smaller; submissions are reviewed before they appear.
            </p>

            <input
              ref={inputRef}
              id="memory-photos"
              type="file"
              accept="image/*"
              multiple
              onChange={handleFiles}
              className="sr-only"
            />
            <label
              htmlFor="memory-photos"
              className="mx-auto mt-6 flex min-h-12 max-w-sm cursor-pointer items-center justify-center rounded-lg border border-gold-300/35 px-5 text-sm font-semibold text-gold-200 transition-colors hover:bg-gold-300/[0.08]"
            >
              {selectedFiles.length ? `Choose different images (${selectedFiles.length})` : 'Choose images'}
            </label>

            {selectedFiles.length > 0 && (
              <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {selectedFiles.map(({ file, preview }) => (
                  <img
                    key={`${file.name}-${file.size}`}
                    src={preview}
                    alt={file.name}
                    className="aspect-square w-full rounded-lg object-cover"
                  />
                ))}
              </div>
            )}

            {uploadError && <p className="mt-4 text-sm text-clay-200" role="alert">{uploadError}</p>}
            {uploadMessage && <p className="mt-4 text-sm text-emerald-200" role="status">{uploadMessage}</p>}

            {selectedFiles.length > 0 && (
              <button
                type="button"
                onClick={handleUpload}
                disabled={uploading}
                className="mt-5 min-h-12 w-full rounded-lg bg-gold-300 px-5 font-semibold text-ink-950 disabled:cursor-wait disabled:opacity-60"
              >
                {uploading ? 'Submitting images...' : 'Submit for approval'}
              </button>
            )}
          </>
        )}
      </motion.section>
    </div>
  );
};

export default ShareMemoriesPage;