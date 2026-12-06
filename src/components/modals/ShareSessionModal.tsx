import React, { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Copy,
  Eye,
  Info,
  Loader2,
  RefreshCw,
  ShieldCheck,
  UserX,
} from 'lucide-react';
import { SessionShareAccessMode } from '../../utils/hostTokens';
import {
  m3ButtonOutlined,
  m3ButtonPrimary,
  m3ButtonTonal,
  m3DialogContainer,
  m3NestedSurface,
  m3SectionLabel,
} from '../ui/surfaces';
import { ModalHeader, ModalShell } from './ModalShell';

interface ShareSessionModalProps {
  isOpen: boolean;
  sessionCode: string;
  shareUrl: string;
  canManageHostAccess: boolean;
  isPrimaryHost: boolean;
  coHostCount: number;
  cachedCoHostUrl: string | null;
  hasUnrecoverableCoHostLink: boolean;
  cachedTransferUrl: string | null;
  hasPendingTransfer: boolean;
  onEnsureCoHostUrl: () => Promise<string | null>;
  onRotateCoHostLink: () => Promise<string | null>;
  onRevokeAllCoHosts: () => Promise<void>;
  onCreateTransferUrl: () => Promise<string | null>;
  onCancelTransfer: () => Promise<void>;
  onClose: () => void;
}

type BusyAction =
  | 'ensure_cohost'
  | 'rotate_cohost'
  | 'revoke_cohosts'
  | 'create_transfer'
  | 'cancel_transfer'
  | null;

interface QrLinkPanelProps {
  url: string;
  copyLabel: string;
  isCopied: boolean;
  busy: boolean;
  onCopy: () => void;
  onClose: () => void;
  details?: React.ReactNode;
}

function QrLinkPanel({
  url,
  copyLabel,
  isCopied,
  busy,
  onCopy,
  onClose,
  details,
}: QrLinkPanelProps) {
  return (
    <div className="space-y-4">
      <div className="flex justify-center p-4 bg-white border border-outline-variant rounded-2xl mx-auto w-fit">
        <QRCodeSVG value={url} size={156} />
      </div>

      {details}

      <div className="flex gap-2.5">
        <button
          type="button"
          onClick={onCopy}
          disabled={busy}
          className={`${m3ButtonPrimary} flex-1 py-3 px-4 text-sm flex items-center justify-center gap-2`}
        >
          {isCopied ? (
            <Check className="w-4 h-4" />
          ) : (
            <Copy className="w-4 h-4" />
          )}
          <span>{isCopied ? 'Copied!' : copyLabel}</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className={`${m3ButtonTonal} py-3 px-5 text-sm`}
        >
          Done
        </button>
      </div>
    </div>
  );
}

