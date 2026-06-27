// ======================= إعدادات البوت =======================
const BOT_TOKEN = '8216447354:AAGg6buoYWBdrNmObTlxTkFcy_nAalOff1Y';
const API_BASE = `https://api.telegram.org/bot${BOT_TOKEN}`;

// ======================= متغيرات عامة =======================
let chatId = null;
let lastUpdateId = 0;
let mediaRecorder = null;
let audioChunks = [];
let recordingTimer = null;
let recordingSeconds = 0;
let isCallActive = false;
let callTimer = null;
let callSeconds = 0;
let currentAudio = null;

// ======================= عناصر DOM =======================
const messagesList = document.getElementById('messagesList');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');
const micBtn = document.getElementById('micBtn');
const attachBtn = document.getElementById('attachBtn');
const fileInput = document.getElementById('fileInput');
const cameraBtn = document.getElementById('cameraBtn');
const cameraInput = document.getElementById('cameraInput');
const voiceCallBtn = document.getElementById('voiceCallBtn');
const voiceCallOverlay = document.getElementById('voiceCallOverlay');
const endVoiceCallBtn = document.getElementById('endVoiceCallBtn');
const voiceCallStatus = document.getElementById('voiceCallStatus');
const voiceCallTimer = document.getElementById('voiceCallTimer');
const recordingOverlay = document.getElementById('recordingOverlay');
const stopRecordingBtn = document.getElementById('stopRecordingBtn');
const recordingTimeDisplay = document.getElementById('recordingTimeDisplay');
const scrollDownBtn = document.getElementById('scrollDownBtn');
const mediaViewer = document.getElementById('mediaViewer');
const closeMediaViewer = document.getElementById('closeMediaViewer');
const viewerContent = document.getElementById('viewerContent');
const profileEditor = document.getElementById('profileEditor');
const profileTrigger = document.getElementById('profileTrigger');
const saveProfileBtn = document.getElementById('saveProfileBtn');
const cancelProfileBtn = document.getElementById('cancelProfileBtn');
const profileNameInput = document.getElementById('profileNameInput');
const changePhotoBtn = document.getElementById('changePhotoBtn');
const profilePhotoInput = document.getElementById('profilePhotoInput');
const editorAvatarImg = document.getElementById('editorAvatarImg');
const headerAvatar = document.getElementById('headerAvatar');
const headerName = document.getElementById('headerName');
const callAvatar = document.getElementById('callAvatar');
const timeDisplay = document.getElementById('timeDisplay');

// ======================= PWA والإشعارات =======================
let notificationPermission = false;

async function registerSW() {
  if ('serviceWorker' in navigator) {
    const swCode = `
      self.addEventListener('install', e => self.skipWaiting());
      self.addEventListener('activate', e => e.waitUntil(clients.claim()));
      self.addEventListener('message', event => {
        if (event.data && event.data.type === 'SHOW_NOTIFICATION') {
          const { title, body, icon } = event.data;
          self.registration.showNotification(title, {
            body,
            icon: icon || 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"%3E%3Ccircle cx="50" cy="50" r="50" fill="%2325d366"/%3E%3Ctext x="50" y="70" text-anchor="middle" fill="white" font-size="50"%3EY%3C/text%3E%3C/svg%3E',
            vibrate: [200, 100, 200],
            tag: 'new-message'
          });
        }
      });
      self.addEventListener('notificationclick', event => {
        event.notification.close();
        event.waitUntil(clients.matchAll({type:'window'}).then(clientList => {
          for (const client of clientList) {
            if (client.url && 'focus' in client) return client.focus();
          }
          if (clients.openWindow) return clients.openWindow('/');
        }));
      });
    `;
    const blob = new Blob([swCode], { type: 'application/javascript' });
    const swUrl = URL.createObjectURL(blob);
    try {
      const reg = await navigator.serviceWorker.register(swUrl);
      console.log('✅ Service Worker مسجل');
      return reg;
    } catch (e) {
      console.warn('تعذر تسجيل Service Worker', e);
    }
  }
}

