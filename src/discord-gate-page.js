import { discordGateBody } from './mascot.js';
import { translate, normalizeLanguage } from './i18n.js';

const body = document.getElementById('gate-body');
const closeButton = document.getElementById('gate-close');
const hosted = !!(window.chrome && window.chrome.webview);
const invitePattern = /^https:\/\/(discord\.gg|discord\.com|www\.discord\.com|discordapp\.com)\//i;
const defaultInvite = 'https://discord.gg/J4mpNpfyCP';
let language = 'en';
let inviteUrl = defaultInvite;
let renderedKey = '';
let busy = false;
let dismissing = false;
try { language = normalizeLanguage(localStorage.getItem('avalon-language')); } catch { }

function applyShellLabels() {
  const label = translate('Закрыть', language);
  closeButton.title = label;
  closeButton.setAttribute('aria-label', label);
  document.documentElement.lang = language;
}

function render(force = false) {
  applyShellLabels();
  const key = language + '\n' + inviteUrl;
  if (!force && key === renderedKey) return;
  renderedKey = key;
  body.innerHTML = discordGateBody(inviteUrl, language);
  if (busy) setBusy(true);
}

function setBusy(next) {
  busy = next;
  body.classList.toggle('busy', busy);
  for (const button of body.querySelectorAll('button, a')) button.disabled = busy;
  body.style.pointerEvents = busy ? 'none' : '';
}

function hideGate() {
  if (hosted) {
    try { window.chrome.webview.postMessage('hide'); } catch { }
    return;
  }
  document.documentElement.classList.add('gate-hidden');
}

async function loadLanguage() {
  try {
    const response = await fetch('/api/client/state');
    if (!response.ok) return;
    const state = await response.json();
    if (state && state.language) language = normalizeLanguage(state.language, language);
  } catch { }
}

async function loadInvite() {
  try {
    const response = await fetch('/api/discord');
    if (!response.ok) return;
    const data = await response.json();
    if (data && typeof data.url === 'string' && invitePattern.test(data.url)) inviteUrl = data.url;
  } catch { }
}

async function refresh(force = false) {
  await Promise.all([loadLanguage(), loadInvite()]);
  render(force);
}

async function postGate(action) {
  const response = await fetch('/api/discord/gate/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}'
  });
  if (!response.ok) throw new Error('gate_' + response.status);
  return response.json();
}

async function confirmGate() {
  if (busy) return;
  setBusy(true);
  try { await postGate('confirm'); }
  catch {
    setBusy(false);
    return;
  }
  setBusy(false);
  hideGate();
}

async function dismissGate() {
  if (dismissing) return;
  dismissing = true;
  setBusy(false);
  try { await postGate('dismiss'); }
  catch { }
  finally {
    dismissing = false;
    hideGate();
  }
}

closeButton.addEventListener('click', () => { void dismissGate(); });
body.addEventListener('click', event => {
  const target = event.target && event.target.closest ? event.target.closest('[data-action]') : null;
  if (!target) return;
  if (target.dataset.action === 'discord-joined') { void confirmGate(); }
});

if (hosted) {
  window.chrome.webview.addEventListener('message', event => {
    if (event.data !== 'show') return;
    setBusy(false);
    void refresh(true);
  });
}
window.addEventListener('storage', event => {
  if (event.key !== 'avalon-language') return;
  language = normalizeLanguage(event.newValue, language);
  render(true);
});

void refresh(true);
