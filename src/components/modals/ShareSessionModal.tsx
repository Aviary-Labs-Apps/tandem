import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { motion } from 'motion/react';
import { Check, Copy } from 'lucide-react';
import { ModalShell } from './ModalShell';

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
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      className="bg-zinc-900 border border-white/15 rounded-3xl max-w-sm w-full p-6 space-y-5 shadow-2xl"
    >
      <div className="text-center space-y-1">
        <h2 className="text-lg font-bold text-white tracking-tight">
          Share Live Round Robin
        </h2>
        <p className="text-xs text-zinc-400">
          Scan the QR code or enter the room code to follow courts and standings live.
        </p>
      </div>

      <div className="flex justify-center p-5 bg-white rounded-2xl mx-auto w-fit shadow-inner">
        <QRCodeSVG value={shareUrl} size={164} />
      </div>

      <div className="text-center">
        <div className="text-[11px] uppercase tracking-widest text-zinc-500 font-semibold">
          Room Code
        </div>
        <div className="text-3xl font-mono font-black tracking-[0.2em] text-lime-400 mt-1">
          {sessionCode}
        </div>
      </div>

      <div className="flex gap-2.5 pt-1">
        <motion.button
          whileTap={{ scale: 0.96 }}
          type="button"
          onClick={handleCopyLink}
          className="flex-1 py-3 px-4 bg-lime-400 hover:bg-lime-300 text-zinc-950 rounded-full text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Copied!' : 'Copy Link'}</span>
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.96 }}
          type="button"
          onClick={onClose}
          className="py-3 px-5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-full text-sm font-semibold transition cursor-pointer"
        >
          Done
        </motion.button>
      </div>
    </ModalShell>
  );
}