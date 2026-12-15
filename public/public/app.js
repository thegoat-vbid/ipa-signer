/*
 * IPA Signer client — zero dependencies, uses Fetch + XHR progress.
 */

import { parseIpaInfo } from './ipa-info.js';
import { t, detectInitialLanguage, applyLanguage } from './i18n.js';

let renderQrSvg = null;
try {
  ({ renderQrSvg } = await import('./qr.js'));
} catch {
  renderQrSvg = null;
}

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const MB = 1024 * 1024;
const BUNDLE_RE = /^[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

const form = $('#sign-form');
const signBtn = $('#sign-btn');
const resetBtn = $('#reset-btn');
const readiness = $('#readiness');
const progressArea = $('#progress-area');
const progressFill = $('#progress-fill');
const progressLabel = $('#progress-label');
const errorBox = $('#error-box');
const resultBox = $('#result-box');
const ipaFacts = $('#ipa-facts');
const pwInput = $('#p12-password');
const togglePw = $('#toggle-pw');
const customBundleWrap = $('#custom-bundle-wrap');
const customBundleInput = $('#custom-bundle');
const bundleError = $('#bundle-error');
const langSelect = $('#lang-select');
const qrBox = $('#qr-box');
const qrCode = $('#qr-code');

const state = {
  config: {
    brand: 'IPA Signer',
    turnstileSiteKey: '',
    licenseRequired: false,
    maxIpaMB: 500,
    maxDylibMB: 50,
    signedTtlMinutes: 60,
    storeUrl: '',
    storeNote: '',
    contactEmail: '',
  },
  sessionId: null,
  sessionPromise: null,
  files: { ipa: null, p12: null, profile: null, dylib: null },
  uploaded: { ipa: false, p12: false, profile: false, dylib: false },
  ipaMeta: null,
  turnstileToken: '',
  turnstileWidgetId: null,
  submitting: false,
  lastResult: null,
  lastError: null,
};

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes >= MB) return `${(bytes / MB).toFixed(bytes >= 100 * MB ? 0 : 1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function formatClock(ms) {
  try {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return new Date(ms).toISOString().slice(11, 16);
  }
}

function getTemplateVars() {
  return {
    max: state.config.maxIpaMB,
    maxDylib: state.config.maxDylibMB,
    ttl: state.config.signedTtlMinutes,
  };
}

function showError(msg) {
  state.lastError = msg || '';
  if (!msg) {
    errorBox.hidden = true;
    errorBox.textContent = '';
    return;
  }
  errorBox.textContent = msg;
  errorBox.hidden = false;
}

function setProgress(pct, label) {
  progressArea.hidden = false;
  progressFill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  progressLabel.textContent = label || '';
}

function hideProgress() {
  progressArea.hidden = true;
  progressFill.style.width = '0%';
  progressLabel.textContent = '';
}

function clearQr() {
  if (qrCode) qrCode.replaceChildren();
  if (qrBox) qrBox.hidden = true;
}

function renderInstallQr(url) {
  clearQr();
  if (!qrBox || !qrCode || !url || typeof renderQrSvg !== 'function') return;
  try {
    const svg = renderQrSvg(url);
    if (svg) {
      qrCode.appendChild(svg);
      qrBox.hidden = false;
    }
  } catch {
    clearQr();
  }
}

function customBundleValid() {
  const mode = form.querySelector('input[name="bundleMode"]:checked')?.value || 'keep';
  if (mode !== 'custom') return true;
  return BUNDLE_RE.test(customBundleInput.value.trim());
}

function refreshReadiness() {
  const missing = [];
  if (!state.files.ipa) missing.push(t('nounIpa'));
  if (!state.files.p12) missing.push(t('nounP12'));
  if (!state.files.profile) missing.push(t('nounProfile'));
  if (!customBundleValid()) missing.push(t('nounBundle'));
  if (state.config.licenseRequired && !$('#license-key').value.trim()) missing.push(t('nounLicense'));
  if (state.config.turnstileSiteKey && !state.turnstileToken) missing.push(t('nounVerify'));

  const hasAnyFile = !!(state.files.ipa || state.files.p12 || state.files.profile || state.files.dylib);
  resetBtn.hidden = !hasAnyFile && !state.sessionId && resultBox.hidden;

  signBtn.disabled = state.submitting || missing.length > 0;
  signBtn.textContent = state.submitting ? t('signingBtn') : t('signBtn');

  if (state.submitting) return;
  if (!missing.length) {
    readiness.textContent = t('readyToSign');
    return;
  }
  if (!state.files.ipa && !state.files.p12 && !state.files.profile) {
    readiness.textContent = t('addFilesPrompt');
    return;
  }
  if (missing.length === 1 && missing[0] === t('nounVerify')) {
    readiness.textContent = t('waitingVerify');
    return;
  }
  readiness.textContent = t('stillNeeded', { items: missing.join(', ') });
}

function refreshLanguageUI() {
  applyLanguage(langSelect ? langSelect.value : detectInitialLanguage(), getTemplateVars());
  if (state.lastError) errorBox.textContent = state.lastError;
  if (state.lastResult) {
    $('#result-expiry').textContent = t('expiresAt', { time: formatClock(state.lastResult.expiresAt) });
  }
  refreshReadiness();
}

/* ---------- session & uploads ---------- */

async function ensureSession() {
  if (state.sessionId) return state.sessionId;
  if (state.sessionPromise) return state.sessionPromise;
  state.sessionPromise = (async () => {
    setProgress(5, t('startingSession'));
    const r = await fetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ turnstile: state.turnstileToken || '' }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.session) {
      throw new Error(data.error || 'Could not start a signing session.');
    }
    state.sessionId = data.session;
    return state.sessionId;
  })();
  try {
    return await state.sessionPromise;
  } finally {
    state.sessionPromise = null;
  }
}

function putFileWithProgress(sessionId, kind, file, onPct) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', `/api/session/${encodeURIComponent(sessionId)}/${encodeURIComponent(kind)}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0 && typeof onPct === 'function') {
        onPct(Math.round((ev.loaded / ev.total) * 100));
      }
    };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText || '{}'); } catch { /* ignore */ }
      if (xhr.status >= 200 && xhr.status < 300 && data.ok) resolve(data);
      else reject(new Error(data.error || `Upload failed (${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error('Network error while uploading file.'));
    xhr.send(file);
  });
}

async function ensureAllUploads(sessionId) {
  const order = ['ipa', 'p12', 'profile', 'dylib'].filter((k) => state.files[k] && !state.uploaded[k]);
  for (let i = 0; i < order.length; i++) {
    const kind = order[i];
    const file = state.files[kind];
    const nounMap = {
      ipa: t('nounIpa'),
      p12: t('nounP12'),
      profile: t('nounProfile'),
      dylib: t('nounDylib'),
    };
    await putFileWithProgress(sessionId, kind, file, (pct) => {
      const overall = Math.round(((i + pct / 100) / Math.max(1, order.length)) * 75) + 10;
      setProgress(overall, t('uploadingKind', { kind: nounMap[kind] || kind }));
    });
    state.uploaded[kind] = true;
  }
}

/* ---------- file slots ---------- */

function setSlotStatus(slot, text, isError = false) {
  const box = slot.querySelector('.slot-status');
  if (!box) return;
  if (!text) {
    box.hidden = true;
    box.textContent = '';
    box.classList.remove('is-error');
    return;
  }
  box.textContent = text;
  box.classList.toggle('is-error', isError);
  box.hidden = false;
}

async function handleFileChosen(kind, file) {
  showError('');
  resultBox.hidden = true;
  clearQr();
  state.lastResult = null;

  const slot = $(`.slot[data-kind="${kind}"]`);
  if (!slot) return;

  if (!file) {
    state.files[kind] = null;
    state.uploaded[kind] = false;
    slot.classList.remove('has-file');
    setSlotStatus(slot, '');
    if (kind === 'ipa') {
      state.ipaMeta = null;
      ipaFacts.hidden = true;
    }
    refreshReadiness();
    return;
  }

  const maxMB = kind === 'ipa' ? state.config.maxIpaMB : kind === 'dylib' ? state.config.maxDylibMB : 5;
  if (file.size <= 0) {
    setSlotStatus(slot, 'File is empty.', true);
    refreshReadiness();
    return;
  }
  if (file.size > maxMB * MB) {
    setSlotStatus(slot, `Exceeds ${maxMB} MB limit.`, true);
    refreshReadiness();
    return;
  }

  state.files[kind] = file;
  state.uploaded[kind] = false;
  slot.classList.add('has-file');
  setSlotStatus(slot, `${file.name} (${formatBytes(file.size)})`, false);

  if (kind === 'ipa') {
    try {
      const info = await parseIpaInfo({
        size: file.size,
        read: async (start, end) => new Uint8Array(await file.slice(start, end).arrayBuffer()),
      });
      state.ipaMeta = info;
      $('#fact-name').textContent = info.name || '—';
      $('#fact-version').textContent = info.version || '—';
      $('#fact-bundle').textContent = info.bundleId || '—';
      $('#fact-size').textContent = formatBytes(file.size);
      ipaFacts.hidden = false;
    } catch {
      state.ipaMeta = null;
      ipaFacts.hidden = true;
    }
  }

  refreshReadiness();
}

for (const slot of $$('.slot')) {
  const kind = slot.dataset.kind;
  const input = slot.querySelector('input[type="file"]');
  const btn = slot.querySelector('.slot-btn');
  btn.addEventListener('click', () => input.click());
  slot.addEventListener('click', (e) => {
    if (e.target !== btn && e.target !== input) input.click();
  });
  input.addEventListener('change', () => {
    const f = input.files && input.files[0];
    if (f) handleFileChosen(kind, f);
  });
  slot.addEventListener('dragover', (e) => {
    e.preventDefault();
    slot.classList.add('is-drag');
  });
  slot.addEventListener('dragleave', () => slot.classList.remove('is-drag'));
  slot.addEventListener('drop', (e) => {
    e.preventDefault();
    slot.classList.remove('is-drag');
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) {
      input.value = '';
      handleFileChosen(kind, f);
    }
  });
}

/* ---------- controls & form ---------- */

togglePw.addEventListener('click', () => {
  const show = pwInput.type === 'password';
  pwInput.type = show ? 'text' : 'password';
  togglePw.setAttribute('aria-pressed', String(show));
  togglePw.textContent = show ? t('hide') : t('show');
});

for (const radio of $$('input[name="bundleMode"]')) {
  radio.addEventListener('change', () => {
    const isCustom = form.querySelector('input[name="bundleMode"]:checked')?.value === 'custom';
    customBundleWrap.hidden = !isCustom;
    if (!isCustom) {
      bundleError.hidden = true;
      customBundleInput.value = '';
    }
    refreshReadiness();
  });
}

customBundleInput.addEventListener('input', () => {
  const valid = customBundleValid();
  bundleError.hidden = valid || !customBundleInput.value.trim();
  refreshReadiness();
});

$('#license-key').addEventListener('input', refreshReadiness);

async function resetSession(keepFiles = false) {
  const oldId = state.sessionId;
  state.sessionId = null;
  state.sessionPromise = null;
  if (!keepFiles) {
    for (const kind of ['ipa', 'p12', 'profile', 'dylib']) {
      state.files[kind] = null;
      state.uploaded[kind] = false;
      const slot = $(`.slot[data-kind="${kind}"]`);
      const input = slot?.querySelector('input[type="file"]');
      if (input) input.value = '';
      slot?.classList.remove('has-file');
      if (slot) setSlotStatus(slot, '');
    }
    state.ipaMeta = null;
    ipaFacts.hidden = true;
    pwInput.value = '';
    customBundleInput.value = '';
    bundleError.hidden = true;
  } else {
    state.uploaded = { ipa: false, p12: false, profile: false, dylib: false };
  }
  resultBox.hidden = true;
  clearQr();
  state.lastResult = null;
  hideProgress();
  if (oldId) {
    fetch(`/api/session/${encodeURIComponent(oldId)}`, { method: 'DELETE' }).catch(() => {});
  }
  refreshReadiness();
}

resetBtn.addEventListener('click', () => {
  showError('');
  resetSession(false);
});

$('#sign-another').addEventListener('click', () => {
  showError('');
  resetSession(false);
});

$('#copy-link').addEventListener('click', async () => {
  const href = $('#install-link').href;
  if (!href || href === '#') return;
  const copyBtn = $('#copy-link');
  try {
    await navigator.clipboard.writeText(href);
    copyBtn.textContent = t('linkCopied');
    setTimeout(() => { copyBtn.textContent = t('copyInstall'); }, 2000);
  } catch {
    showError(t('copyFailed'));
  }
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (state.submitting) return;
  showError('');
  resultBox.hidden = true;
  clearQr();
  state.lastResult = null;

  if (!customBundleValid()) {
    bundleError.hidden = false;
    customBundleInput.focus();
    return;
  }

  state.submitting = true;
  refreshReadiness();

  try {
    const sessionId = await ensureSession();
    await ensureAllUploads(sessionId);
    setProgress(90, t('signingProgress'));

    const mode = form.querySelector('input[name="bundleMode"]:checked')?.value || 'keep';
    const payload = {
      session: sessionId,
      password: pwInput.value,
      bundleId: mode === 'custom' ? customBundleInput.value.trim() : '',
      licenseKey: $('#license-key').value.trim(),
    };

    const r = await fetch('/api/sign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (!data.sessionKept) {
        state.sessionId = null;
        state.uploaded = { ipa: false, p12: false, profile: false, dylib: false };
      } else {
        state.uploaded = { ipa: true, p12: true, profile: true, dylib: !!state.files.dylib };
      }
      throw new Error(data.error || 'Signing failed.');
    }

    state.sessionId = null;
    state.uploaded = { ipa: false, p12: false, profile: false, dylib: false };
    state.lastResult = data;
    setProgress(100, t('resultTitle'));

    $('#result-meta').textContent = `${data.name} (${data.version}) · ${formatBytes(data.size)}`;
    $('#install-link').href = data.installUrl;
    $('#download-link').href = data.downloadUrl;
    $('#result-expiry').textContent = t('expiresAt', { time: formatClock(data.expiresAt) });
    renderInstallQr(data.installUrl);
    resultBox.hidden = false;
    loadStats();
  } catch (err) {
    showError(err && err.message ? err.message : 'Something went wrong.');
    hideProgress();
  } finally {
    state.submitting = false;
    refreshReadiness();
  }
});

/* ---------- FAQ, report, stats, config ---------- */

for (const btn of $$('.faq-item dt button')) {
  btn.addEventListener('click', () => {
    const expanded = btn.getAttribute('aria-expanded') === 'true';
    btn.setAttribute('aria-expanded', String(!expanded));
    const dd = btn.closest('.faq-item').querySelector('dd');
    dd.hidden = expanded;
  });
}

const dialog = $('#report-dialog');
$('#open-report').addEventListener('click', () => {
  $('#report-error').hidden = true;
  $('#report-form').reset();
  if (typeof dialog.showModal === 'function') dialog.showModal();
});
$('#cancel-report').addEventListener('click', () => dialog.close());
$('#report-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const errEl = $('#report-error');
  errEl.hidden = true;
  const msg = $('#report-msg').value.trim();
  const email = $('#report-email').value.trim();
  const website = dialog.querySelector('input[name="website"]').value;
  try {
    const r = await fetch('/api/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: msg,
        email,
        website,
        details: `${navigator.userAgent} @ ${new Date().toISOString()}`,
      }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Could not send report.');
    dialog.close();
    showError(t('reportSent'));
  } catch (err) {
    errEl.textContent = err && err.message ? err.message : 'Could not send report.';
    errEl.hidden = false;
  }
});

async function loadStats() {
  try {
    const r = await fetch('/api/stats');
    if (!r.ok) return;
    const data = await r.json();
    if (Number.isFinite(data.signed) && data.signed > 0) {
      $('#counter-num').textContent = data.signed.toLocaleString();
      $('#counter').hidden = false;
    }
  } catch { /* ignore */ }
}

async function loadConfig() {
  try {
    const r = await fetch('/api/config');
    if (!r.ok) return;
    const cfg = await r.json();
    state.config = { ...state.config, ...cfg };
    if (cfg.storeUrl) {
      const certLink = $('#cert-link');
      certLink.href = cfg.storeUrl;
      certLink.hidden = false;
    }
    if (cfg.licenseRequired) {
      $('#license-field').hidden = false;
      if (cfg.storeNote) $('#license-hint').textContent = cfg.storeNote;
    }
    if (cfg.turnstileSiteKey) {
      $('#captcha-wrap').hidden = false;
      window.onTurnstileLoad = () => {
        if (window.turnstile && state.turnstileWidgetId === null) {
          state.turnstileWidgetId = window.turnstile.render('#turnstile-box', {
            sitekey: cfg.turnstileSiteKey,
            callback: (token) => { state.turnstileToken = token; refreshReadiness(); },
            'expired-callback': () => { state.turnstileToken = ''; refreshReadiness(); },
            'error-callback': () => { state.turnstileToken = ''; refreshReadiness(); },
          });
        }
      };
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstileLoad&render=explicit';
      s.async = true;
      document.head.appendChild(s);
    }
  } catch { /* ignore */ }
}

if (langSelect) {
  langSelect.value = detectInitialLanguage();
  langSelect.addEventListener('change', refreshLanguageUI);
}

refreshLanguageUI();
loadConfig();
loadStats();
