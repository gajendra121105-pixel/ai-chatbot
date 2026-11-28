import * as THREE from 'three';
import './styles/main.css';

type Message = { role: 'user' | 'model'; text: string };
type ReplyStyle = 'balanced' | 'concise' | 'detailed';

const STORAGE_KEY = 'noir-chat-state';
const suggestions = [
  'Help me untangle a tricky problem',
  'Turn a rough idea into a plan',
  'Explain something in a simpler way',
];

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('The app root element is missing.');

app.innerHTML = `
  <div class="shell">
    <aside class="sidebar" aria-label="Main navigation">
      <a class="brand" href="/" aria-label="Noir home">
        <span class="brand-mark" aria-hidden="true">n.</span>
        <span>noir<span class="brand-period">.</span></span>
      </a>
      <button class="new-chat" id="new-chat"><span aria-hidden="true">+</span> New conversation</button>
      <p class="nav-label">WORKSPACE</p>
      <nav class="nav-links">
        <button class="nav-link active" id="chat-link"><span class="nav-icon" aria-hidden="true">◉</span> Chat</button>
        <button class="nav-link" id="explore-link"><span class="nav-icon" aria-hidden="true">⌕</span> Explore</button>
      </nav>
      <div class="sidebar-rule"></div>
      <div class="recent-heading"><span class="nav-label">RECENTS</span><span class="recent-count">01</span></div>
      <button class="recent-chat" id="recent-chat"><span class="recent-dot"></span><span id="recent-title">A fresh start</span></button>
      <div class="sidebar-bottom">
        <div class="privacy-note"><span class="privacy-dot"></span><span>Your thoughts stay yours.</span></div>
        <button class="nav-link settings-link" id="settings-open"><span class="nav-icon" aria-hidden="true">⚙</span> Settings</button>
        <div class="profile"><div class="profile-avatar">N</div><div><strong>Guest</strong><span>Personal workspace</span></div><span class="profile-more">···</span></div>
      </div>
    </aside>

    <main class="main-content">
      <header class="topbar">
        <div class="breadcrumb"><span>Workspace</span><span class="breadcrumb-slash">/</span><strong>Chat</strong></div>
        <div class="topbar-actions"><span class="status-pill"><span></span> All systems normal</span><button class="icon-button" id="top-settings" aria-label="Open settings" title="Settings">⚙</button></div>
      </header>

      <section class="conversation" aria-label="Chat conversation">
        <div class="welcome" id="welcome">
          <div class="eyebrow"><span class="eyebrow-line"></span> A LITTLE MORE CLARITY</div>
          <h1><span id="typed-title" aria-label="Good ideas start here"></span><span class="cursor" aria-hidden="true"></span></h1>
          <p class="welcome-copy">A quieter space to think out loud, explore a question, or find your next good idea.</p>
          <div class="orb-wrap" aria-hidden="true">
            <div class="orb-fallback"><div class="orb-core"></div><div class="orb-ring orb-ring-one"></div><div class="orb-ring orb-ring-two"></div><div class="orb-glint"></div></div>
            <div class="orb-caption"><span>YOUR THOUGHTS, IN MOTION</span><span>01 — ∞</span></div>
            <div id="scene-3d" class="scene-3d"></div>
          </div>
          <div class="prompt-heading"><span>NOT SURE WHERE TO BEGIN?</span><span class="prompt-heading-line"></span></div>
          <div class="suggestions" id="suggestions"></div>
        </div>
        <div class="message-list" id="message-list" aria-live="polite"></div>
      </section>

      <section class="composer-area" aria-label="Message composer">
        <form class="composer" id="chat-form">
          <label class="sr-only" for="message-input">Your message</label>
          <textarea id="message-input" rows="1" maxlength="4000" placeholder="Ask anything. Start anywhere." required></textarea>
          <div class="composer-bottom">
            <span class="composer-hint"><kbd>↵</kbd> to send <span class="hint-divider">·</span> <kbd>shift ↵</kbd> for a new line</span>
            <button type="submit" class="send-button" id="send-button"><span id="send-label">Send message</span><span aria-hidden="true">↗</span></button>
          </div>
        </form>
        <p class="fine-print">Noir can make mistakes. For important things, check the details.</p>
      </section>
    </main>
  </div>
  <div class="toast" id="toast" role="status" aria-live="polite"></div>
  <dialog class="settings-dialog" id="settings-dialog" aria-labelledby="settings-title">
    <form method="dialog" class="dialog-close-row"><button class="icon-button" aria-label="Close settings">×</button></form>
    <div class="dialog-kicker">YOUR WORKSPACE</div>
    <h2 id="settings-title">Settings</h2>
    <p class="dialog-copy">Make this space feel like yours.</p>
    <label class="setting-row" for="reply-style">
      <span><strong>Response style</strong><small>Choose how Noir replies</small></span>
      <select id="reply-style"><option value="balanced">Balanced</option><option value="concise">Concise</option><option value="detailed">Detailed</option></select>
    </label>
    <div class="setting-row appearance-row"><span><strong>Appearance</strong><small>A focused monochrome workspace</small></span><span class="appearance-value">Black &amp; white</span></div>
    <div class="dialog-footer"><span>Preferences are saved on this device.</span><button type="button" class="clear-button" id="clear-chat">Clear conversation</button></div>
  </dialog>
`;