async function requestNotificationPermission() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    notificationPermission = true;
    return;
  }
  const result = await Notification.requestPermission();
  notificationPermission = result === 'granted';
}

function playNotificationSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = 800;
    gain.gain.value = 0.3;
    osc.start();
    setTimeout(() => { osc.frequency.value = 1000; }, 100);
    setTimeout(() => { osc.stop(); ctx.close(); }, 300);
  } catch (e) { /* صامت */ }
}

function showLocalNotification(title, body) {
  if (!notificationPermission) return;
  playNotificationSound();
  if (navigator.serviceWorker && navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({
      type: 'SHOW_NOTIFICATION',
      title,
      body,
      icon: headerAvatar.src
    });
  } else {
    new Notification(title, {
      body,
      icon: headerAvatar.src,
      vibrate: [200, 100, 200],
      tag: 'new-message'
    });
  }
}

// ======================= دوال مساعدة =======================
function getTime() {
  return new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function scrollToBottom() {
  messagesList.scrollTop = messagesList.scrollHeight;
  scrollDownBtn.style.display = 'none';
}

function escape(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function loadProfileFromStorage() {
  const saved = JSON.parse(localStorage.getItem('yasserfan_profile'));
  if (saved) {
    if (saved.name) {
      headerName.textContent = saved.name;
      profileNameInput.value = saved.name;
    }
    if (saved.photo) {
      headerAvatar.src = saved.photo;
      editorAvatarImg.src = saved.photo;
      callAvatar.src = saved.photo;
    }
  }
}

function saveProfileToStorage() {
  const profile = {
    name: headerName.textContent,
    photo: headerAvatar.src
  };
  localStorage.setItem('yasserfan_profile', JSON.stringify(profile));
}

// ======================= إضافة رسالة للشاشة =======================
function addMessageToChat({ type = 'text', text = '', fileUrl = null, isSent = false, duration = 0 }) {
  const row = document.createElement('div');
  row.className = `message-row ${isSent ? 'message-sent' : 'message-received'}`;
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  let content = '';

  if (type === 'image' || type === 'video') {
    content += `<img src="${fileUrl}" class="message-image" onclick="openMedia('${fileUrl}', '${type}')" loading="lazy">`;
    if (text) content += `<div class="message-text">${escape(text)}</div>`;
  } else if (type === 'audio' || type === 'voice') {
    content += `
      <div class="voice-message">
        <button class="play-btn" onclick="toggleAudio(this, '${fileUrl}')">▶</button>
        <div class="waveform">
          <span></span><span></span><span></span><span></span><span></span>
        </div>
        <span class="voice-duration">${formatDuration(duration)}</span>
      </div>`;
    if (text) content += `<div class="message-text">${escape(text)}</div>`;
  } else {
    content += `<div class="message-text">${escape(text)}</div>`;
  }

  content += `
    <div class="message-footer">
      <span class="message-time">${getTime()}</span>
      ${isSent ? '<span class="check-icon">✓✓</span>' : ''}
    </div>`;

  bubble.innerHTML = content;
  row.appendChild(bubble);
  messagesList.appendChild(row);
  scrollToBottom();

  // إشعار عند استلام رسالة جديدة من البوت
  if (!isSent && text) {
    showLocalNotification(headerName.textContent || 'Yasserfan', text.substring(0, 100));
  }
}

// تشغيل/إيقاف الصوت المضمن
function toggleAudio(btn, url) {
  if (currentAudio && !currentAudio.paused) {
    currentAudio.pause();
    currentAudio = null;
    if (btn) btn.textContent = '▶';
    return;
  }
  if (currentAudio) currentAudio.pause();
  const audio = new Audio(url);
  audio.play();
  currentAudio = audio;
  if (btn) btn.textContent = '⏸';
  audio.onended = () => {
    if (btn) btn.textContent = '▶';
    currentAudio = null;
  };
}

// معاينة الوسائط
function openMedia(url, type) {
  viewerContent.innerHTML = type === 'video'
    ? `<video src="${url}" controls autoplay style="max-width:90%; max-height:80vh;"></video>`
    : `<img src="${url}" style="max-width:90%; max-height:80vh;">`;
  mediaViewer.classList.add('active');
}

// ======================= تسجيل الصوت =======================
async function startRecording() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
    audioChunks = [];

    mediaRecorder.ondataavailable = e => audioChunks.push(e.data);
    mediaRecorder.onstop = () => {
      const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
      sendVoiceMessage(audioBlob, recordingSeconds);
      stream.getTracks().forEach(track => track.stop());
    };

    mediaRecorder.start();
    recordingOverlay.classList.add('active');
    recordingSeconds = 0;
    updateRecordingTime();
    recordingTimer = setInterval(() => {
      recordingSeconds++;
      updateRecordingTime();
    }, 1000);
  } catch (err) {
    alert('تعذر الوصول إلى الميكروفون: ' + err.message);
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    mediaRecorder.stop();
    clearInterval(recordingTimer);
    recordingOverlay.classList.remove('active');
  }
}

