import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getAttachmentDownloadUrl } from '../../utils/fileDisplay';

let bodyScrollLockCount = 0;
let savedBodyOverflow = '';

function lockBodyScroll() {
  if (bodyScrollLockCount === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  bodyScrollLockCount += 1;
}

function unlockBodyScroll() {
  bodyScrollLockCount = Math.max(0, bodyScrollLockCount - 1);
  if (bodyScrollLockCount === 0) {
    document.body.style.overflow = savedBodyOverflow;
  }
}

function openInNewTab(url) {
  Object.assign(document.createElement('a'), {
    href: url,
    target: '_blank',
    rel: 'noopener noreferrer',
  }).click();
}

function triggerDownload(url, fileName) {
  const href = getAttachmentDownloadUrl(url, fileName);
  Object.assign(document.createElement('a'), {
    href,
    download: fileName,
    target: '_blank',
    rel: 'noopener noreferrer',
  }).click();
}

function ImageLightbox({ isOpen, imageUrl, fileName, onClose }) {
  const dialogRef = useRef(null);
  const imgRef = useRef(null);
  const closeRef = useRef(null);
  const previousFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const [loadState, setLoadState] = useState('loading');

  onCloseRef.current = onClose;

  useLayoutEffect(() => {
    if (!isOpen) return;

    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) {
      setLoadState('loaded');
    } else {
      setLoadState('loading');
    }
  }, [isOpen, imageUrl]);

  useEffect(() => {
    if (!isOpen) return undefined;

    previousFocusRef.current = document.activeElement;
    lockBodyScroll();

    const focusTimer = window.setTimeout(() => {
      closeRef.current?.focus();
    }, 0);

    function handleEscape(e) {
      if (e.key === 'Escape') onCloseRef.current();
    }

    function handleTabTrap(e) {
      if (e.key !== 'Tab' || !dialogRef.current) return;

      const focusable = Array.from(
        dialogRef.current.querySelectorAll('button:not([disabled])')
      );

      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleEscape);
    document.addEventListener('keydown', handleTabTrap);

    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleEscape);
      document.removeEventListener('keydown', handleTabTrap);
      unlockBodyScroll();

      const previous = previousFocusRef.current;
      if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
        previous.focus();
      }
    };
  }, [isOpen, imageUrl]);

  if (!isOpen) return null;

  const titleId = 'image-lightbox-title';

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex flex-col bg-stone-900/80 backdrop-blur-sm"
      onClick={() => onCloseRef.current()}
      role="presentation"
    >
      <div
        ref={dialogRef}
        className="flex min-h-0 flex-1 flex-col"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div
          className="flex shrink-0 items-center gap-2 border-b border-white/10 px-3 py-2 sm:gap-3 sm:px-4 sm:py-3"
          onClick={(e) => e.stopPropagation()}
        >
          <p
            id={titleId}
            className="min-w-0 flex-1 truncate text-sm font-medium text-white sm:text-base"
          >
            {fileName}
          </p>

          <button
            type="button"
            onClick={() => openInNewTab(imageUrl)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/10 sm:px-3 sm:text-sm"
            aria-label="Open in new tab"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path
                d="M6 2.5H3.5A1.5 1.5 0 0 0 2 4v8.5A1.5 1.5 0 0 0 3.5 14h8.5a1.5 1.5 0 0 0 1.5-1.5V10M9 2.5h4.5V7M7.5 8.5 13.5 2.5"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="hidden sm:inline">Open in new tab</span>
            <span className="sr-only sm:hidden">Open in new tab</span>
          </button>

          <button
            type="button"
            onClick={() => triggerDownload(imageUrl, fileName)}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-white/90 transition-colors hover:bg-white/10 sm:px-3 sm:text-sm"
            aria-label="Download"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path
                d="M8 2.5v7M5 7.5 8 10.5 11 7.5M3 12.5h10"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="hidden sm:inline">Download</span>
            <span className="sr-only sm:hidden">Download</span>
          </button>

          <button
            ref={closeRef}
            type="button"
            onClick={() => onCloseRef.current()}
            className="inline-flex items-center justify-center rounded-lg p-1.5 text-white/90 transition-colors hover:bg-white/10"
            aria-label="Close preview"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
              <path
                d="M5 5l10 10M15 5 5 15"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>

        <div className="relative flex min-h-0 flex-1 items-center justify-center p-4">
          {loadState === 'loading' && (
            <div
              className="pointer-events-none absolute h-12 w-12 animate-pulse rounded-full border-2 border-white/20 border-t-white/80"
              aria-hidden
            />
          )}

          {loadState === 'error' && (
            <p className="max-w-sm text-center text-sm text-white/80">
              Could not load this image. Try Open in new tab or Download.
            </p>
          )}

          <div onClick={(e) => e.stopPropagation()}>
            <img
              ref={imgRef}
              src={imageUrl}
              alt={fileName}
              onLoad={() => setLoadState('loaded')}
              onError={() => setLoadState('error')}
              className={`max-h-[85vh] max-w-[90vw] object-contain rounded-lg shadow-modal xl:max-w-[1200px] ${
                loadState === 'loaded' ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default ImageLightbox;