const messageList = document.querySelector<HTMLDivElement>('#message-list')!;
const welcome = document.querySelector<HTMLDivElement>('#welcome')!;
const input = document.querySelector<HTMLTextAreaElement>('#message-input')!;
const sendButton = document.querySelector<HTMLButtonElement>('#send-button')!;
const sendLabel = document.querySelector<HTMLSpanElement>('#send-label')!;
const toast = document.querySelector<HTMLDivElement>('#toast')!;
const settingsDialog = document.querySelector<HTMLDialogElement>('#settings-dialog')!;
const replyStyle = document.querySelector<HTMLSelectElement>('#reply-style')!;
const clearChatButton = document.querySelector<HTMLButtonElement>('#clear-chat')!;

let messages: Message[] = [];
let isSending = false;
let toastTimeout = 0;
let replyPreference: ReplyStyle = 'balanced';

try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as {
    messages?: Message[];
    replyStyle?: ReplyStyle;
  };
  if (Array.isArray(saved.messages)) {
    messages = saved.messages.filter(
      (message): message is Message =>
        (message?.role === 'user' || message?.role === 'model') &&
        typeof message.text === 'string',
    ).slice(-40);
  }
  if (saved.replyStyle === 'concise' || saved.replyStyle === 'detailed') {
    replyPreference = saved.replyStyle;
  }
} catch {
  messages = [];
  replyPreference = 'balanced';
}
replyStyle.value = replyPreference;

function saveState(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ messages, replyStyle: replyPreference }));
  } catch {
    showToast('Could not save your preferences on this device.');
  }
}

function showToast(message: string): void {
  toast.textContent = message;
  toast.classList.add('visible');
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => toast.classList.remove('visible'), 3600);
}

function renderMessages(): void {
  const hasMessages = messages.length > 0;
  welcome.hidden = hasMessages;
  messageList.innerHTML = '';
  for (const message of messages) {
    const article = document.createElement('article');
    article.className = `message message-${message.role}`;
    const label = document.createElement('span');
    label.className = 'message-label';
    label.textContent = message.role === 'user' ? 'YOU' : 'NOIR';
    const content = document.createElement('p');
    content.textContent = message.text;
    article.append(label, content);
    messageList.append(article);
  }
  if (isSending) {
    const pending = document.createElement('article');
    pending.className = 'message message-model pending-message';
    pending.innerHTML = '<span class="message-label">NOIR</span><span class="typing-dots" aria-label="Noir is thinking"><i></i><i></i><i></i></span>';
    messageList.append(pending);
  }
  messageList.scrollTop = messageList.scrollHeight;
  if (hasMessages) document.querySelector('#recent-title')!.textContent = messages[0].text.slice(0, 28);
}

async function sendMessage(text: string): Promise<void> {
  const cleanText = text.trim();
  if (!cleanText || isSending) return;
  messages.push({ role: 'user', text: cleanText });
  messages = messages.slice(-40);
  isSending = true;
  saveState();
  renderMessages();
  input.value = '';
  resizeInput();
  sendButton.disabled = true;
  clearChatButton.disabled = true;
  sendLabel.textContent = 'Thinking';
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: messages.slice(-20), style: replyPreference }),
    });
    const data = await response.json() as { response?: string; error?: string };
    if (!response.ok) throw new Error(data.error || 'Noir could not answer just now.');
    if (typeof data.response !== 'string' || !data.response.trim()) {
      throw new Error('Noir returned an empty reply. Please try again.');
    }
    messages.push({ role: 'model', text: data.response.trim() });
    messages = messages.slice(-40);
    saveState();
  } catch (error) {
    messages.pop();
    saveState();
    showToast(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
  } finally {
    isSending = false;
    sendButton.disabled = false;
    clearChatButton.disabled = false;
    sendLabel.textContent = 'Send message';
    renderMessages();
    input.focus();
  }
}

