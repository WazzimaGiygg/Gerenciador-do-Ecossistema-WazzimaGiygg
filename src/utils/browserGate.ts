export type BrowserSupportTier = 'chrome' | 'chromium-other' | 'blocked';

export interface BrowserBrandInfo {
  brand: string;
  version: string;
}

export interface BrowserDiagnosticCheck {
  checkId: string;
  label: string;
  status: 'passed' | 'warning' | 'failed';
  detectedValue: string;
  expectedRule: string;
  description: string;
}

export interface BrowserCompatibilityStatus {
  tier: BrowserSupportTier;
  allowed: boolean;
  requiresWarning: boolean;
  stopCode: string;
  browserName: string;
  browserVersion: string | null;
  chromiumVersion: string | null;
  engineName: 'Blink' | 'Gecko' | 'WebKit' | 'Trident / Goanna' | 'Desconhecido';
  reason: string | null;
  detectedBrands: BrowserBrandInfo[];
  userAgent: string;
  vendor: string;
  platform: string;
  hasWindowChrome: boolean;
  hasBraveApi: boolean;
  detectedAtIso: string;
  checks: BrowserDiagnosticCheck[];
}

interface NavigatorWithBrowserHints extends Navigator {
  userAgentData?: {
    brands?: Array<{ brand: string; version: string }>;
    mobile?: boolean;
    platform?: string;
  };
  brave?: {
    isBrave?: () => Promise<boolean>;
  };
}

interface ChromiumForkSignature {
  name: string;
  uaRegex: RegExp;
  brandRegex: RegExp;
}

const CHROMIUM_FORK_SIGNATURES: ChromiumForkSignature[] = [
  {
    name: 'Microsoft Edge',
    uaRegex: /\bEdg(?:A|iOS)?\/([\d.]+)/i,
    brandRegex: /Microsoft\s*Edge/i,
  },
  {
    name: 'Opera',
    uaRegex: /\b(?:OPR|Opera)\/([\d.]+)/i,
    brandRegex: /\bOpera\b/i,
  },
  {
    name: 'Vivaldi',
    uaRegex: /\bVivaldi\/([\d.]+)/i,
    brandRegex: /\bVivaldi\b/i,
  },
  {
    name: 'Samsung Internet',
    uaRegex: /\bSamsungBrowser\/([\d.]+)/i,
    brandRegex: /Samsung\s*Internet/i,
  },
  {
    name: 'Yandex Browser',
    uaRegex: /\bYaBrowser\/([\d.]+)/i,
    brandRegex: /\bYandex\b/i,
  },
  {
    name: 'DuckDuckGo Browser',
    uaRegex: /\bDuckDuckGo\/([\d.]+)/i,
    brandRegex: /DuckDuckGo/i,
  },
  {
    name: 'Naver Whale',
    uaRegex: /\bWhale\/([\d.]+)/i,
    brandRegex: /\bWhale\b/i,
  },
  {
    name: 'Arc Browser',
    uaRegex: /\bArc\/([\d.]+)/i,
    brandRegex: /\bArc\b/i,
  },
  {
    name: 'Electron (Chromium)',
    uaRegex: /\bElectron\/([\d.]+)/i,
    brandRegex: /\bElectron\b/i,
  },
  {
    name: 'UC Browser',
    uaRegex: /\bUCBrowser\/([\d.]+)/i,
    brandRegex: /UC\s*Browser/i,
  },
  {
    name: 'QQ Browser',
    uaRegex: /\bQQBrowser\/([\d.]+)/i,
    brandRegex: /QQ\s*Browser/i,
  },
  {
    name: 'Headless Chrome / Chromium',
    uaRegex: /\bHeadlessChrome\/([\d.]+)/i,
    brandRegex: /HeadlessChrome/i,
  },
];

function isGreaseBrand(brand: string): boolean {
  return /not[\s_()/-]*a[\s_()/-]*brand/i.test(brand);
}

export async function detectBraveBrowserAsync(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as NavigatorWithBrowserHints;
  if (!nav.brave) return false;
  if (typeof nav.brave.isBrave !== 'function') return true;
  try {
    return Boolean(await nav.brave.isBrave());
  } catch {
    return true;
  }
}

