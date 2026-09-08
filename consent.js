/*
 * consent.js — single source of truth for analytics consent + Google Analytics on crowley.nl
 *
 * Loads Google Analytics 4 ONLY after an explicit opt-in (GDPR / Dutch cookie law).
 * Nothing is sent to Google unless the visitor accepts. The choice is remembered in
 * localStorage; the footer "Cookie settings" link reopens the banner for a change of mind.
 *
 * Self-contained and idempotent: injects its own styles, the consent banner, and a footer
 * settings link on any page that lacks them, then wires everything up. Include once per page:
 *
 *     <script src="/consent.js" defer></script>
 *
 * Colours use the homepage's brand variables with hard hex fallbacks, so the banner looks
 * identical on pages that load strategic-cobalt.css (which does not define --ll-* tokens).
 */
(function () {
  'use strict';

  var GA_ID = 'G-L2959P5BYP';
  var KEY = 'crowley-consent';

  var CSS = [
    '.cookie-consent{position:fixed;bottom:0;left:0;right:0;z-index:1000;background:var(--ll-ivory,#ECE7DC);border-top:1px solid var(--ll-navy,#161412);padding:16px 24px;box-shadow:0 -2px 16px rgba(22,20,18,0.12)}',
    '.cookie-consent[hidden]{display:none}',
    '.cookie-consent-inner{max-width:1280px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:24px;flex-wrap:wrap}',
    ".cookie-consent-text{font-family:'Fira Sans',-apple-system,BlinkMacSystemFont,sans-serif;font-size:0.9rem;line-height:1.5;color:var(--ll-navy,#161412);margin:0}",
    ".cookie-consent-eyebrow{display:inline-block;font-family:'Fira Mono',ui-monospace,monospace;font-size:0.68rem;letter-spacing:0.2em;text-transform:uppercase;color:var(--ll-navy,#161412);margin-right:10px}",
    '.cookie-consent-link{color:var(--ll-navy,#161412);text-decoration:underline;text-underline-offset:2px;white-space:nowrap}',
    '.cookie-consent-link:hover{color:var(--ll-teal-deep,#B87F1D)}',
    '.cookie-consent-actions{display:flex;gap:12px;flex-shrink:0}',
    ".cookie-consent button{font-family:'Fira Mono',ui-monospace,monospace;font-size:0.72rem;font-weight:400;letter-spacing:0.18em;text-transform:uppercase;padding:12px 22px;border:1px solid var(--ll-navy,#161412);border-radius:0;cursor:pointer;transition:background 0.2s ease,color 0.2s ease}",
    '#cookie-accept{background:var(--ll-navy,#161412);color:var(--ll-ivory,#ECE7DC)}',
    '#cookie-accept:hover{background:var(--ll-teal-deep,#B87F1D);border-color:var(--ll-teal-deep,#B87F1D)}',
    '#cookie-decline{background:transparent;color:var(--ll-navy,#161412)}',
    '#cookie-decline:hover{background:var(--ll-navy,#161412);color:var(--ll-ivory,#ECE7DC)}',
    '.cookie-settings-link{background:none;border:none;padding:0;font:inherit;color:inherit;text-decoration:underline;text-underline-offset:3px;cursor:pointer}',
    '@media (max-width:640px){.cookie-consent-actions{width:100%}.cookie-consent button{flex:1}}'
  ].join('');

  var BANNER_HTML =
    '<div id="cookie-consent" class="cookie-consent" role="region" aria-label="Analytics consent" hidden>' +
      '<div class="cookie-consent-inner">' +
        '<p class="cookie-consent-text">' +
          '<span class="cookie-consent-eyebrow">Analytics</span>' +
          'This site can use Google Analytics to see which work resonates. It loads only if you accept. ' +
          '<a href="/privacy/" class="cookie-consent-link" target="_blank" rel="noopener noreferrer">Privacy &amp; cookies</a>' +
        '</p>' +
        '<div class="cookie-consent-actions">' +
          '<button type="button" id="cookie-accept">Accept</button>' +
          '<button type="button" id="cookie-decline">Decline</button>' +
        '</div>' +
      '</div>' +
    '</div>';

  function init() {
    var gaLoaded = false;

    function loadGA() {
      if (gaLoaded) return;
      gaLoaded = true;
      var s = document.createElement('script');
      s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
      document.head.appendChild(s);
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('js', new Date());
      window.gtag('config', GA_ID);
    }

    function setChoice(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
    function getChoice() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }

    // --- Inject styles once ---
    if (!document.getElementById('cookie-consent-style')) {
      var style = document.createElement('style');
      style.id = 'cookie-consent-style';
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    // --- Ensure the banner exists ---
    var banner = document.getElementById('cookie-consent');
    if (!banner) {
      document.body.insertAdjacentHTML('beforeend', BANNER_HTML);
      banner = document.getElementById('cookie-consent');
    }

    function hide() { if (banner) banner.hidden = true; }
    function show() { if (banner) banner.hidden = false; }

    // --- Ensure a "Cookie settings" link exists (wire the homepage's, or inject one into the footer) ---
    var settingsBtn = document.getElementById('cookie-settings');
    if (!settingsBtn) {
      var footerTarget = document.querySelector('footer p') || document.querySelector('footer');
      if (footerTarget) {
        settingsBtn = document.createElement('button');
        settingsBtn.type = 'button';
        settingsBtn.id = 'cookie-settings';
        settingsBtn.className = 'cookie-settings-link';
        settingsBtn.textContent = 'Cookie settings';
        footerTarget.appendChild(document.createTextNode(' '));
        footerTarget.appendChild(settingsBtn);
      }
    }

    // --- Wire controls ---
    var acceptBtn = document.getElementById('cookie-accept');
    var declineBtn = document.getElementById('cookie-decline');
    if (acceptBtn) acceptBtn.addEventListener('click', function () { setChoice('granted'); hide(); loadGA(); });
    if (declineBtn) declineBtn.addEventListener('click', function () { setChoice('denied'); hide(); });
    if (settingsBtn) settingsBtn.addEventListener('click', show);

    // Booking-click conversion — listener only attached where the CTA exists (homepage).
    // Reports only once GA is loaded (consent given).
    var cta = document.getElementById('contact-cta');
    if (cta) cta.addEventListener('click', function () {
      if (typeof window.gtag === 'function') {
        window.gtag('event', 'book_call_click', { event_category: 'engagement', event_label: 'contact_cta_cal_eu' });
      }
    });

    // --- Apply remembered choice ---
    var choice = getChoice();
    if (choice === 'granted') loadGA();
    else if (choice !== 'denied') show();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
