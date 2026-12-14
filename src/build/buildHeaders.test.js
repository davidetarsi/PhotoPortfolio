import { describe, it, expect } from 'vitest';
import { buildHeaders } from './buildHeaders.js';

const CONFIG = {
  vars: { R2_PUBLIC_URL: 'https://pub-aaa.r2.dev' },
  env: { staging: { vars: { R2_PUBLIC_URL: 'https://pub-bbb.r2.dev' } } },
};

describe('buildHeaders', () => {
  it('autorizza entrambe le origini R2 in img-src e connect-src', () => {
    const h = buildHeaders(CONFIG);
    expect(h).toContain('https://pub-aaa.r2.dev');
    expect(h).toContain('https://pub-bbb.r2.dev');
    const csp = h.split('\n').find(r => r.includes('Content-Security-Policy'));
    expect(csp).toMatch(/img-src[^;]*pub-aaa/);
    expect(csp).toMatch(/connect-src[^;]*pub-bbb/);
  });

  it('non ripete l origine quando prod e staging coincidono', () => {
    const h = buildHeaders({
      vars: { R2_PUBLIC_URL: 'https://pub-aaa.r2.dev' },
      env: { staging: { vars: { R2_PUBLIC_URL: 'https://pub-aaa.r2.dev' } } },
    });
    const csp = h.split('\n').find(r => r.includes('Content-Security-Policy'));
    expect(csp.match(/pub-aaa\.r2\.dev/g)).toHaveLength(2); // una in img-src, una in connect-src
  });

  it('mantiene le direttive di irrigidimento', () => {
    const h = buildHeaders(CONFIG);
    expect(h).toContain("frame-ancestors 'self'");
    expect(h).toContain('X-Frame-Options: SAMEORIGIN');
    for (const path of ['/admin', '/admin/', '/admin.html', '/admin/*']) {
      expect(h).toContain(
        `${path}\n  Content-Security-Policy: frame-ancestors 'none'\n  ! X-Frame-Options\n  X-Frame-Options: DENY`,
      );
    }
    expect(h).toContain("object-src 'none'");
    expect(h).toContain('X-Content-Type-Options: nosniff');
    expect(h).toContain('Strict-Transport-Security');
  });

  it('con i font del sito abilita Turnstile se presente solo in staging', () => {
    const h = buildHeaders({
      ...CONFIG,
      env: { staging: { vars: { ...CONFIG.env.staging.vars, TURNSTILE_SITEKEY: 'stage-key' } } },
    });
    const csp = h.split('\n').find(r => r.includes('Content-Security-Policy'));
    expect(csp).toContain("font-src 'self';");
    expect(csp).toMatch(/script-src[^;]*challenges\.cloudflare\.com/);
  });

  it('rifiuta origini che potrebbero iniettare direttive CSP', () => {
    expect(() => buildHeaders({ vars: { R2_PUBLIC_URL: 'https://photo.example; script-src *' } })).toThrow(
      /origin/i,
    );
  });

  it('isola il contesto di navigazione e tiene la dashboard fuori dai motori di ricerca', () => {
    const h = buildHeaders(CONFIG);
    const global = h.split('\n\n')[0];
    expect(global).toContain('Cross-Origin-Opener-Policy: same-origin');
    expect(global).toContain('Cross-Origin-Resource-Policy: same-site');
    expect(global).not.toContain('X-Robots-Tag');
    for (const path of ['/admin', '/admin/', '/admin.html', '/admin/*']) {
      expect(h).toContain(
        `${path}\n  Content-Security-Policy: frame-ancestors 'none'\n  ! X-Frame-Options\n  X-Frame-Options: DENY\n  X-Robots-Tag: noindex`,
      );
    }
  });

  it('con i font serviti dal sito non autorizza nessuna origine Google', () => {
    const csp = buildHeaders(CONFIG, { googleFonts: false })
      .split('\n')
      .find(r => r.includes('Content-Security-Policy'));
    expect(csp).toContain("style-src 'self';");
    expect(csp).toContain("font-src 'self';");
    expect(csp).not.toContain('fonts.googleapis.com');
    expect(csp).not.toContain('fonts.gstatic.com');
  });

  it('con Google Fonts autorizza solo le due origini di Google', () => {
    const csp = buildHeaders(CONFIG, { googleFonts: true })
      .split('\n')
      .find(r => r.includes('Content-Security-Policy'));
    expect(csp).toContain("style-src 'self' https://fonts.googleapis.com");
    expect(csp).toContain("font-src 'self' https://fonts.gstatic.com");
  });

  it('permette WebAssembly (encoder WebP di Safari) ma non eval', () => {
    const csp = buildHeaders(CONFIG)
      .split('\n')
      .find(r => r.includes('Content-Security-Policy'));
    expect(csp).toMatch(/script-src[^;]*'wasm-unsafe-eval'/);
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it('con Turnstile configurato autorizza il suo script, la sua connessione e il suo iframe', () => {
    const h = buildHeaders({ ...CONFIG, vars: { ...CONFIG.vars, TURNSTILE_SITEKEY: '0x4AAA' } });
    const csp = h.split('\n').find(r => r.includes('Content-Security-Policy'));
    expect(csp).toMatch(/script-src[^;]*challenges\.cloudflare\.com/);
    expect(csp).toMatch(/connect-src[^;]*challenges\.cloudflare\.com/);
    expect(csp).toMatch(/frame-src[^;]*challenges\.cloudflare\.com/);
  });

  it('con Turnstile la dashboard può ancora mostrare il sito nella sua anteprima (frame-src self)', () => {
    // frame-src sostituisce default-src per gli iframe: senza 'self' l'anteprima della
    // dashboard (il sito in un iframe) resta bianca appena Turnstile è acceso.
    const h = buildHeaders({ ...CONFIG, vars: { ...CONFIG.vars, TURNSTILE_SITEKEY: '0x4AAA' } });
    const csp = h.split('\n').find(r => r.includes('Content-Security-Policy'));
    expect(csp).toMatch(/frame-src 'self' https:\/\/challenges\.cloudflare\.com/);
  });

  it('senza Turnstile non nomina challenges.cloudflare.com', () => {
    // Autorizzare un dominio che non si usa allarga la policy senza
    // motivo: chi tiene Turnstile spento non deve pagarne il prezzo.
    const h = buildHeaders(CONFIG);
    expect(h).not.toContain('challenges.cloudflare.com');
    expect(h).not.toContain('frame-src');
  });

  it('funziona anche senza blocco staging', () => {
    const h = buildHeaders({ vars: { R2_PUBLIC_URL: 'https://pub-aaa.r2.dev' } });
    expect(h).toContain('https://pub-aaa.r2.dev');
  });

  it('fallisce con messaggio parlante se manca R2_PUBLIC_URL', () => {
    expect(() => buildHeaders({ vars: {} })).toThrow(/R2_PUBLIC_URL/);
  });

  it('rifiuta un segnaposto non sostituito', () => {
    expect(() => buildHeaders({ vars: { R2_PUBLIC_URL: 'https://pub-xxxxxxxx.r2.dev' } })).toThrow(
      /placeholder/,
    );
  });

  it('con allowPlaceholders accetta il segnaposto, per verificare che il template compili', () => {
    const h = buildHeaders(
      { vars: { R2_PUBLIC_URL: 'https://pub-xxxxxxxx.r2.dev' } },
      { allowPlaceholders: true },
    );
    expect(h).toContain('Content-Security-Policy');
  });

  it('apre la CSP a Cloudflare Web Analytics solo quando è accesa', () => {
    const csp = headers => headers.split('\n').find(r => r.includes('Content-Security-Policy'));
    const spenta = csp(buildHeaders(CONFIG));
    expect(spenta).not.toContain('cloudflareinsights.com');
    const accesa = csp(buildHeaders(CONFIG, { cloudflareAnalytics: true }));
    expect(accesa).toMatch(/script-src[^;]* https:\/\/static\.cloudflareinsights\.com/);
    expect(accesa).toMatch(/connect-src[^;]* https:\/\/cloudflareinsights\.com/);
    expect(accesa).not.toMatch(/img-src[^;]*cloudflareinsights/);
  });
});
