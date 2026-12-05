import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy } from 'lucide-react';
import {
  m3ButtonPrimary,
  m3ButtonTonal,
  m3SectionLabel,
} from '../ui/surfaces';
import { ModalHeader, ModalShell } from './ModalShell';

interface ShareSessionModalProps {
  isOpen: boolean;
  sessionCode: string;
  shareUrl: string;
  onClose: () => void;
}

export function ShareSessionModal({
  isOpen,
  sessionCode,
  shareUrl,
  onClose,
}: ShareSessionModalProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <ModalShell isOpen={isOpen} onClose={onClose}>
      <ModalHeader
        title="Share Live Round Robin"
        subtitle="Scan the QR code or enter the room code to follow courts and standings live."
        onClose={onClose}
      />

      <div className="flex justify-center p-5 bg-white border border-outline-variant rounded-2xl mx-auto w-fit">
        <QRCodeSVG value={shareUrl} size={164} />
      </div>

      <div className="text-center">
        <div className={m3SectionLabel}>Room Code</div>
        <div className="text-3xl font-mono tabular-nums font-bold tracking-[0.2em] text-accent-ink mt-1">
          {sessionCode}
        </div>
      </div>

      <div className="flex gap-2.5 pt-1">
        <button
          type="button"
          onClick={handleCopyLink}
          className={`${m3ButtonPrimary} flex-1 py-3 px-4 text-sm flex items-center justify-center gap-2`}
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Copied!' : 'Copy Link'}</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className={`${m3ButtonTonal} py-3 px-5 text-sm`}
        >
          Done
        </button>
      </div>
    </ModalShell>
  );
}