function updateRecordingTime() {
  recordingTimeDisplay.textContent = formatDuration(recordingSeconds);
}

// ======================= إرسال رسالة صوتية =======================
async function sendVoiceMessage(blob, duration) {
  if (!chatId) return;
  const formData = new FormData();
  formData.append('chat_id', chatId);
  formData.append('voice', blob, 'voice_message.ogg');
  formData.append('duration', Math.ceil(duration));

  try {
    const res = await fetch(`${API_BASE}/sendVoice`, { method: 'POST', body: formData });
    if (res.ok) {
      const url = URL.createObjectURL(blob);
      addMessageToChat({ type: 'voice', fileUrl: url, isSent: true, duration });
    }
  } catch (e) {
    console.error('فشل إرسال الصوت:', e);
  }
}

// ======================= إرسال ملفات وسائط =======================
async function sendFile(file) {
  if (!chatId) return;
  const isImage = file.type.startsWith('image/');
  const isVideo = file.type.startsWith('video/');
  const isAudio = file.type.startsWith('audio/');

  const formData = new FormData();
  formData.append('chat_id', chatId);

  let endpoint = '';
  if (isImage) {
    formData.append('photo', file);
    endpoint = 'sendPhoto';
  } else if (isVideo) {
    formData.append('video', file);
    endpoint = 'sendVideo';
  } else if (isAudio) {
    formData.append('audio', file);
    endpoint = 'sendAudio';
  } else return;

  try {
    const res = await fetch(`${API_BASE}/${endpoint}`, { method: 'POST', body: formData });
    if (res.ok) {
      const url = URL.createObjectURL(file);
      addMessageToChat({ type: isImage ? 'image' : isVideo ? 'video' : 'audio', fileUrl: url, isSent: true });
    }
  } catch (e) {
    console.error('فشل إرسال الملف:', e);
  }
}

