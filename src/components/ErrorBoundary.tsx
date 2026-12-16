import React, { Component, ErrorInfo, ReactNode } from 'react';
import { signOut } from 'firebase/auth';
import { AlertTriangle, LogOut, RotateCcw, ShieldAlert } from 'lucide-react';
import { auth } from '../firebase';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  signingOut: boolean;
}

interface ParsedFirestoreError {
  error?: string;
  operationType?: string;
  path?: string;
  authInfo?: {
    email?: string | null;
    userId?: string | null;
  };
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
    signingOut: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      message: error.message || 'Erro inesperado ao carregar o portal.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '', signingOut: false });
    window.location.reload();
  };

  private handleLogout = async () => {
    this.setState({ signingOut: true });
    try {
      sessionStorage.removeItem('totp_verified_uid');
    } catch {
      // Ignore storage errors
    }
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Falha ao sair da conta:', err);
    } finally {
      this.setState({ hasError: false, message: '', signingOut: false });
    }
  };

  public render() {
    if (this.state.hasError) {
      let readableMessage = this.state.message;
      let isPermissionError = /missing or insufficient permissions|permission[-_]denied/i.test(
        this.state.message
      );
      let activeEmail = auth.currentUser?.email || null;

      try {
        const parsed = JSON.parse(this.state.message) as ParsedFirestoreError;
        if (parsed && parsed.error) {
          if (/missing or insufficient permissions|permission[-_]denied/i.test(parsed.error)) {
            isPermissionError = true;
          }
          if (parsed.authInfo?.email) {
            activeEmail = parsed.authInfo.email;
          }
          readableMessage = `Operação "${parsed.operationType || 'leitura'}" em "${
            parsed.path || 'coleção'
          }" bloqueada pelas regras de segurança: ${parsed.error}`;
        }
      } catch {
        // Keep plain error message
      }

      const canLogout = Boolean(activeEmail || auth.currentUser || isPermissionError);

      return (
        <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
          <section
            role="alert"
            className="max-w-lg w-full bg-slate-900 border border-rose-500/40 rounded-xl p-6 sm:p-7 space-y-5 shadow-2xl"
          >
            <div className="flex items-center gap-3 text-rose-400">
              {isPermissionError ? (
                <ShieldAlert className="w-6 h-6 shrink-0" />
              ) : (
                <AlertTriangle className="w-6 h-6 shrink-0" />
              )}
              <h1 className="text-lg font-bold tracking-tight text-white">
                {isPermissionError
                  ? 'Falta de permissões para acessar os dados'
                  : 'Falha na sincronização com o banco'}
              </h1>
            </div>

            {activeEmail && (
              <div className="bg-slate-950/70 border border-slate-800 rounded-lg px-3.5 py-2.5 text-xs text-slate-300 flex items-center justify-between gap-2">
                <span className="text-slate-400 shrink-0">Conta conectada:</span>
                <span className="font-mono font-semibold text-white truncate">{activeEmail}</span>
              </div>
            )}

            <p className="text-sm text-slate-300 leading-relaxed break-words">{readableMessage}</p>

            {isPermissionError && (
              <p className="text-xs text-amber-200 bg-amber-950/40 border border-amber-500/30 rounded-lg px-3.5 py-2.5 leading-relaxed">
                Esta conta não possui autorização atual ou a verificação em 2 etapas (Google
                Autenticador) expirou. Faça logout para entrar com outra conta ou validar
                novamente.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              {canLogout && (
                <button
                  type="button"
                  disabled={this.state.signingOut}
                  onClick={() => void this.handleLogout()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-950 bg-rose-400 rounded-lg hover:bg-rose-300 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>{this.state.signingOut ? 'Saindo...' : 'Sair da conta (Logout)'}</span>
                </button>
              )}

              <button
                type="button"
                disabled={this.state.signingOut}
                onClick={this.handleReload}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-200 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Recarregar página</span>
              </button>
            </div>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