function resizeInput(): void {
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
}

document.querySelector<HTMLDivElement>('#suggestions')!.innerHTML = suggestions
  .map((suggestion, index) => `<button class="suggestion" data-index="${index}"><span>${suggestion}</span><span aria-hidden="true">↗</span></button>`)
  .join('');
document.querySelector<HTMLDivElement>('#suggestions')!.addEventListener('click', (event) => {
  const target = event.target as HTMLElement;
  const button = target.closest<HTMLButtonElement>('.suggestion');
  if (button) void sendMessage(suggestions[Number(button.dataset.index)]);
});
document.querySelector<HTMLFormElement>('#chat-form')!.addEventListener('submit', (event) => {
  event.preventDefault();
  void sendMessage(input.value);
});
input.addEventListener('input', resizeInput);
input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    void sendMessage(input.value);
  }
});
document.querySelector('#new-chat')!.addEventListener('click', () => {
  if (isSending) return;
  messages = [];
  saveState();
  renderMessages();
  input.focus();
});
document.querySelector('#recent-chat')!.addEventListener('click', () => {
  if (messages.length) renderMessages();
});
document.querySelector('#explore-link')!.addEventListener('click', () => {
  if (messages.length) {
    showToast('Start a new conversation to explore prompts.');
    return;
  }
  welcome.scrollIntoView({ behavior: 'smooth', block: 'center' });
});
document.querySelector('#chat-link')!.addEventListener('click', () => input.focus());
const openSettings = () => settingsDialog.showModal();
document.querySelector('#settings-open')!.addEventListener('click', openSettings);
document.querySelector('#top-settings')!.addEventListener('click', openSettings);
replyStyle.addEventListener('change', () => {
  replyPreference = replyStyle.value as ReplyStyle;
  saveState();
  showToast('Response style saved.');
});
document.querySelector('#clear-chat')!.addEventListener('click', () => {
  messages = [];
  saveState();
  renderMessages();
  settingsDialog.close();
  showToast('Conversation cleared.');
});

function typeIntro(): void {
  const title = document.querySelector<HTMLSpanElement>('#typed-title')!;
  const text = 'Good ideas start here.';
  let index = 0;
  window.setTimeout(function typeNext() {
    if (index >= text.length) {
      document.querySelector('.cursor')?.classList.add('cursor-done');
      return;
    }
    title.textContent += text[index++];
    window.setTimeout(typeNext, 58);
  }, 720);
}

function mountOrb(): void {
  const container = document.querySelector<HTMLDivElement>('#scene-3d');
  if (!container) return;
  try {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    camera.position.z = 5.2;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(360, 300);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);
    container.closest('.orb-wrap')?.classList.add('webgl-ready');

    const orb = new THREE.Group();
    scene.add(orb);
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.13, 64, 64),
      new THREE.MeshPhysicalMaterial({
        color: 0xcacaca,
        roughness: 0.25,
        metalness: 0.35,
        clearcoat: 0.9,
        clearcoatRoughness: 0.18,
      }),
    );
    orb.add(sphere);
    const ringMaterial = new THREE.MeshBasicMaterial({ color: 0xf7f7f7, transparent: true, opacity: 0.48 });
    const ringOne = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.008, 8, 160), ringMaterial);
    ringOne.rotation.set(1.1, 0.2, -0.3);
    orb.add(ringOne);
    const ringTwo = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.006, 8, 160),
      new THREE.MeshBasicMaterial({ color: 0x777777, transparent: true, opacity: 0.55 }),
    );
    ringTwo.rotation.set(0.35, 1.15, 0.5);
    orb.add(ringTwo);
    scene.add(new THREE.AmbientLight(0xffffff, 1.8));
    const keyLight = new THREE.PointLight(0xffffff, 32, 12);
    keyLight.position.set(-2.2, 2.4, 3.8);
    scene.add(keyLight);
    const fillLight = new THREE.PointLight(0x888888, 18, 10);
    fillLight.position.set(2.6, -1.6, 2.4);
    scene.add(fillLight);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    const animate = () => {
      if (!reducedMotion) {
        orb.rotation.y += 0.0025;
        orb.rotation.x = Math.sin(performance.now() * 0.00035) * 0.035;
      }
      renderer.render(scene, camera);
      if (!reducedMotion) frame = requestAnimationFrame(animate);
    };
    animate();
    window.addEventListener('pagehide', () => {
      cancelAnimationFrame(frame);
      renderer.dispose();
    }, { once: true });
  } catch {
    container.remove();
  }
}

renderMessages();
typeIntro();
mountOrb();
