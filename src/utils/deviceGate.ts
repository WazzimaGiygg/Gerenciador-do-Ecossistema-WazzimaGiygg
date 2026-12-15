export interface MobileBlockStatus {
  blocked: boolean;
  reason: string | null;
  viewportWidth: number;
}

const MOBILE_UA_REGEX =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet|Silk|Kindle/i;

export function detectMobileClient(): MobileBlockStatus {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { blocked: false, reason: null, viewportWidth: 1440 };
  }

  const width = window.innerWidth || document.documentElement.clientWidth || 1440;
  const ua = navigator.userAgent || '';
  const navWithUaData = navigator as Navigator & {
    userAgentData?: { mobile?: boolean };
  };

  if (navWithUaData.userAgentData?.mobile === true) {
    return {
      blocked: true,
      reason: 'Dispositivo móvel identificado pelo navegador.',
      viewportWidth: width,
    };
  }

  if (MOBILE_UA_REGEX.test(ua)) {
    return {
      blocked: true,
      reason: 'Navegadores e sistemas operacionais móveis não têm permissão de acesso.',
      viewportWidth: width,
    };
  }

  const isCoarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  if (isCoarsePointer && navigator.maxTouchPoints > 1 && width < 1200) {
    return {
      blocked: true,
      reason: 'Dispositivos móveis ou tablets com tela sensível ao toque não são permitidos.',
      viewportWidth: width,
    };
  }

  if (width < 768) {
    return {
      blocked: true,
      reason: `Largura de janela atual (${width}px) abaixo do mínimo exigido para Desktop (768px).`,
      viewportWidth: width,
    };
  }

  return {
    blocked: false,
    reason: null,
    viewportWidth: width,
  };
}
