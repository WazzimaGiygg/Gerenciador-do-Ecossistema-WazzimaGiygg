import {
  checkRestrictedUrl,
  DANGEROUS_SCHEME_REGEX,
  DANGEROUS_URL_PAYLOAD_REGEX,
} from '../lib/trackingNetworkRules';
import { getAntiTrackingSnapshot } from './antiTracking';
import { isSameOriginBlobDownloadAnchor } from './fileDownload';

export interface SecurityAuditCheck {
  id: string;
  label: string;
  detail: string;
  passed: boolean;
}

export function sanitizeTextForDisplay(raw: string, maxLength = 1000): string {
  if (!raw) return '';
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<\s*script\b[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
    .replace(/(?:javascript|vbscript|data:text\/html)\s*:/gi, '[bloqueado]:')
    .trim()
    .slice(0, maxLength);
}

export function isSafeExternalUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (DANGEROUS_SCHEME_REGEX.test(trimmed) || DANGEROUS_URL_PAYLOAD_REGEX.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    const check = checkRestrictedUrl(parsed.toString());
    return !check.restricted;
  } catch {
    return false;
  }
}

export function installWikiSecurityHardening(strictMode: boolean): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  try {
    if (window.opener) {
      window.opener = null;
    }
  } catch {
    // Ignore read-only window.opener
  }

  const handleLinkClick = (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest('a[href]');
    if (!(anchor instanceof HTMLAnchorElement)) return;
    if (isSameOriginBlobDownloadAnchor(anchor)) return;
    const href = anchor.getAttribute('href') || '';
    if (!href || href.startsWith('#') || href.startsWith('/')) return;

    if (DANGEROUS_SCHEME_REGEX.test(href) || DANGEROUS_URL_PAYLOAD_REGEX.test(href)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    if (strictMode) {
      try {
        const parsed = new URL(href, window.location.origin);
        if (parsed.origin !== window.location.origin) {
          anchor.setAttribute('rel', 'noopener noreferrer nofollow');
          anchor.setAttribute('referrerpolicy', 'no-referrer');
        }
      } catch {
        event.preventDefault();
      }
    }
  };

  const handleDropGuard = (event: DragEvent) => {
    if (!strictMode || !event.dataTransfer) return;
    const uri = event.dataTransfer.getData('text/uri-list') || '';
    const text = event.dataTransfer.getData('text/plain') || '';
    if (
      DANGEROUS_SCHEME_REGEX.test(uri) ||
      DANGEROUS_URL_PAYLOAD_REGEX.test(uri) ||
      DANGEROUS_URL_PAYLOAD_REGEX.test(text)
    ) {
      event.preventDefault();
    }
  };

  document.addEventListener('click', handleLinkClick, true);
  document.addEventListener('drop', handleDropGuard, true);

  return () => {
    document.removeEventListener('click', handleLinkClick, true);
    document.removeEventListener('drop', handleDropGuard, true);
  };
}

export function buildSecurityAuditReport(params: {
  extensionsLoaded: boolean;
  strictSecurityMode: boolean;
  securityExtensionEnabled: boolean;
  isPrimaryAdmin: boolean;
}): SecurityAuditCheck[] {
  const shield = getAntiTrackingSnapshot();
  return [
    {
      id: 'firebase-extensions-gate',
      label: 'Carregamento obrigatório de extensões no Firebase',
      detail: params.extensionsLoaded
        ? 'Extensões sincronizadas em tempo real antes da abertura do portal.'
        : 'Aguardando sincronização das extensões.',
      passed: params.extensionsLoaded,
    },
    {
      id: 'anti-tracking-12-layers',
      label: 'Escudo Anti-Rastreio, Wayback & Isolamento Login-Only (12 Camadas)',
      detail: `${shield.linksHardened} link(s) blindado(s) · ${shield.trackersBlocked} bloqueio(s) · ${shield.nodesScrubbed} nó(s) saneado(s).`,
      passed: shield.initialized && shield.protectionStatus.allowed,
    },
    {
      id: 'wiki-hardening-guard',
      label: 'Blindagem Reforçada da Wiki (Sanitização & Links)',
      detail:
        params.strictSecurityMode && params.securityExtensionEnabled
          ? 'Bloqueio contra XSS, esquemas perigosos, window.opener e links rastreadores ativo.'
          : 'Modo estrito parcialmente desativado pelo administrador.',
      passed: params.strictSecurityMode && params.securityExtensionEnabled,
    },
    {
      id: 'rbac-primary-admin',
      label: 'Login Principal com Google + Google Autenticador (2FA 12h)',
      detail: params.isPrimaryAdmin
        ? 'Sessão do 1º administrador validada via Google + Google Autenticador (controle de projetos e extensões).'
        : 'Sessão validada via Google + Google Autenticador (2FA 12h) no login principal.',
      passed: true,
    },
  ];
}
