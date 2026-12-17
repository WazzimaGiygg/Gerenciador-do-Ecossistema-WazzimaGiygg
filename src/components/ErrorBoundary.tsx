import React, { Component, ErrorInfo, ReactNode } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { BlueScreenOfDeath } from './BlueScreenOfDeath';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  stopCode: string;
  errorSource: string;
  stackTrace: string | null;
  componentStack: string | null;
  occurredAtIso: string;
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

function shouldIgnoreGlobalError(message: string, name = ''): boolean {
  const combined = `${name} ${message}`.trim();
  if (!combined) return true;
  if (/ResizeObserver loop/i.test(combined)) return true;
  if (/Script error\.?$/i.test(message.trim())) return true;
  if (/AbortError/i.test(name) || /The operation was aborted/i.test(combined)) return true;
  if (/WebSocket|vite\/client|hmr/i.test(combined)) return true;
  if (
    /popup-closed-by-user|cancelled-popup-request|NotAllowedError/i.test(combined)
  ) {
    return true;
  }
  return false;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
    stopCode: 'CRITICAL_UNEXPECTED_SYSTEM_ERROR',
    errorSource: 'Boundary de Renderização React',
    stackTrace: null,
    componentStack: null,
    occurredAtIso: '',
    signingOut: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      message: error.message || 'Erro inesperado ao carregar o portal.',
      stopCode:
        error.name && error.name !== 'Error'
          ? `REACT_${error.name.toUpperCase()}`
          : 'CRITICAL_UNEXPECTED_SYSTEM_ERROR',
      errorSource: 'Boundary de Renderização React',
      stackTrace: error.stack || null,
      occurredAtIso: new Date().toISOString(),
    };
  }

  public componentDidMount() {
    window.addEventListener('error', this.handleWindowError);
    window.addEventListener('unhandledrejection', this.handleUnhandledRejection);
  }

  public componentWillUnmount() {
    window.removeEventListener('error', this.handleWindowError);
    window.removeEventListener('unhandledrejection', this.handleUnhandledRejection);
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
    this.setState((prev) => ({
      stackTrace: prev.stackTrace || error.stack || null,
      componentStack: errorInfo.componentStack || prev.componentStack,
    }));
  }

  private handleWindowError = (event: ErrorEvent) => {
    const errObj = event.error instanceof Error ? event.error : null;
    const rawMsg = errObj?.message || event.message || '';
    const errName = errObj?.name || '';

    if (shouldIgnoreGlobalError(rawMsg, errName)) {
      return;
    }

    if (!errObj && !/RangeError|TypeError|ReferenceError|SyntaxError|ChunkLoadError|stack|dynamically imported module/i.test(rawMsg)) {
      return;
    }

    const locationInfo =
      event.filename && event.lineno
        ? `${event.filename}:${event.lineno}:${event.colno || 0}`
        : null;

    this.setState({
      hasError: true,
      message: rawMsg || 'Falha crítica inesperada em tempo de execução.',
      stopCode:
        errObj instanceof RangeError || /maximum call stack|stack overflow/i.test(rawMsg)
          ? 'RUNTIME_STACK_OVERFLOW_FAULT'
          : errName
          ? `RUNTIME_${errName.toUpperCase()}`
          : 'UNHANDLED_RUNTIME_SYSTEM_FAULT',
      errorSource: locationInfo
        ? `Execução Global JavaScript (${locationInfo})`
        : 'Execução Global JavaScript',
      stackTrace: errObj?.stack || (locationInfo ? `Origem: ${locationInfo}` : null),
      componentStack: null,
      occurredAtIso: new Date().toISOString(),
    });
  };

  private handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    if (!(reason instanceof Error)) {
      return;
    }
    if (shouldIgnoreGlobalError(reason.message, reason.name)) {
      return;
    }

    this.setState({
      hasError: true,
      message: reason.message || 'Falha assíncrona não tratada no sistema.',
      stopCode:
        reason instanceof RangeError || /maximum call stack|stack overflow/i.test(reason.message)
          ? 'ASYNC_STACK_OVERFLOW_FAULT'
          : reason.name
          ? `ASYNC_${reason.name.toUpperCase()}`
          : 'UNHANDLED_PROMISE_SYSTEM_FAULT',
      errorSource: 'Rejeição Assíncrona Não Tratada (Promise)',
      stackTrace: reason.stack || null,
      componentStack: null,
      occurredAtIso: new Date().toISOString(),
    });
  };

  private handleReload = () => {
    this.setState({
      hasError: false,
      message: '',
      stackTrace: null,
      componentStack: null,
      signingOut: false,
    });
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
      this.setState({
        hasError: false,
        message: '',
        stackTrace: null,
        componentStack: null,
        signingOut: false,
      });
    }
  };

  public render() {
    if (this.state.hasError) {
      let readableMessage = this.state.message;
      let isPermissionError = /missing or insufficient permissions|permission[-_]denied/i.test(
        this.state.message
      );
      let activeEmail = auth.currentUser?.email || null;
      let stopCode = this.state.stopCode;

      try {
        const parsed = JSON.parse(this.state.message) as ParsedFirestoreError;
        if (parsed && parsed.error) {
          if (/missing or insufficient permissions|permission[-_]denied/i.test(parsed.error)) {
            isPermissionError = true;
            stopCode = 'FIRESTORE_PERMISSION_DENIED';
          } else {
            stopCode = 'FIRESTORE_SYNC_EXCEPTION';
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
        <BlueScreenOfDeath
          variant="unexpected-error"
          stopCode={stopCode}
          errorTitle={
            isPermissionError
              ? 'Falta de permissões para acessar os dados do sistema'
              : 'Erro inesperado detectado no sistema'
          }
          errorMessage={readableMessage}
          errorSource={this.state.errorSource}
          stackTrace={this.state.stackTrace}
          componentStack={this.state.componentStack}
          activeAccountEmail={activeEmail}
          isPermissionError={isPermissionError}
          occurredAtIso={this.state.occurredAtIso || new Date().toISOString()}
          signingOut={this.state.signingOut}
          canLogout={canLogout}
          onReload={this.handleReload}
          onLogout={() => void this.handleLogout()}
        />
      );
    }

    return this.props.children;
  }
}