export function ShareSessionModal({
  isOpen,
  sessionCode,
  shareUrl,
  canManageHostAccess,
  isPrimaryHost,
  coHostCount,
  cachedCoHostUrl,
  hasUnrecoverableCoHostLink,
  cachedTransferUrl,
  hasPendingTransfer,
  onEnsureCoHostUrl,
  onRotateCoHostLink,
  onRevokeAllCoHosts,
  onCreateTransferUrl,
  onCancelTransfer,
  onClose,
}: ShareSessionModalProps) {
  const [mode, setMode] = useState<SessionShareAccessMode>('viewer');
  const [copiedMode, setCopiedMode] = useState<SessionShareAccessMode | null>(
    null
  );
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [didRevokeCoHosts, setDidRevokeCoHosts] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen || !canManageHostAccess) {
      setMode('viewer');
      setCopiedMode(null);
      setBusyAction(null);
      setActionError(null);
      setConfirmRevoke(false);
      setDidRevokeCoHosts(false);
    }
  }, [canManageHostAccess, isOpen]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const isBusy = busyAction !== null;

  const runAction = async (
    action: Exclude<BusyAction, null>,
    task: () => Promise<unknown>,
    errorMessage: string
  ) => {
    setActionError(null);
    setBusyAction(action);
    try {
      await task();
    } catch {
      setActionError(errorMessage);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyUrl = async (
    targetUrl: string,
    targetMode: SessionShareAccessMode
  ) => {
    setActionError(null);
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopiedMode(targetMode);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedMode(null);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      setActionError(
        'Could not copy link automatically. Scan the QR code instead.'
      );
    }
  };

  const handleSelectMode = (nextMode: SessionShareAccessMode) => {
    if (isBusy) return;
    setMode(nextMode);
    setCopiedMode(null);
    setActionError(null);
    setConfirmRevoke(false);

    if (
      nextMode === 'cohost' &&
      canManageHostAccess &&
      !cachedCoHostUrl &&
      !hasUnrecoverableCoHostLink
    ) {
      setDidRevokeCoHosts(false);
      void runAction(
        'ensure_cohost',
        onEnsureCoHostUrl,
        'Could not create a co-host invite link. Try again.'
      );
    }
  };

  const subtitleByMode: Record<SessionShareAccessMode, string> = {
    viewer:
      'Scan the QR code or enter the room code to follow courts and standings live.',
    cohost:
      'Grant another device full host powers so multiple organizers can manage this session.',
    transfer: isPrimaryHost
      ? 'Hand off Primary Host control to someone else using a one-time link.'
      : 'Pass your co-host seat to another device using a one-time link.',
  };

  const activeMode: SessionShareAccessMode = canManageHostAccess
    ? mode
    : 'viewer';

  const modeTabs: {
    id: SessionShareAccessMode;
    label: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'viewer',
      label: 'Viewer',
      icon: <Eye className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'cohost',
      label: coHostCount > 0 ? `Co-Host (${coHostCount})` : 'Co-Host',
      icon: <ShieldCheck className="w-3.5 h-3.5 shrink-0" />,
    },
    {
      id: 'transfer',
      label: 'Pass Host',
      icon: <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />,
    },
  ];

  const hasCoHostControls =
    coHostCount > 0 ||
    Boolean(cachedCoHostUrl) ||
    hasUnrecoverableCoHostLink;

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      className={`${m3DialogContainer} max-w-md max-h-[90dvh] overflow-y-auto`}
    >
      <ModalHeader
        title={canManageHostAccess ? 'Share Round Robin' : 'Share Live Round Robin'}
        subtitle={subtitleByMode[activeMode]}
        onClose={onClose}
      />

      {canManageHostAccess && (
        <div
          role="tablist"
          aria-label="Share access level"
          className="grid grid-cols-3 gap-1 bg-surface-container-low p-1 rounded-xl border border-outline-variant"
        >
          {modeTabs.map((tab) => {
            const isSelected = activeMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                disabled={isBusy}
                onClick={() => handleSelectMode(tab.id)}
                className={`py-2 px-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50 ${
                  isSelected
                    ? 'bg-surface-container-highest text-ink-strong border border-outline'
                    : 'text-ink-muted hover:text-ink-secondary border border-transparent'
                }`}
              >
                {tab.icon}
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-danger/12 border border-danger/35 text-xs text-danger-ink flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-danger-ink" />
          <span>{actionError}</span>
        </div>
      )}

      {activeMode === 'viewer' && (
        <QrLinkPanel
          url={shareUrl}
          copyLabel="Copy Link"
          isCopied={copiedMode === 'viewer'}
          busy={isBusy}
          onCopy={() => void handleCopyUrl(shareUrl, 'viewer')}
          onClose={onClose}
          details={
            <div className="text-center">
              <div className={m3SectionLabel}>Room Code</div>
              <div className="text-3xl font-mono tabular-nums font-bold tracking-[0.2em] text-accent-ink mt-1">
                {sessionCode}
              </div>
            </div>
          }
        />
      )}

      {activeMode === 'cohost' && (
        <div className="space-y-4">
          {busyAction === 'ensure_cohost' && !cachedCoHostUrl ? (
            <div className="flex flex-col items-center justify-center h-[216px] rounded-2xl bg-surface-container-low border border-outline-variant gap-2 text-xs text-ink-muted">
              <Loader2 className="w-5 h-5 animate-spin text-accent-icon" />
              <span>Preparing co-host invite link...</span>
            </div>
          ) : hasUnrecoverableCoHostLink ? (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-warning/10 border border-warning/30 text-xs text-warning-ink-soft flex items-start gap-2.5">
                <Info className="w-4 h-4 text-warning-ink shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-warning-ink">
                    Co-host link created on another device
                  </p>
                  <p className="leading-relaxed">
                    Generate a replacement invite link to show a QR code here.
                    Existing co-hosts stay connected, and the previous invite link
                    will stop working.
                  </p>
                </div>
              </div>

              <div className={`${m3NestedSurface} px-3.5 py-2.5 flex items-center justify-between text-xs`}>
                <span className="text-ink-muted">Active Co-Hosts</span>
                <span className="font-bold tabular-nums text-ink-strong">
                  {coHostCount}
                </span>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void runAction(
                      'rotate_cohost',
                      onRotateCoHostLink,
                      'Could not replace co-host link. Try again.'
                    )
                  }
                  className={`${m3ButtonPrimary} flex-1 py-3 px-4 text-sm flex items-center justify-center gap-2`}
                >
                  {busyAction === 'rotate_cohost' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  <span>New Co-Host Link</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className={`${m3ButtonTonal} py-3 px-5 text-sm`}
                >
                  Done
                </button>
              </div>
            </div>
          ) : cachedCoHostUrl ? (
            <QrLinkPanel
              url={cachedCoHostUrl}
              copyLabel="Copy Co-Host Link"
              isCopied={copiedMode === 'cohost'}
              busy={isBusy}
              onCopy={() => void handleCopyUrl(cachedCoHostUrl, 'cohost')}
              onClose={onClose}
              details={
                <div className="space-y-2.5">
                  <div
                    className={`${m3NestedSurface} px-3.5 py-2.5 flex items-center justify-between text-xs`}
                  >
                    <span className="text-ink-muted">Active Co-Hosts</span>
                    <span className="font-bold tabular-nums text-accent-ink">
                      {coHostCount}
                    </span>
                  </div>
                  <p className="text-xs text-ink-muted leading-relaxed text-center">
                    Anyone with this link gets equal host access to edit scores,
                    generate rounds, and end the session. Keep it private.
                  </p>
                </div>
              }
            />
          ) : (
            <div className="space-y-3">
              <div className={`${m3NestedSurface} p-3.5 text-xs text-ink-secondary leading-relaxed flex items-start gap-2.5`}>
                <Info className="w-4 h-4 text-accent-icon shrink-0 mt-0.5" />
                <span>
                  {didRevokeCoHosts
                    ? 'Co-host invites are disabled. Create a new link whenever you are ready to invite co-hosts again.'
                    : 'Create an invite link so backup organizers can help score courts and manage rounds.'}
                </span>
              </div>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setDidRevokeCoHosts(false);
                    void runAction(
                      'ensure_cohost',
                      onEnsureCoHostUrl,
                      'Could not create a co-host invite link. Try again.'
                    );
                  }}
                  className={`${m3ButtonPrimary} flex-1 py-3 px-4 text-sm flex items-center justify-center gap-2`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Create Co-Host Link</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className={`${m3ButtonTonal} py-3 px-5 text-sm`}
                >
                  Done
                </button>
              </div>
            </div>
          )}

          {hasCoHostControls && (
            <div className="pt-2 border-t border-outline-variant space-y-2">
              {confirmRevoke ? (
                <div className="p-3 rounded-xl bg-danger/12 border border-danger/35 space-y-2.5">
                  <p className="text-xs text-danger-ink leading-relaxed">
                    {isPrimaryHost
                      ? 'Remove all co-hosts and disable this co-host invite link?'
                      : 'Remove other co-hosts and disable this co-host invite link? You will keep your own host access.'}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(
                          'revoke_cohosts',
                          async () => {
                            await onRevokeAllCoHosts();
                            setDidRevokeCoHosts(true);
                            setConfirmRevoke(false);
                          },
                          'Could not revoke co-host access. Try again.'
                        )
                      }
                      className="flex-1 py-2 px-3 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition-colors cursor-pointer disabled:opacity-40"
                    >
                      {busyAction === 'revoke_cohosts'
                        ? 'Revoking...'
                        : 'Confirm Revoke'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmRevoke(false)}
                      className={`${m3ButtonOutlined} px-3 py-2 text-xs`}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2">
                  {!hasUnrecoverableCoHostLink && cachedCoHostUrl && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runAction(
                          'rotate_cohost',
                          onRotateCoHostLink,
                          'Could not refresh co-host link. Try again.'
                        )
                      }
                      className={`${m3ButtonOutlined} flex-1 py-2 px-3 text-xs flex items-center justify-center gap-1.5`}
                    >
                      {busyAction === 'rotate_cohost' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      <span>New Link</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setConfirmRevoke(true)}
                    className="flex-1 py-2 px-3 rounded-lg text-xs font-semibold bg-danger/12 hover:bg-danger/20 text-danger-ink border border-danger/30 transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    <span>
                      {isPrimaryHost ? 'Revoke Co-Hosts' : 'Revoke Others'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeMode === 'transfer' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-warning/10 border border-warning/30 text-xs text-warning-ink-soft flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-warning-ink shrink-0 mt-0.5" />
            <span className="leading-relaxed">
              {isPrimaryHost
                ? 'This one-time link passes Primary Host control to the person who opens it. As soon as they claim it, you become a Live Viewer.'
                : 'This one-time link passes your host seat to the person who opens it. As soon as they claim it, you become a Live Viewer.'}
            </span>
          </div>

          {cachedTransferUrl ? (
            <div className="space-y-3">
              <QrLinkPanel
                url={cachedTransferUrl}
                copyLabel="Copy Handoff Link"
                isCopied={copiedMode === 'transfer'}
                busy={isBusy}
                onCopy={() => void handleCopyUrl(cachedTransferUrl, 'transfer')}
                onClose={onClose}
                details={
                  <div className={`${m3NestedSurface} px-3.5 py-2.5 text-xs text-ink-muted text-center`}>
                    Waiting for recipient to scan or open this one-time link.
                  </div>
                }
              />
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runAction(
                    'cancel_transfer',
                    onCancelTransfer,
                    'Could not cancel handoff link. Try again.'
                  )
                }
                className={`${m3ButtonOutlined} w-full py-2.5 px-3 text-xs text-danger-ink border-danger/30 hover:bg-danger/10`}
              >
                {busyAction === 'cancel_transfer'
                  ? 'Canceling...'
                  : 'Cancel Handoff Link'}
              </button>
            </div>
          ) : hasPendingTransfer ? (
            <div className="space-y-3">
              <div className={`${m3NestedSurface} p-3.5 text-xs text-ink-secondary leading-relaxed`}>
                Another host device currently has an active handoff link. You can
                replace it with a new link from this device or cancel it.
              </div>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void runAction(
                      'create_transfer',
                      onCreateTransferUrl,
                      'Could not replace handoff link. Try again.'
                    )
                  }
                  className={`${m3ButtonPrimary} flex-1 py-3 px-4 text-sm flex items-center justify-center gap-2`}
                >
                  {busyAction === 'create_transfer' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  <span>Replace Handoff Link</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void runAction(
                      'cancel_transfer',
                      onCancelTransfer,
                      'Could not cancel handoff link. Try again.'
                    )
                  }
                  className={`${m3ButtonOutlined} py-3 px-4 text-sm text-danger-ink border-danger/30`}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  void runAction(
                    'create_transfer',
                    onCreateTransferUrl,
                    'Could not create handoff link. Try again.'
                  )
                }
                className={`${m3ButtonPrimary} flex-1 py-3 px-4 text-sm flex items-center justify-center gap-2`}
              >
                {busyAction === 'create_transfer' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowRightLeft className="w-4 h-4" />
                )}
                <span>Create Handoff Link</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className={`${m3ButtonTonal} py-3 px-5 text-sm`}
              >
                Done
              </button>
            </div>
          )}
        </div>
      )}
    </ModalShell>
  );
}