// ======================= جلب تحديثات البوت =======================
async function getUpdates() {
  try {
    const res = await fetch(`${API_BASE}/getUpdates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ offset: lastUpdateId + 1, timeout: 30 })
    });
    const data = await res.json();
    if (!data.ok || !data.result.length) return;

    for (const upd of data.result) {
      lastUpdateId = upd.update_id;
      const msg = upd.message;
      if (!msg) continue;
      chatId = msg.chat.id;

      if (msg.text) {
        addMessageToChat({ text: msg.text, isSent: false });
      } else if (msg.photo) {
        const fileId = msg.photo.pop().file_id;
        const fileUrl = await getFileUrl(fileId);
        if (fileUrl) addMessageToChat({ type: 'image', fileUrl, text: msg.caption || '', isSent: false });
      } else if (msg.voice) {
        const fileUrl = await getFileUrl(msg.voice.file_id);
        if (fileUrl) addMessageToChat({ type: 'voice', fileUrl, duration: msg.voice.duration, isSent: false });
      } else if (msg.audio) {
        const fileUrl = await getFileUrl(msg.audio.file_id);
        if (fileUrl) addMessageToChat({ type: 'audio', fileUrl, duration: msg.audio.duration, isSent: false });
      } else if (msg.video) {
        const fileUrl = await getFileUrl(msg.video.file_id);
        if (fileUrl) addMessageToChat({ type: 'video', fileUrl, text: msg.caption || '', isSent: false });
      }
    }
  } catch (e) {
    console.error(e);
  }
}

async function getFileUrl(fileId) {
  try {
    const res = await fetch(`${API_BASE}/getFile?file_id=${fileId}`);
    const data = await res.json();
    if (data.ok) return `https://api.telegram.org/file/bot${BOT_TOKEN}/${data.result.file_path}`;
  } catch (e) { /* */ }
  return null;
}

// ======================= محاكاة المكالمة =======================
voiceCallBtn.addEventListener('click', () => {
  voiceCallOverlay.classList.add('active');
  voiceCallStatus.textContent = 'جارٍ الاتصال...';
  voiceCallTimer.style.display = 'none';
  callSeconds = 0;
  setTimeout(() => {
    if (!voiceCallOverlay.classList.contains('active')) return;
    voiceCallStatus.textContent = 'متصل';
    voiceCallTimer.style.display = 'block';
    voiceCallTimer.textContent = '00:00';
    callTimer = setInterval(() => {
      callSeconds++;
      voiceCallTimer.textContent = formatDuration(callSeconds);
    }, 1000);
  }, 3000);
});

endVoiceCallBtn.addEventListener('click', () => {
  voiceCallOverlay.classList.remove('active');
  clearInterval(callTimer);
});

// ======================= ربط الأحداث المتبقية =======================
closeMediaViewer.addEventListener('click', () => mediaViewer.classList.remove('active'));

profileTrigger.addEventListener('click', () => profileEditor.classList.add('active'));
cancelProfileBtn.addEventListener('click', () => profileEditor.classList.remove('active'));

saveProfileBtn.addEventListener('click', () => {
  headerName.textContent = profileNameInput.value || 'Yasserfan';
  headerAvatar.src = editorAvatarImg.src;
  callAvatar.src = editorAvatarImg.src;
  saveProfileToStorage();
  profileEditor.classList.remove('active');
});

changePhotoBtn.addEventListener('click', () => profilePhotoInput.click());
profilePhotoInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = ev => { editorAvatarImg.src = ev.target.result; };
    reader.readAsDataURL(file);
  }
});

messageInput.addEventListener('input', () => {
  if (messageInput.value.trim()) {
    sendBtn.style.display = 'flex';
    micBtn.style.display = 'none';
  } else {
    sendBtn.style.display = 'none';
    micBtn.style.display = 'flex';
  }
});

sendBtn.addEventListener('click', async () => {
  const text = messageInput.value.trim();
  if (!text) return;
  if (!chatId) { alert('لم يتم استقبال أي رسالة من البوت بعد.'); return; }
  await fetch(`${API_BASE}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text })
  });
  addMessageToChat({ text, isSent: true });
  messageInput.value = '';
  sendBtn.style.display = 'none';
  micBtn.style.display = 'flex';
});

messageInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') sendBtn.click();
});

attachBtn.addEventListener('click', () => fileInput.click());
cameraBtn.addEventListener('click', () => cameraInput.click());

fileInput.addEventListener('change', () => {
  Array.from(fileInput.files).forEach(sendFile);
  fileInput.value = '';
});

cameraInput.addEventListener('change', () => {
  Array.from(cameraInput.files).forEach(sendFile);
  cameraInput.value = '';
});

micBtn.addEventListener('click', startRecording);
stopRecordingBtn.addEventListener('click', stopRecording);

scrollDownBtn.addEventListener('click', scrollToBottom);
messagesList.addEventListener('scroll', () => {
  const nearBottom = messagesList.scrollHeight - messagesList.scrollTop - messagesList.clientHeight < 150;
  scrollDownBtn.style.display = nearBottom ? 'none' : 'flex';
});

// ======================= بدء التطبيق =======================
(async function init() {
  await registerSW();
  await requestNotificationPermission();
  loadProfileFromStorage();
  getUpdates();
  setInterval(getUpdates, 2000);
  setInterval(() => timeDisplay.textContent = getTime(), 1000);
})();