export function evaluateBrowserCompatibility(options?: {
  forceBraveDetected?: boolean;
}): BrowserCompatibilityStatus {
  const detectedAtIso = new Date().toISOString();

  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      tier: 'chrome',
      allowed: true,
      requiresWarning: false,
      stopCode: 'OK_GOOGLE_CHROME',
      browserName: 'Google Chrome',
      browserVersion: null,
      chromiumVersion: null,
      engineName: 'Blink',
      reason: null,
      detectedBrands: [],
      userAgent: 'SSR',
      vendor: 'Google Inc.',
      platform: 'Desktop',
      hasWindowChrome: true,
      hasBraveApi: false,
      detectedAtIso,
      checks: [],
    };
  }

  const nav = navigator as NavigatorWithBrowserHints;
  const ua = navigator.userAgent || '';
  const vendor = navigator.vendor || '';
  const platform = nav.userAgentData?.platform || navigator.platform || 'Não informado';
  const rawBrands = Array.isArray(nav.userAgentData?.brands) ? nav.userAgentData.brands : [];
  const detectedBrands: BrowserBrandInfo[] = rawBrands.map((b) => ({
    brand: String(b.brand || ''),
    version: String(b.version || ''),
  }));
  const meaningfulBrands = detectedBrands.filter((b) => !isGreaseBrand(b.brand));

  const hasBraveApi = Boolean(options?.forceBraveDetected || nav.brave);
  const hasWindowChrome =
    'chrome' in window && typeof (window as { chrome?: unknown }).chrome === 'object';
  const isGeckoCss =
    typeof document !== 'undefined' &&
    Boolean(document.documentElement) &&
    'MozAppearance' in document.documentElement.style;

  const chromeUaMatch = ua.match(/\bChrome\/([\d.]+)/i);
  const chromiumUaMatch = ua.match(/\bChromium\/([\d.]+)/i);
  const chromiumVersion = chromeUaMatch?.[1] || chromiumUaMatch?.[1] || null;

  const hasGoogleChromeBrand = meaningfulBrands.some((b) =>
    /^Google Chrome$/i.test(b.brand.trim())
  );
  const googleChromeBrandEntry = meaningfulBrands.find((b) =>
    /^Google Chrome$/i.test(b.brand.trim())
  );
  const hasChromiumBrand = meaningfulBrands.some((b) => /^Chromium$/i.test(b.brand.trim()));
  const chromiumBrandEntry = meaningfulBrands.find((b) => /^Chromium$/i.test(b.brand.trim()));

  // 1. Check explicit non-Chromium engines / browsers first
  const firefoxMatch = ua.match(/\b(TorBrowser|Waterfox|LibreWolf|PaleMoon|SeaMonkey|Iceweasel|Basilisk|Firefox|FxiOS)\/([\d.]+)/i);
  const ieMatch = ua.match(/(?:MSIE\s+|Trident\/.*;\s*rv:)([\d.]+)/i);
  const goannaMatch = ua.match(/\bGoanna\/([\d.]+)/i);
  const criosMatch = ua.match(/\bCriOS\/([\d.]+)/i);
  const safariVersionMatch = ua.match(/\bVersion\/([\d.]+).*Safari\//i);
  const isStandaloneSafari =
    /\bSafari\//i.test(ua) &&
    !/\b(Chrome|Chromium|CriOS|Edg|EdgA|EdgiOS|OPR|Opera|Vivaldi|YaBrowser|SamsungBrowser|DuckDuckGo|Whale|HeadlessChrome)\b/i.test(
      ua
    );

  if (firefoxMatch || isGeckoCss || goannaMatch) {
    const rawName = firefoxMatch?.[1] || (goannaMatch ? 'Pale Moon (Goanna)' : 'Navegador Gecko');
    const prettyName =
      rawName === 'Firefox'
        ? 'Mozilla Firefox'
        : rawName === 'FxiOS'
        ? 'Mozilla Firefox (iOS WebKit)'
        : rawName;
    const ver = firefoxMatch?.[2] || goannaMatch?.[1] || null;
    const engineName = goannaMatch ? 'Trident / Goanna' : criosMatch || /FxiOS/i.test(ua) ? 'WebKit' : 'Gecko';

    return {
      tier: 'blocked',
      allowed: false,
      requiresWarning: false,
      stopCode: 'ERR_NON_CHROMIUM_GECKO_BLOCKED',
      browserName: prettyName,
      browserVersion: ver,
      chromiumVersion: null,
      engineName,
      reason: `Navegador não compatível detectado (${prettyName} · motor ${engineName}). Este portal exige exclusivamente o navegador Google Chrome ou, em modo de compatibilidade, navegadores baseados no motor Chromium.`,
      detectedBrands,
      userAgent: ua || 'Não informado',
      vendor: vendor || 'Não informado',
      platform,
      hasWindowChrome,
      hasBraveApi,
      detectedAtIso,
      checks: [
        {
          checkId: 'engine_gecko_blocked',
          label: 'Verificação do Motor de Renderização',
          status: 'failed',
          detectedValue: `${prettyName} (Motor ${engineName})`,
          expectedRule: 'Google Chrome (Blink) ou navegador baseado em Chromium',
          description:
            'Motores Gecko, Goanna ou derivados não baseados em Chromium são bloqueados por política de compatibilidade do sistema.',
        },
        {
          checkId: 'google_chrome_check',
          label: 'Assinatura Google Chrome / Chromium',
          status: 'failed',
          detectedValue: meaningfulBrands.map((b) => b.brand).join(', ') || 'Ausente',
          expectedRule: 'Marca Google Chrome ou núcleo Chromium ativo',
          description:
            'Nenhuma marca oficial do Google Chrome nem núcleo Chromium Blink válido foi encontrado neste navegador.',
        },
      ],
    };
  }

  if (ieMatch) {
    return {
      tier: 'blocked',
      allowed: false,
      requiresWarning: false,
      stopCode: 'ERR_NON_CHROMIUM_TRIDENT_BLOCKED',
      browserName: 'Internet Explorer',
      browserVersion: ieMatch[1] || null,
      chromiumVersion: null,
      engineName: 'Trident / Goanna',
      reason:
        'Internet Explorer (motor Trident) não é compatível. Utilize o Google Chrome para acessar o sistema.',
      detectedBrands,
      userAgent: ua || 'Não informado',
      vendor: vendor || 'Não informado',
      platform,
      hasWindowChrome,
      hasBraveApi,
      detectedAtIso,
      checks: [
        {
          checkId: 'engine_trident_blocked',
          label: 'Motor Legado Trident Bloqueado',
          status: 'failed',
          detectedValue: `Internet Explorer ${ieMatch[1] || ''}`.trim(),
          expectedRule: 'Google Chrome (Blink) ou navegador Chromium',
          description: 'O Internet Explorer não possui suporte ao ecossistema WazzimaGiygg Core.',
        },
      ],
    };
  }

  if (isStandaloneSafari || criosMatch) {
    const isCriOS = Boolean(criosMatch);
    const name = isCriOS ? 'Chrome iOS (Motor WebKit)' : 'Apple Safari';
    const ver = criosMatch?.[1] || safariVersionMatch?.[1] || null;
    return {
      tier: 'blocked',
      allowed: false,
      requiresWarning: false,
      stopCode: 'ERR_NON_CHROMIUM_WEBKIT_BLOCKED',
      browserName: name,
      browserVersion: ver,
      chromiumVersion: null,
      engineName: 'WebKit',
      reason: `${name} utiliza o motor WebKit nativo da Apple, não o motor Blink/Chromium. Este site permite exibição apenas no Google Chrome ou com aviso de compatibilidade em navegadores baseados em Chromium.`,
      detectedBrands,
      userAgent: ua || 'Não informado',
      vendor: vendor || 'Não informado',
      platform,
      hasWindowChrome,
      hasBraveApi,
      detectedAtIso,
      checks: [
        {
          checkId: 'engine_webkit_blocked',
          label: 'Motor WebKit Não-Chromium Bloqueado',
          status: 'failed',
          detectedValue: `${name}${ver ? ` ${ver}` : ''} (WebKit)`,
          expectedRule: 'Google Chrome (Blink) ou navegador Chromium Desktop',
          description:
            'Navegadores baseados exclusivamente no motor WebKit (como Apple Safari) não atendem aos requisitos do Chromium.',
        },
      ],
    };
  }

  // 2. Check Brave explicitly (Brave hides inside Chrome UA string)
  const hasBraveBrand = meaningfulBrands.some((b) => /\bBrave\b/i.test(b.brand));
  if (hasBraveApi || hasBraveBrand) {
    const braveBrand = meaningfulBrands.find((b) => /\bBrave\b/i.test(b.brand));
    return {
      tier: 'chromium-other',
      allowed: true,
      requiresWarning: true,
      stopCode: 'CHROMIUM_COMPAT_WARNING',
      browserName: 'Brave Browser',
      browserVersion: braveBrand?.version || chromiumVersion,
      chromiumVersion,
      engineName: 'Blink',
      reason:
        'Brave Browser (baseado em Chromium) detectado. O portal funciona em modo de compatibilidade, porém recursos específicos de fontes, área de transferência ou bloqueadores nativos podem divergir do Google Chrome oficial.',
      detectedBrands,
      userAgent: ua || 'Não informado',
      vendor: vendor || 'Não informado',
      platform,
      hasWindowChrome,
      hasBraveApi: true,
      detectedAtIso,
      checks: [
        {
          checkId: 'chromium_engine_verified',
          label: 'Núcleo Chromium / Blink Detectado',
          status: 'passed',
          detectedValue: `Chromium ${chromiumVersion || chromiumBrandEntry?.version || 'Ativo'}`,
          expectedRule: 'Núcleo Chromium / Blink presente',
          description: 'O navegador compartilha o motor Blink baseado em Chromium.',
        },
        {
          checkId: 'chromium_fork_brave',
          label: 'Derivado Chromium Detectado (Brave)',
          status: 'warning',
          detectedValue: 'Brave API (navigator.brave) / Brave Shields',
          expectedRule: 'Google Chrome oficial (sem aviso)',
          description:
            'O Brave aplica proteções e APIs próprias sobre o Chromium, exibindo o site sob Aviso de Compatibilidade.',
        },
      ],
    };
  }

  // 3. Check other known Chromium forks (Edge, Opera, Vivaldi, Samsung, Yandex, Electron, HeadlessChrome, etc.)
  for (const sig of CHROMIUM_FORK_SIGNATURES) {
    const uaMatched = ua.match(sig.uaRegex);
    const brandMatched = meaningfulBrands.find((b) => sig.brandRegex.test(b.brand));
    if (uaMatched || brandMatched) {
      const detectedVersion = uaMatched?.[1] || brandMatched?.version || chromiumVersion;
      return {
        tier: 'chromium-other',
        allowed: true,
        requiresWarning: true,
        stopCode: 'CHROMIUM_COMPAT_WARNING',
        browserName: sig.name,
        browserVersion: detectedVersion,
        chromiumVersion,
        engineName: 'Blink',
        reason: `${sig.name} (baseado em Chromium) detectado. O site é homologado prioritariamente para o Google Chrome; outros navegadores Chromium exigem confirmação do Aviso de Compatibilidade.`,
        detectedBrands,
        userAgent: ua || 'Não informado',
        vendor: vendor || 'Não informado',
        platform,
        hasWindowChrome,
        hasBraveApi,
        detectedAtIso,
        checks: [
          {
            checkId: 'chromium_engine_verified',
            label: 'Núcleo Chromium / Blink Detectado',
            status: 'passed',
            detectedValue: `Chromium ${chromiumVersion || chromiumBrandEntry?.version || 'Ativo'}`,
            expectedRule: 'Núcleo Chromium / Blink presente',
            description: 'Motor Chromium compatível para execução em modo assistido.',
          },
          {
            checkId: 'chromium_fork_detected',
            label: 'Navegador Chromium Alternativo',
            status: 'warning',
            detectedValue: `${sig.name}${detectedVersion ? ` v${detectedVersion}` : ''}`,
            expectedRule: 'Google Chrome oficial (homologado)',
            description:
              'Navegador não é o Google Chrome padrão; exibido mediante aceite do Aviso de Compatibilidade.',
          },
        ],
      };
    }
  }

  // 4. Pure open-source Chromium (has Chromium token/brand without Google Chrome brand)
  if (chromiumUaMatch || (hasChromiumBrand && !hasGoogleChromeBrand)) {
    return {
      tier: 'chromium-other',
      allowed: true,
      requiresWarning: true,
      stopCode: 'CHROMIUM_COMPAT_WARNING',
      browserName: 'Chromium (Open-Source)',
      browserVersion: chromiumUaMatch?.[1] || chromiumBrandEntry?.version || chromiumVersion,
      chromiumVersion: chromiumUaMatch?.[1] || chromiumBrandEntry?.version || chromiumVersion,
      engineName: 'Blink',
      reason:
        'Chromium (Open-Source) detectado sem a distribuição oficial Google Chrome. O portal é permitido sob Aviso de Compatibilidade.',
      detectedBrands,
      userAgent: ua || 'Não informado',
      vendor: vendor || 'Não informado',
      platform,
      hasWindowChrome,
      hasBraveApi,
      detectedAtIso,
      checks: [
        {
          checkId: 'chromium_engine_verified',
          label: 'Núcleo Chromium / Blink Detectado',
          status: 'passed',
          detectedValue: `Chromium ${chromiumUaMatch?.[1] || chromiumBrandEntry?.version || 'Ativo'}`,
          expectedRule: 'Núcleo Chromium / Blink presente',
          description: 'O motor Blink do projeto Chromium está ativo.',
        },
        {
          checkId: 'chromium_non_official_chrome',
          label: 'Distribuição Não-Oficial Google Chrome',
          status: 'warning',
          detectedValue: 'Chromium sem marca Google Chrome',
          expectedRule: 'Google Chrome oficial',
          description:
            'Exibido com Aviso de Compatibilidade porque codecs, perfil de assinatura e políticas diferem do Google Chrome.',
        },
      ],
    };
  }

  // 5. Genuine Google Chrome check
  const looksLikeGoogleChromeUa =
    Boolean(chromeUaMatch) &&
    (vendor === 'Google Inc.' || vendor === '' || hasWindowChrome || hasGoogleChromeBrand);

  if (hasGoogleChromeBrand || looksLikeGoogleChromeUa) {
    const version = googleChromeBrandEntry?.version || chromeUaMatch?.[1] || null;
    return {
      tier: 'chrome',
      allowed: true,
      requiresWarning: false,
      stopCode: 'OK_GOOGLE_CHROME',
      browserName: 'Google Chrome',
      browserVersion: version,
      chromiumVersion: version,
      engineName: 'Blink',
      reason: null,
      detectedBrands,
      userAgent: ua || 'Não informado',
      vendor: vendor || 'Google Inc.',
      platform,
      hasWindowChrome,
      hasBraveApi,
      detectedAtIso,
      checks: [
        {
          checkId: 'google_chrome_verified',
          label: 'Google Chrome Oficial Verificado',
          status: 'passed',
          detectedValue: `Google Chrome ${version || ''}`.trim(),
          expectedRule: 'Google Chrome oficial (Blink)',
          description: 'Navegador homologado detectado; acesso direto liberado sem restrições.',
        },
      ],
    };
  }

  // 6. Fallback: Unknown / Unrecognized non-Chromium browser -> Block display
  return {
    tier: 'blocked',
    allowed: false,
    requiresWarning: false,
    stopCode: 'ERR_UNKNOWN_NON_CHROMIUM_BROWSER',
    browserName: 'Navegador Não Reconhecido / Não-Chromium',
    browserVersion: null,
    chromiumVersion: null,
    engineName: 'Desconhecido',
    reason:
      'Não foi possível confirmar o Google Chrome nem o motor Chromium neste navegador. A exibição do site é permitida somente no Google Chrome ou sob aviso de compatibilidade em navegadores baseados em Chromium.',
    detectedBrands,
    userAgent: ua || 'Não informado',
    vendor: vendor || 'Não informado',
    platform,
    hasWindowChrome,
    hasBraveApi,
    detectedAtIso,
    checks: [
      {
        checkId: 'unknown_browser_blocked',
        label: 'Verificação de Compatibilidade Chromium',
        status: 'failed',
        detectedValue: ua || 'User-Agent ausente',
        expectedRule: 'Google Chrome ou derivado Chromium identificável',
        description:
          'O cliente não apresentou assinatura válida do Google Chrome nem do motor Chromium.',
      },
    ],
  };
}
