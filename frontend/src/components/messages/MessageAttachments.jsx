import { useCallback, useState } from 'react';
import ImageLightbox from '../shared/ImageLightbox';
import VoiceNotePlayer from './VoiceNotePlayer';
import { formatFileSize, isAudioAttachment, isImageAttachment } from '../../utils/fileDisplay';

function MessageAttachments({ attachments, isOwn = false, variant = 'default' }) {
  const [previewAttachment, setPreviewAttachment] = useState(null);
  const closePreview = useCallback(() => {
    setPreviewAttachment(null);
  }, []);

  if (!attachments?.length) return null;

  const isNatural = variant === 'natural';

  function openPreview(attachment) {
    setPreviewAttachment(attachment);
  }

  return (
    <div className="flex flex-col gap-1.5">
      {attachments.map((attachment) => {
        const key = attachment.id ?? attachment.fileUrl;

        if (isImageAttachment(attachment.fileType)) {
          return (
            <button
              key={key}
              type="button"
              onClick={() => openPreview(attachment)}
              aria-haspopup="dialog"
              aria-label={`Preview ${attachment.fileName}`}
              className={`block cursor-zoom-in overflow-hidden border-0 bg-transparent p-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-warm ${
                isNatural ? 'rounded-2xl shadow-premium-sm' : 'rounded-lg'
              }`}
            >
              <img
                src={attachment.fileUrl}
                alt={attachment.fileName}
                className={`max-w-full object-cover ${
                  isNatural ? 'max-h-72 min-w-[120px] rounded-2xl' : 'max-h-48 rounded-lg'
                }`}
              />
            </button>
          );
        }

        if (isAudioAttachment(attachment.fileType)) {
          return (
            <VoiceNotePlayer
              key={key}
              src={attachment.fileUrl}
              duration={attachment.duration}
              isOwn={isOwn}
              variant={isNatural ? 'default' : 'compact'}
            />
          );
        }

        return (
          <a
            key={key}
            href={attachment.fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            download={attachment.fileName}
            className={`inline-flex max-w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
              isNatural || !isOwn
                ? 'border-stone-200/60 bg-card-base text-ink-primary shadow-premium-sm hover:bg-warm-surface'
                : 'border-white/30 bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              className="shrink-0 opacity-70"
              aria-hidden
            >
              <path
                d="M8.5 1.5H4.5C3.67 1.5 3 2.17 3 3v10c0 .83.67 1.5 1.5 1.5h7c.83 0 1.5-.67 1.5-1.5V5.5L8.5 1.5Z"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              <path d="M8.5 1.5V5.5H12" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
            <span className="truncate font-medium">{attachment.fileName}</span>
            <span className="shrink-0 text-ink-muted">{formatFileSize(attachment.fileSize)}</span>
          </a>
        );
      })}

      <ImageLightbox
        isOpen={Boolean(previewAttachment)}
        imageUrl={previewAttachment?.fileUrl ?? ''}
        fileName={previewAttachment?.fileName ?? ''}
        onClose={closePreview}
      />
    </div>
  );
}

export default MessageAttachments;
