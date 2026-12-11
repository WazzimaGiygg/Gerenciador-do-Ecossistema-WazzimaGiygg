import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, KeyRound, LogOut, ShieldCheck, Smartphone } from 'lucide-react';
import { buildOtpAuthUri, generateTotpSecret, verifyTotpCode } from '../utils/totp';

interface TotpAuthModalProps {
  mode: 'enroll' | 'verify';
  email: string;
  existingSecret: string | null;
  onCompleteEnrollment: (secret: string) => Promise<void>;
  onCompleteVerification: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const TotpAuthModal: React.FC<TotpAuthModalProps> = ({
  mode,
  email,
  existingSecret,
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
      setError('Chave TOTP não encontrada. Solicite ao administrador principal o reset da sua 2FA.');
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

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            <h2 className="text-base font-semibold text-slate-900">
              {mode === 'enroll' ? 'Ativar Google Autenticador' : 'Verificação Google Autenticador'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded-md cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 text-xs text-slate-700 space-y-0.5">
            <p className="text-slate-500">Administrador autenticado:</p>
            <p className="font-mono font-semibold text-slate-900 truncate">{email}</p>
          </div>

          {mode === 'enroll' ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
                <Smartphone className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <p>
                  Como novo administrador, você precisa ativar o <strong>Google Autenticador</strong> antes de acessar os controles de edição. Escaneie o QR Code ou insira a chave manual no app.
                </p>
              </div>

              <div className="flex flex-col items-center justify-center bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="QR Code para Google Autenticador"
                    className="w-44 h-44 rounded"
                  />
                ) : (
                  <div className="w-44 h-44 bg-slate-100 rounded animate-pulse" />
                )}

                <div className="w-full pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="block text-[11px] text-slate-500">Chave manual (Base32):</span>
                    <span className="font-mono text-xs font-semibold text-slate-900 break-all">
                      {pendingSecret}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopySecret()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200 shrink-0 cursor-pointer"
                  >
                    {copiedSecret ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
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
            <div className="flex items-start gap-2.5 text-xs text-slate-600 leading-relaxed">
              <KeyRound className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <p>
                Abra o <strong>Google Autenticador</strong> no seu dispositivo e digite o código atual de 6 dígitos para liberar o painel de administração.
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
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
              className="w-full h-11 px-4 font-mono text-center text-lg tracking-[0.35em] font-semibold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 tabular-nums"
              autoFocus
              required
            />
          </div>

          {error && <p className="text-xs font-medium text-red-700">{error}</p>}

          <button
            type="submit"
            disabled={submitting || code.length !== 6}
            className="w-full h-10 px-4 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting
              ? 'Verificando...'
              : mode === 'enroll'
              ? 'Ativar Google Autenticador e Entrar'
              : 'Validar Código e Entrar'}
          </button>
        </form>
      </div>
    </div>
  );
};
