export interface MobileBlockTriggeredRule {
  ruleId: string;
  stopCode: string;
  label: string;
  detectedValue: string;
  requiredRule: string;
  description: string;
}

export interface MobileBlockDiagnostics {
  stopCode: string;
  triggeredChecks: MobileBlockTriggeredRule[];
  viewportWidth: number;
  viewportHeight: number;
  minRequiredWidth: number;
  widthDeficitPx: number;
  screenWidth: number;
  screenHeight: number;
  devicePixelRatio: number;
  pointerType: 'coarse' | 'fine' | 'none' | 'unknown';
  hoverCapability: 'hover' | 'none' | 'unknown';
  maxTouchPoints: number;
  orientation: string;
  userAgent: string;
  platform: string;
  uaDataMobile: boolean | null;
  matchedUaToken: string | null;
  detectedAtIso: string;
}

export interface MobileBlockStatus {
  blocked: boolean;
  reason: string | null;
  viewportWidth: number;
  details: MobileBlockDiagnostics;
}

const MIN_DESKTOP_VIEWPORT_WIDTH = 768;

const MOBILE_UA_REGEX =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|Tablet|Silk|Kindle/i;

export function detectMobileClient(): MobileBlockStatus {
  const detectedAtIso = new Date().toISOString();

  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      blocked: false,
      reason: null,
      viewportWidth: 1440,
      details: {
        stopCode: 'OK',
        triggeredChecks: [],
        viewportWidth: 1440,
        viewportHeight: 900,
        minRequiredWidth: MIN_DESKTOP_VIEWPORT_WIDTH,
        widthDeficitPx: 0,
        screenWidth: 1440,
        screenHeight: 900,
        devicePixelRatio: 1,
        pointerType: 'fine',
        hoverCapability: 'hover',
        maxTouchPoints: 0,
        orientation: 'landscape-primary',
        userAgent: 'SSR',
        platform: 'Desktop',
        uaDataMobile: null,
        matchedUaToken: null,
        detectedAtIso,
      },
    };
  }

  const width = window.innerWidth || document.documentElement.clientWidth || 1440;
  const height = window.innerHeight || document.documentElement.clientHeight || 900;
  const screenWidth = window.screen?.width ?? width;
  const screenHeight = window.screen?.height ?? height;
  const devicePixelRatio = typeof window.devicePixelRatio === 'number' ? window.devicePixelRatio : 1;
  const ua = navigator.userAgent || '';
  const navWithUaData = navigator as Navigator & {
    userAgentData?: { mobile?: boolean; platform?: string };
  };
  const uaDataMobile =
    typeof navWithUaData.userAgentData?.mobile === 'boolean'
      ? navWithUaData.userAgentData.mobile
      : null;
  const platform =
    navWithUaData.userAgentData?.platform || navigator.platform || 'Não informado';
  const maxTouchPoints = typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : 0;

  let pointerType: MobileBlockDiagnostics['pointerType'] = 'unknown';
  if (typeof window.matchMedia === 'function') {
    if (window.matchMedia('(pointer: coarse)').matches) {
      pointerType = 'coarse';
    } else if (window.matchMedia('(pointer: fine)').matches) {
      pointerType = 'fine';
    } else if (window.matchMedia('(pointer: none)').matches) {
      pointerType = 'none';
    }
  }

  let hoverCapability: MobileBlockDiagnostics['hoverCapability'] = 'unknown';
  if (typeof window.matchMedia === 'function') {
    if (window.matchMedia('(hover: hover)').matches) {
      hoverCapability = 'hover';
    } else if (window.matchMedia('(hover: none)').matches) {
      hoverCapability = 'none';
    }
  }

  const orientation =
    window.screen?.orientation?.type ||
    (width >= height ? 'landscape-fallback' : 'portrait-fallback');

  const uaMatch = ua.match(MOBILE_UA_REGEX);
  const matchedUaToken = uaMatch ? uaMatch[0] : null;
  const isCoarsePointer = pointerType === 'coarse';
  const widthDeficitPx = Math.max(0, MIN_DESKTOP_VIEWPORT_WIDTH - width);

  const triggeredChecks: MobileBlockTriggeredRule[] = [];

  if (uaDataMobile === true) {
    triggeredChecks.push({
      ruleId: 'ua-client-hints-mobile',
      stopCode: 'MOBILE_UA_DATA_CH_BLOCKED',
      label: 'Client Hints (navigator.userAgentData.mobile)',
      detectedValue: 'true (dispositivo móvel)',
      requiredRule: 'false ou ausente (ambiente Desktop)',
      description:
        'O cabeçalho estruturado User-Agent Client Hints do navegador declarou explicitamente que o dispositivo opera em perfil móvel.',
    });
  }

  if (matchedUaToken) {
    triggeredChecks.push({
      ruleId: 'mobile-user-agent-signature',
      stopCode: 'MOBILE_USER_AGENT_BLOCKED',
      label: 'Assinatura de User-Agent Móvel',
      detectedValue: `Token "${matchedUaToken}" detectado`,
      requiredRule: 'Ausência de tokens móveis (Android, iPhone, iPad, Mobile, Tablet, etc.)',
      description:
        'A string User-Agent enviada pelo navegador contém identificador de sistema operacional ou navegador móvel/tablet bloqueado pela política de acesso.',
    });
  }

  if (isCoarsePointer && maxTouchPoints > 1 && width < 1200) {
    triggeredChecks.push({
      ruleId: 'coarse-touch-tablet-gate',
      stopCode: 'TOUCH_TABLET_POINTER_BLOCKED',
      label: 'Entrada Tátil Primária (Coarse Pointer + Multi-Touch)',
      detectedValue: `pointer: coarse · maxTouchPoints=${maxTouchPoints} · largura=${width}px`,
      requiredRule: 'Ponteiro preciso (mouse/trackpad) ou largura >= 1200px',
      description:
        'O dispositivo informou ponteiro impreciso predominante por toque múltiplo combinado com largura inferior a 1200px, caracterizando tablet ou celular.',
    });
  }

  if (width < MIN_DESKTOP_VIEWPORT_WIDTH) {
    triggeredChecks.push({
      ruleId: 'minimum-desktop-viewport',
      stopCode: 'DESKTOP_VIEWPORT_TOO_NARROW',
      label: 'Largura Mínima de Janela Desktop',
      detectedValue: `${width}px (déficit de ${widthDeficitPx}px)`,
      requiredRule: `Largura >= ${MIN_DESKTOP_VIEWPORT_WIDTH}px`,
      description: `A área útil horizontal da janela (${width}px) está abaixo do limite mínimo de ${MIN_DESKTOP_VIEWPORT_WIDTH}px necessário para renderizar a grade 16×16 e as janelas flutuantes do Desktop.`,
    });
  }

  const primaryReason =
    uaDataMobile === true
      ? 'Dispositivo móvel identificado pelo navegador (User-Agent Client Hints).'
      : matchedUaToken
      ? `Navegadores e sistemas operacionais móveis não têm permissão de acesso (assinatura "${matchedUaToken}").`
      : isCoarsePointer && maxTouchPoints > 1 && width < 1200
      ? 'Dispositivos móveis ou tablets com tela sensível ao toque não são permitidos.'
      : width < MIN_DESKTOP_VIEWPORT_WIDTH
      ? `Largura de janela atual (${width}px) abaixo do mínimo exigido para Desktop (${MIN_DESKTOP_VIEWPORT_WIDTH}px).`
      : null;

  const stopCode =
    triggeredChecks.length > 0 ? triggeredChecks[0].stopCode : 'OK';

  return {
    blocked: triggeredChecks.length > 0,
    reason: primaryReason,
    viewportWidth: width,
    details: {
      stopCode,
      triggeredChecks,
      viewportWidth: width,
      viewportHeight: height,
      minRequiredWidth: MIN_DESKTOP_VIEWPORT_WIDTH,
      widthDeficitPx,
      screenWidth,
      screenHeight,
      devicePixelRatio,
      pointerType,
      hoverCapability,
      maxTouchPoints,
      orientation,
      userAgent: ua || 'Não informado',
      platform,
      uaDataMobile,
      matchedUaToken,
      detectedAtIso,
    },
  };
}
