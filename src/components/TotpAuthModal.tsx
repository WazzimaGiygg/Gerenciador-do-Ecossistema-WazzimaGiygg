import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Bot, Check, Copy, KeyRound, Lock, LogOut, ShieldCheck, Smartphone } from 'lucide-react';
import { buildOtpAuthUri, generateTotpSecret, verifyTotpCode } from '../utils/totp';

export interface TotpLockNotice {
  reason: string;
  lockedAtIso: string;
}

interface TotpAuthModalProps {
  mode: 'enroll' | 'verify';
  email: string;
  existingSecret: string | null;
  embedded?: boolean;
  lockNotice?: TotpLockNotice | null;
  onCompleteEnrollment: (secret: string) => Promise<void>;
  onCompleteVerification: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const TotpAuthModal: React.FC<TotpAuthModalProps> = ({
  mode,
  email,
  existingSecret,
  embedded = false,
  lockNotice = null,
  onCompleteEnrollment,
  onCompleteVerification,
  onSignOut,
}) => {
  const [pendingSecret] = useState<string>(() => generateTotpSecret());
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const activeSecret = mode === 'enroll' ? pendingSecret : existingSecret || '';

  useEffect(() => {
    if (mode !== 'enroll' || !email) return;
    const uri = buildOtpAuthUri(email, pendingSecret);
    QRCode.toDataURL(uri, {
      width: 200,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [mode, email, pendingSecret]);

  const handleCopySecret = async () => {
    try {
      await navigator.clipboard.writeText(pendingSecret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleaned = code.replace(/\D/g, '');
    if (cleaned.length !== 6) {
      setError('Digite os 6 dígitos exibidos no Google Autenticador.');
      return;
    }

    if (!activeSecret) {
      setError(
        'Chave do Google Autenticador não encontrada para esta conta. Solicite o reset da 2FA ou tente sair e entrar novamente.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const valid = await verifyTotpCode(activeSecret, cleaned, 1);
      if (!valid) {
        setError('Código inválido ou expirado. Confira o horário do aparelho e tente o próximo código.');
        setSubmitting(false);
        return;
      }

      if (mode === 'enroll') {
        await onCompleteEnrollment(pendingSecret);
      } else {
        await onCompleteVerification();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao validar Google Autenticador.');
    } finally {
      setSubmitting(false);
    }
  };

  const cardBody = (
    <div
      className={
        embedded
          ? 'bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md overflow-hidden shadow-2xl text-slate-100'
          : 'bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden'
      }
    >
      <div
        className={
          embedded
            ? 'px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-3'
            : 'px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3'
        }
      >
        <div className="flex items-center gap-2.5">
          <ShieldCheck
            className={embedded ? 'w-5 h-5 text-emerald-400 shrink-0' : 'w-4 h-4 text-emerald-700 shrink-0'}
          />
          <div>
            {embedded && (
              <p className="text-[11px] font-medium text-emerald-400">
                Central de Updates · Passo 2 de 2
              </p>
            )}
            <h2
              className={
                embedded
                  ? 'text-base font-bold text-white tracking-tight'
                  : 'text-base font-semibold text-slate-900'
              }
            >
              {mode === 'enroll' ? 'Ativar Google Autenticador' : 'Verificação Google Autenticador'}
            </h2>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void onSignOut()}
          className={
            embedded
              ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:text-white bg-slate-800 border border-slate-700 rounded-md hover:bg-slate-700 cursor-pointer shrink-0'
              : 'inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded-md cursor-pointer shrink-0'
          }
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{embedded ? 'Trocar conta' : 'Sair'}</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className={embedded ? 'p-6 space-y-5' : 'p-5 space-y-4'}>
        {embedded && (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-3 py-2 text-emerald-300 font-medium">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>1. Conta Google</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-slate-800/80 px-3 py-2 text-white font-semibold">
              <KeyRound className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>2. Autenticador</span>
            </div>
          </div>
        )}

        {lockNotice && (
          <div
            role="status"
            className={
              embedded
                ? 'bg-amber-950/45 border border-amber-500/40 rounded-lg px-3.5 py-3 text-xs text-amber-100 space-y-1.5'
                : 'bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-3 text-xs text-amber-950 space-y-1.5'
            }
          >
            <div className="flex items-center gap-2 font-semibold">
              <Bot className={embedded ? 'w-4 h-4 text-amber-300 shrink-0' : 'w-4 h-4 text-amber-700 shrink-0'} />
              <Lock className={embedded ? 'w-3.5 h-3.5 text-amber-300 shrink-0' : 'w-3.5 h-3.5 text-amber-700 shrink-0'} />
              <span>Desktop Bloqueado pelos Bots Agentes</span>
            </div>
            <p className={embedded ? 'text-amber-200 leading-relaxed' : 'text-amber-900 leading-relaxed'}>
              {lockNotice.reason}
            </p>
            <p className={embedded ? 'text-[11px] font-mono text-amber-300/90 tabular-nums' : 'text-[11px] font-mono text-amber-800 tabular-nums'}>
              Bloqueio registrado em: {new Date(lockNotice.lockedAtIso).toLocaleTimeString('pt-BR')} · Confirme o código para desbloquear.
            </p>
          </div>
        )}

        <div
          className={
            embedded
              ? 'bg-slate-950/70 border border-slate-800 rounded-lg px-3.5 py-2.5 text-xs text-slate-200 space-y-0.5'
              : 'bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs text-slate-700 space-y-0.5'
          }
        >
          <p className={embedded ? 'text-slate-400' : 'text-slate-500'}>Conta Google conectada:</p>
          <p className={embedded ? 'font-mono font-semibold text-white truncate' : 'font-mono font-semibold text-slate-900 truncate'}>
            {email}
          </p>
        </div>

        {mode === 'enroll' ? (
          <div className="space-y-3">
            <div
              className={
                embedded
                  ? 'flex items-start gap-2.5 text-xs text-slate-300 leading-relaxed'
                  : 'flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed'
              }
            >
              <Smartphone
                className={embedded ? 'w-4 h-4 text-emerald-400 shrink-0 mt-0.5' : 'w-4 h-4 text-emerald-700 shrink-0 mt-0.5'}
              />
              <p>
                Para concluir o login principal, ative o <strong>Google Autenticador</strong> na sua
                conta. Escaneie o QR Code abaixo ou insira a chave manual no aplicativo.
              </p>
            </div>

            <div
              className={
                embedded
                  ? 'flex flex-col items-center justify-center bg-slate-950/80 border border-slate-800 rounded-lg p-4 space-y-3'
                  : 'flex flex-col items-center justify-center bg-white border border-slate-200 rounded-lg p-4 space-y-3'
              }
            >
              {qrDataUrl ? (
                <div className="bg-white p-2 rounded-lg">
                  <img
                    src={qrDataUrl}
                    alt="QR Code para Google Autenticador"
                    className="w-40 h-40 rounded"
                  />
                </div>
              ) : (
                <div className="w-44 h-44 bg-slate-800 rounded animate-pulse" />
              )}

              <div
                className={
                  embedded
                    ? 'w-full pt-2.5 border-t border-slate-800 flex items-center justify-between gap-2'
                    : 'w-full pt-2 border-t border-slate-100 flex items-center justify-between gap-2'
                }
              >
                <div className="min-w-0">
                  <span className={embedded ? 'block text-[11px] text-slate-400' : 'block text-[11px] text-slate-500'}>
                    Chave manual (Base32):
                  </span>
                  <span className={embedded ? 'font-mono text-xs font-semibold text-white break-all' : 'font-mono text-xs font-semibold text-slate-900 break-all'}>
                    {pendingSecret}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopySecret()}
                  className={
                    embedded
                      ? 'inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 border border-slate-700 rounded hover:bg-slate-700 shrink-0 cursor-pointer'
                      : 'inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200 shrink-0 cursor-pointer'
                  }
                >
                  {copiedSecret ? (
                    <>
                      <Check className={embedded ? 'w-3.5 h-3.5 text-emerald-400' : 'w-3.5 h-3.5 text-emerald-700'} />
                      <span>Copiada</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div
            className={
              embedded
                ? 'flex items-start gap-2.5 text-xs text-slate-300 leading-relaxed'
                : 'flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed'
            }
          >
            <KeyRound
              className={embedded ? 'w-4 h-4 text-emerald-400 shrink-0 mt-0.5' : 'w-4 h-4 text-emerald-700 shrink-0 mt-0.5'}
            />
            <p>
              Abra o <strong>Google Autenticador</strong> no seu dispositivo e digite o código atual
              de 6 dígitos para concluir o login principal.
            </p>
          </div>
        )}

        <div>
          <label
            className={
              embedded
                ? 'block text-xs font-medium text-slate-300 mb-1.5'
                : 'block text-xs font-medium text-slate-700 mb-1.5'
            }
          >
            Código de 6 dígitos (Google Autenticador)
          </label>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="000000"
            className={
              embedded
                ? 'w-full h-11 px-4 font-mono text-center text-lg tracking-[0.35em] font-semibold bg-slate-950 text-white border border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-400 tabular-nums placeholder:text-slate-600'
                : 'w-full h-11 px-4 font-mono text-center text-lg tracking-[0.35em] font-semibold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 tabular-nums'
            }
            autoFocus
            required
          />
        </div>

        {error && (
          <p
            role="alert"
            className={
              embedded
                ? 'text-xs font-medium text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-lg px-3 py-2'
                : 'text-xs font-medium text-red-700'
            }
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || code.length !== 6}
          className={
            embedded
              ? 'w-full min-h-[44px] px-4 text-sm font-semibold text-slate-950 bg-emerald-400 rounded-lg hover:bg-emerald-300 disabled:opacity-50 transition-colors cursor-pointer'
              : 'w-full h-10 px-4 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer'
          }
        >
          {submitting
            ? 'Verificando...'
            : mode === 'enroll'
            ? 'Ativar Google Autenticador e Entrar'
            : 'Validar Código e Entrar'}
        </button>
      </form>
    </div>
  );

  if (embedded) {
    return cardBody;
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      {cardBody}
    </div>
  );
};
