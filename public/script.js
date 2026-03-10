// --- STATE ---
let currentUser = null; // { id, username, role }
let socket = null; // WebSocket connection
let moodTrendChart = null; // Chart.js instance for mood trend
let moodDistributionChart = null; // Chart.js instance for mood distribution

// --- DOM ELEMENTS ---
// Screens
const landingScreen = document.getElementById('landing-page');
const loginScreen = document.getElementById('login-screen');
const signupScreen = document.getElementById('signup-screen');
const appScreen = document.getElementById('authenticated-app');
const analyticsScreen = document.getElementById('view-analytics');
const adminScreen = document.getElementById('admin-dashboard');
const crisisModal = document.getElementById('crisis-modal');

// Landing Elements
const getStartedBtn = document.getElementById('get-started-btn');
const navLoginBtn = document.getElementById('nav-login-btn');

// Auth Forms
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const goToSignupBtn = document.getElementById('go-to-signup');
const goToLoginBtn = document.getElementById('go-to-login');

// App Elements
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const chatBox = document.getElementById('chat-box');
const quoteText = document.getElementById('quote-text');
const quoteAuthor = document.getElementById('quote-author');
const moodButtons = document.querySelectorAll('.mood-btn');
const voiceBtn = document.getElementById('voice-btn');
const viewAnalyticsBtn = document.getElementById('view-analytics-btn');

// Gamification Elements
const userLevel = document.getElementById('user-level');
const userStreak = document.getElementById('user-streak');
const xpFill = document.getElementById('xp-fill');
const badgesContainer = document.getElementById('badges-container');

// Admin Elements
const notificationBell = document.getElementById('notification-bell');
const notificationBadge = document.getElementById('notification-badge');

// --- EMOTION CHART ---
let emotionChart = null;
const emotionCanvas = document.getElementById('emotion-chart-canvas');
const emotionCtx = emotionCanvas ? emotionCanvas.getContext('2d') : null;

function initEmotionChart() {
  if (emotionChart || !emotionCtx) return;
  emotionChart = new Chart(emotionCtx, {
    type: 'bar', // or 'radar'
    data: {
      labels: ['Joy', 'Sadness', 'Anger', 'Fear', 'Surprise', 'Neutral'],
      datasets: [{
        label: 'Current Emotion',
        data: [0, 0, 0, 0, 0, 1], // Start Neutral
        backgroundColor: [
          'rgba(255, 206, 86, 0.6)', // Joy (Yellow)
          'rgba(54, 162, 235, 0.6)', // Sadness (Blue)
          'rgba(255, 99, 132, 0.6)', // Anger (Red)
          'rgba(153, 102, 255, 0.6)', // Fear (Purple)
          'rgba(255, 159, 64, 0.6)',  // Surprise (Orange)
          'rgba(201, 203, 207, 0.6)'  // Neutral (Grey)
        ],
        borderColor: [
          'rgba(255, 206, 86, 1)',
          'rgba(54, 162, 235, 1)',
          'rgba(255, 99, 132, 1)',
          'rgba(153, 102, 255, 1)',
          'rgba(255, 159, 64, 1)',
          'rgba(201, 203, 207, 1)'
        ],
        borderWidth: 1
      }]
    },
    options: {
      responsive: true,
      scales: {
        y: { beginAtZero: true, max: 1 }
      },
      plugins: {
        legend: { display: false }
      }
    }
  });
}

function updateEmotionChart(emotions) {
  if (!emotionChart) initEmotionChart();
  if (!emotionChart) return;

  // Create map for easy lookup
  const map = {};
  emotions.forEach(e => map[e.label] = e.score);

  const newData = [
    map['joy'] || 0,
    map['sadness'] || 0,
    map['anger'] || 0,
    map['fear'] || 0,
    map['surprise'] || 0,
    map['neutral'] || 0
  ];

  emotionChart.data.datasets[0].data = newData;
  emotionChart.update();
}

function addMessage(text, sender) {
  const className = sender === 'user' ? 'user-message' : 'ai-message';
  appendMessage(text, className, true);
}

// --- WEBSOCKET SETUP ---
function initializeWebSocket() {
  socket = io('http://localhost:5000');

  socket.on('connect', () => {
    console.log('🔌 Connected to WebSocket server');
    if (currentUser && currentUser.role === 'admin') {
      socket.emit('admin-join');
    }
  });

  socket.on('new-crisis-alert', (alert) => {
    console.log('🚨 New crisis alert received:', alert);
    showNotification(alert);
    if (document.getElementById('admin-dashboard') && !document.getElementById('admin-dashboard').classList.contains('hidden')) {
      loadAdminAlerts();
    }
  });
}

function showNotification(alert) {
  // ... existing toast logic ...
  const toast = document.createElement('div');
  toast.className = 'notification-toast';
  toast.innerHTML = `
    <strong>🚨 Crisis Alert</strong><br>
    User: ${alert.user}<br>
    "${alert.message}"
  `;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 5000);
}

// ... existing handlers ...

// --- CHAT LOGIC ---
chatForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const message = chatInput.value.trim();
  if (!message) return;

  // UI Update
  addMessage(message, 'user');
  chatInput.value = '';

  // Real-Time Emotion Analysis
  try {
    const res = await fetch('/api/emotion', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: message })
    });
    const data = await res.json();
    if (data.success && data.emotions) {
      updateEmotionChart(data.emotions);
      triggerMoodLogFromChat(data.emotions, message);
    }
  } catch (err) {
    console.error("Emotion analysis failed", err);
  }

  // Send to Bot
  try {
    const res = await fetch('/api/chat', {
      // ... correct fetch headers ...
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${currentUser.id}`
      },
      body: JSON.stringify({ message })
    });
    const data = await res.json();
    if (data.reply) addMessage(data.reply, 'bot');

  } catch (err) {
    addMessage("Error connecting to server.", 'bot');
  }
});

// --- HELPER: CHAT-BASED MOOD LOGGING ---
async function triggerMoodLogFromChat(emotions, message) {
  if (!emotions || emotions.length === 0) return;

  // 1. Get dominant emotion
  const topEmotion = emotions[0];
  if (topEmotion.score < 0.5) return; // Confidence threshold

  // 2. Map GoEmotions to MoodMate Moods
  const moodMap = {
    'joy': 'Happy', 'excitement': 'Happy', 'optimism': 'Happy', 'pride': 'Proud', 'admiration': 'Proud',
    'sadness': 'Sad', 'grief': 'Sad', 'disappointment': 'Sad',
    'anger': 'Angry', 'annoyance': 'Angry',
    'fear': 'Anxious', 'nervousness': 'Anxious',
    'surprise': 'Confused', 'confusion': 'Confused'
  };

  const detectedMood = moodMap[topEmotion.label];
  if (!detectedMood) return;

  console.log(`🤖 Auto-detecting mood from chat: ${detectedMood} (${topEmotion.score.toFixed(2)})`);

  // 3. Log to backend (Check for unlocks)
  try {
    const res = await fetch('/api/mood', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: currentUser.username,
        mood: detectedMood,
        message: message // Use chat message as mood note
      })
    });

    const data = await res.json();

    if (data.unlockedCapsules && data.unlockedCapsules.length > 0) {
      // Show special unlock notification
      const unlockMsg = `✨ Your words have unlocked ${data.unlockedCapsules.length} time capsule(s)! Check the Capsules tab.`;

      // Add system message to chat
      addMessage(unlockMsg, 'system-message');

      // Also show toast/alert
      alert(unlockMsg);

      loadCapsules(); // Refresh capsule list

      const capsuleNav = document.querySelector('[data-target="capsules"]');
      if (capsuleNav) capsuleNav.classList.add('glow-effect');
      setTimeout(() => capsuleNav?.classList.remove('glow-effect'), 3000);
    }

  } catch (error) {
    console.error("Failed to auto-log mood:", error);
  }
}


// --- NAVIGATION LOGIC ---
if (navLoginBtn) {
  navLoginBtn.addEventListener('click', () => {
    landingScreen.classList.add('hidden');
    loginScreen.classList.remove('hidden');
  });
}

if (getStartedBtn) {
  getStartedBtn.addEventListener('click', () => {
    landingScreen.classList.add('hidden');
    signupScreen.classList.remove('hidden');
  });
}

if (goToSignupBtn) {
  goToSignupBtn.addEventListener('click', () => {
    loginScreen.classList.add('hidden');
    signupScreen.classList.remove('hidden');
  });
}

goToLoginBtn.addEventListener('click', () => {
  signupScreen.classList.add('hidden');
  loginScreen.classList.remove('hidden');
});

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const u = document.getElementById('login-username').value;
  const p = document.getElementById('login-password').value;

  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: u, password: p })
  });
  const data = await res.json();

  if (data.success) {
    currentUser = data.user;
    handleLoginSuccess();
  } else {
    alert(data.error);
  }
});

registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const u = document.getElementById('reg-username').value;
  const p = document.getElementById('reg-password').value;
  const c = document.getElementById('reg-contact').value;

  const res = await fetch('/api/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: u, password: p, contact: c })
  });
  const data = await res.json();

  if (data.success) {
    currentUser = data.user;
    handleLoginSuccess();
  } else {
    alert(data.error);
  }
});

function handleLoginSuccess() {
  loginScreen.classList.add('hidden');
  signupScreen.classList.add('hidden');

  initializeWebSocket();

  if (currentUser.role === 'admin') {
    adminScreen.classList.remove('hidden');
    loadAdminAlerts();
  } else {
    appScreen.classList.remove('hidden');

    // Update navbar username
    const navbarUsername = document.getElementById('navbar-username');
    if (navbarUsername) {
      navbarUsername.textContent = currentUser.username;
    }

    loadQuote();
    loadProgress();
    loadChatHistory(); // Load saved chat history
  }
}

document.getElementById('user-logout').addEventListener('click', () => location.reload());
document.getElementById('admin-logout').addEventListener('click', () => location.reload());

// --- VOICE INPUT ---
let recognition = null;
if ('webkitSpeechRecognition' in window) {
  recognition = new webkitSpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = false;

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    chatInput.value = transcript;
    voiceBtn.textContent = '🎤';
  };

  recognition.onerror = () => {
    voiceBtn.textContent = '🎤';
    alert('Voice input failed. Please try again.');
  };

  recognition.onend = () => {
    voiceBtn.textContent = '🎤';
  };
}

voiceBtn?.addEventListener('click', () => {
  if (recognition) {
    voiceBtn.textContent = '🔴';
    recognition.start();
  } else {
    alert('Voice input not supported in this browser. Please use Chrome or Edge.');
  }
});

// --- MOOD TRACKING ---
moodButtons.forEach(btn => {
  btn.addEventListener('click', async () => {
    const mood = btn.getAttribute('data-mood');
    const userText = `I feel ${mood.toLowerCase()}`;

    btn.style.transform = 'scale(0.95)';
    setTimeout(() => btn.style.transform = '', 100);

    // Log mood to backend
    try {
      const res = await fetch('/api/mood', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.username,
          mood: mood,
          message: userText
        })
      });

      const data = await res.json();

      if (data.unlockedCapsules && data.unlockedCapsules.length > 0) {
        alert(`✨ You unlocked ${data.unlockedCapsules.length} time capsule(s)! Check the Capsules tab.`);
        loadCapsules(); // Refresh capsule list
      }

    } catch (error) {
      console.error("Failed to log mood:", error);
    }

    // Reload progress to show updated streak/badges
    loadProgress();

    sendMessage(userText);
  });
});

// --- CHAT LOGIC ---
chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const userMessage = chatInput.value.trim();
  sendMessage(userMessage);
});

async function sendMessage(message) {
  if (!message) return;

  appendMessage(message, 'user-message', true); // Save to localStorage
  chatInput.value = '';

  const typingId = appendMessage('...', 'ai-message', false); // Don't save typing indicator

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: message,
        username: currentUser ? currentUser.username : "Guest"
      })
    });

    const data = await response.json();
    document.getElementById(typingId).remove();

    if (data.crisis) {
      crisisModal.classList.remove('hidden');
    }

    appendMessage(data.reply, 'ai-message', true); // Save to localStorage
  } catch (error) {
    document.getElementById(typingId).remove();
    appendMessage("Connection issue. I am still listening.", 'ai-message', true);
  }
}

function appendMessage(text, className, saveToStorage = false) {
  const div = document.createElement('div');
  div.className = `message ${className}`;
  div.innerHTML = text.replace(/\n/g, '<br>');

  const id = 'msg-' + Date.now() + Math.random();
  div.id = id;

  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;

  // Save to localStorage if requested
  if (saveToStorage && currentUser) {
    saveChatMessage(text, className);
  }

  return id;
}

// --- CHAT PERSISTENCE ---
function getChatStorageKey() {
  return `moodmate_chat_${currentUser.username}`;
}

function saveChatMessage(text, className) {
  try {
    const storageKey = getChatStorageKey();
    const chatHistory = JSON.parse(localStorage.getItem(storageKey) || '[]');
    chatHistory.push({
      text: text,
      className: className,
      timestamp: new Date().toISOString()
    });
    // Keep only last 100 messages to avoid storage limits
    if (chatHistory.length > 100) {
      chatHistory.shift();
    }
    localStorage.setItem(storageKey, JSON.stringify(chatHistory));
  } catch (error) {
    console.error('Failed to save chat message:', error);
  }
}

function loadChatHistory() {
  try {
    const storageKey = getChatStorageKey();
    const chatHistory = JSON.parse(localStorage.getItem(storageKey) || '[]');

    // Clear existing messages except the system message
    const systemMessage = chatBox.querySelector('.system-message');
    chatBox.innerHTML = '';
    if (systemMessage) {
      chatBox.appendChild(systemMessage);
    }

    // Restore chat history
    chatHistory.forEach(msg => {
      const div = document.createElement('div');
      div.className = `message ${msg.className}`;
      div.innerHTML = msg.text.replace(/\n/g, '<br>');
      chatBox.appendChild(div);
    });

    chatBox.scrollTop = chatBox.scrollHeight;
  } catch (error) {
    console.error('Failed to load chat history:', error);
  }
}

// --- GAMIFICATION ---
async function loadProgress() {
  try {
    const res = await fetch(`/api/progress/${currentUser.username}`);
    const progress = await res.json();

    userLevel.textContent = progress.level;
    userStreak.textContent = progress.streak;

    const xpInLevel = progress.xp % 100;
    xpFill.style.width = `${xpInLevel}%`;

    // Display badges
    badgesContainer.innerHTML = '';
    const badgeInfo = {
      first_step: { icon: '🎯', name: 'First Step' },
      week_warrior: { icon: '⚔️', name: 'Week Warrior' },
      open_heart: { icon: '💖', name: 'Open Heart' },
      resilient: { icon: '🛡️', name: 'Resilient' }
    };

    progress.badges.forEach(badge => {
      const info = badgeInfo[badge];
      if (info) {
        const badgeEl = document.createElement('div');
        badgeEl.className = 'badge';
        badgeEl.innerHTML = `<span class="badge-icon">${info.icon}</span><span class="badge-name">${info.name}</span>`;
        badgesContainer.appendChild(badgeEl);
      }
    });
  } catch (error) {
    console.error('Failed to load progress:', error);
  }
}

// --- ANALYTICS ---
// Analytics button in progress widget
viewAnalyticsBtn?.addEventListener('click', async () => {
  switchView('analytics');
});

async function renderAnalytics() {
  try {
    const res = await fetch(`/api/analytics/${currentUser.username}`);
    const data = await res.json();

    // Destroy existing chart instances if they exist
    if (moodTrendChart) {
      moodTrendChart.destroy();
      moodTrendChart = null;
    }
    if (moodDistributionChart) {
      moodDistributionChart.destroy();
      moodDistributionChart = null;
    }

    // Check if user has any mood data
    if (!data.history || data.history.length === 0) {
      // Show empty state message
      const trendCanvas = document.getElementById('mood-trend-chart');
      const distCanvas = document.getElementById('mood-distribution-chart');

      // Hide canvases and show message
      trendCanvas.style.display = 'none';
      distCanvas.style.display = 'none';

      // Add empty state message if not already present
      let emptyMessage = document.querySelector('.analytics-empty-state');
      if (!emptyMessage) {
        emptyMessage = document.createElement('div');
        emptyMessage.className = 'analytics-empty-state';
        emptyMessage.style.cssText = 'text-align: center; padding: 40px; color: #888; font-size: 16px;';
        emptyMessage.innerHTML = `
          <div style="font-size: 48px; margin-bottom: 16px;">📊</div>
          <h3 style="color: #fff; margin-bottom: 8px;">No Mood Data Yet</h3>
          <p>Start tracking your moods by clicking the mood buttons below!</p>
        `;
        document.querySelector('.analytics-content').appendChild(emptyMessage);
      }
      emptyMessage.style.display = 'block';
      return;
    }

    // Remove empty state message if it exists
    const emptyMessage = document.querySelector('.analytics-empty-state');
    if (emptyMessage) {
      emptyMessage.style.display = 'none';
    }

    // Show canvases
    const trendCanvas = document.getElementById('mood-trend-chart');
    const distCanvas = document.getElementById('mood-distribution-chart');
    trendCanvas.style.display = 'block';
    distCanvas.style.display = 'block';

    // Mood Trend Chart
    const trendCtx = trendCanvas.getContext('2d');
    const last7 = data.history.slice(-7);

    moodTrendChart = new Chart(trendCtx, {
      type: 'line',
      data: {
        labels: last7.map(m => new Date(m.timestamp).toLocaleDateString()),
        datasets: [{
          label: 'Mood Intensity',
          data: last7.map(m => getMoodScore(m.mood)),
          borderColor: '#ffd700',
          backgroundColor: 'rgba(255, 215, 0, 0.1)',
          tension: 0.4
        }]
      },
      options: {
        responsive: true,
        plugins: { legend: { display: false } }
      }
    });

    // --- SMART PATTERNS ---
    if (data.insights) {
      const setPattern = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
      };
      setPattern('pattern-best-day', data.insights.bestDay);
      setPattern('pattern-worst-day', data.insights.worstDay);
      setPattern('pattern-best-time', data.insights.bestTime);
      setPattern('pattern-total', data.insights.totalLogged);
    }

    // Mood Distribution Chart
    const distCtx = distCanvas.getContext('2d');

    moodDistributionChart = new Chart(distCtx, {
      type: 'doughnut',
      data: {
        labels: Object.keys(data.distribution),
        datasets: [{
          data: Object.values(data.distribution),
          backgroundColor: ['#ffd93d', '#6c5ce7', '#ff7675', '#a29bfe', '#d63031', '#00cec9']
        }]
      },
      options: {
        responsive: true
      }
    });

    // Mood Time Chart (New)
    const timeCanvas = document.getElementById('mood-time-chart');
    if (timeCanvas && data.insights && data.insights.timeDistribution) {
      const timeCtx = timeCanvas.getContext('2d');
      const timeData = data.insights.timeDistribution;

      new Chart(timeCtx, {
        type: 'polarArea',
        data: {
          labels: ['Morning (5-12)', 'Afternoon (12-17)', 'Evening (17-22)', 'Night (22-5)'],
          datasets: [{
            data: [timeData.Morning, timeData.Afternoon, timeData.Evening, timeData.Night],
            backgroundColor: [
              'rgba(255, 205, 86, 0.6)', // Morning - Yellow
              'rgba(255, 159, 64, 0.6)', // Afternoon - Orange
              'rgba(153, 102, 255, 0.6)', // Evening - Purple
              'rgba(54, 162, 235, 0.6)'  // Night - Blue
            ],
            borderWidth: 1
          }]
        },
        options: {
          responsive: true,
          plugins: {
            legend: { position: 'bottom' }
          },
          scales: {
            r: {
              ticks: { display: false, backdropColor: 'transparent' },
              grid: { color: 'rgba(255, 255, 255, 0.1)' }
            }
          }
        }
      });
    }

    // Load Emotional DNA
    await loadEmotionalDNA(currentUser.username);

  } catch (error) {
    console.error('Failed to render analytics:', error);
  }
}

async function loadEmotionalDNA(username) {
  try {
    const res = await fetch(`/api/user/dna/${username}`);
    const data = await res.json();

    if (data) {
      const setElementText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
      };

      setElementText('dna-velocity', data.velocity);
      setElementText('dna-signature', data.signature);
      setElementText('dna-resonance', data.resonance);
      setElementText('dna-weather', data.weather);
      setElementText('dna-pattern', data.pattern);
    }
  } catch (error) {
    console.error('Error loading DNA:', error);
  }
}

// --- BREATHING EXERCISE ---
const breathingOverlay = document.getElementById('breathing-overlay');
const startBreathingBtn = document.getElementById('start-breathing-btn');
const closeBreathingBtn = document.getElementById('close-breathing');


if (startBreathingBtn) {
  startBreathingBtn.addEventListener('click', () => {
    breathingOverlay.classList.add('active');
    startBreathingCycle();
  });
}

if (closeBreathingBtn) {
  closeBreathingBtn.addEventListener('click', () => {
    breathingOverlay.classList.remove('active');
    stopBreathingCycle();
  });
}

let breathingInterval = null;

function startBreathingCycle() {
  const breathingCircle = document.getElementById('breathing-circle');
  if (breathingInterval) clearInterval(breathingInterval);

  // Initial cycle
  // runBreath(); // Call immediately? Or wait? Animation timing is key.
  runBreath();

  // 4s Inhale + 7s Hold + 8s Exhale = 19s Total Cycle
  breathingInterval = setInterval(runBreath, 19000);
}

function stopBreathingCycle() {
  const breathingCircle = document.getElementById('breathing-circle');
  const breathingLabel = document.getElementById('breathing-label');
  const breathingGuide = document.getElementById('breathing-guide');

  if (breathingInterval) clearInterval(breathingInterval);
  breathingCircle.classList.remove('inhale', 'hold', 'exhale');

  // Force reflow to reset animation
  void breathingCircle.offsetWidth;

  breathingLabel.textContent = "Ready";
  breathingGuide.textContent = "Focus on the expanding circle. Breathe in deeply...";
}

function runBreath() {
  const breathingCircle = document.getElementById('breathing-circle');
  const breathingLabel = document.getElementById('breathing-label');
  const breathingGuide = document.getElementById('breathing-guide');

  // Reset classes first? No, we need smooth transition or fresh start.
  breathingCircle.className = 'breathing-circle';
  void breathingCircle.offsetWidth; // Trigger reflow

  // 1. Inhale (4s)
  breathingLabel.textContent = "Inhale";
  breathingGuide.textContent = "Breathe in deeply through your nose...";
  breathingCircle.classList.add('inhale');

  // 2. Hold (7s)
  setTimeout(() => {
    breathingLabel.textContent = "Hold";
    breathingGuide.textContent = "Hold your breath gently...";
    breathingCircle.className = 'breathing-circle hold';
  }, 4000);

  // 3. Exhale (8s)
  setTimeout(() => {
    breathingLabel.textContent = "Exhale";
    breathingGuide.textContent = "Release slowly through your mouth...";
    breathingCircle.className = 'breathing-circle exhale';
  }, 11000);
}




// --- GENERATIVE MOOD ART ---
const moodArtCanvas = document.getElementById('mood-art-canvas');
const generateArtBtn = document.getElementById('generate-art-btn');
const downloadArtBtn = document.getElementById('download-art-btn');

if (generateArtBtn) {
  generateArtBtn.addEventListener('click', () => {
    generateMoodArt();
  });
}

if (downloadArtBtn) {
  downloadArtBtn.addEventListener('click', () => {
    if (!moodArtCanvas) return;
    const link = document.createElement('a');
    link.download = 'my-mood-masterpiece.png';
    link.href = moodArtCanvas.toDataURL();
    link.click();
  });
}

async function generateMoodArt() {
  if (!moodArtCanvas) return;
  const ctx = moodArtCanvas.getContext('2d');
  const width = moodArtCanvas.width;
  const height = moodArtCanvas.height;

  // 1. Creative Background (Deep Void / Night Sky)
  const bgGradient = ctx.createLinearGradient(0, 0, 0, height);
  bgGradient.addColorStop(0, '#0f0c29');
  bgGradient.addColorStop(0.5, '#302b63');
  bgGradient.addColorStop(1, '#24243e');
  ctx.fillStyle = bgGradient;
  ctx.fillRect(0, 0, width, height);

  try {
    // Get user mood history
    const username = localStorage.getItem('username');
    if (!username) {
      drawPlaceholderArt(ctx, width, height);
      return;
    }

    const res = await fetch(`/api/analytics/${username}`);
    const data = await res.json();

    if (!data.history || data.history.length === 0) {
      drawPlaceholderArt(ctx, width, height);
      return;
    }

    // Sort by time
    const history = data.history.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

    // Generative Algorithm: "Emotional Nebula"
    ctx.globalCompositeOperation = 'screen'; // Additive blending for glowing effect

    history.forEach((entry, i) => {
      // Calculate position based on time and randomness
      const x = (i / history.length) * width + (Math.random() * 40 - 20);
      const y = height / 2 + (Math.sin(i) * 100) + (Math.random() * 40 - 20);

      const moodColor = getMoodColorInternal(entry.mood);
      const intensity = getMoodIntensityInternal(entry.mood);

      drawNebulaCloud(ctx, x, y, moodColor, intensity, entry.mood);
    });

    // Overlay Constellations (Connecting the journey)
    connectMoodPoints(ctx, history, width, height);

    // Add Stardust
    addStardust(ctx, width, height);

    // Reset blend mode
    ctx.globalCompositeOperation = 'source-over';

  } catch (error) {
    console.error("Art Generation Failed:", error);
    drawPlaceholderArt(ctx, width, height);
  }
}

// --- ART HELPERS ---

function getMoodColorInternal(mood) {
  const map = {
    'Happy': '255, 215, 0',      // Gold
    'Excited': '255, 105, 180',  // Pink
    'Sad': '70, 130, 180',       // Steel Blue
    'Anxious': '255, 69, 0',     // Red Orange
    'Angry': '220, 20, 60',      // Crimson
    'Calm': '64, 224, 208',      // Turquoise
    'Tired': '119, 136, 153',    // Slate Gray
    'Confused': '147, 112, 219', // Purple
    'Grateful': '50, 205, 50',   // Lime Green
    'Love': '255, 20, 147'       // Deep Pink
  };
  return map[mood] || '255, 255, 255';
}

function getMoodIntensityInternal(mood) {
  const map = {
    'Happy': 60, 'Excited': 90, 'Sad': 40, 'Anxious': 80,
    'Angry': 100, 'Calm': 30, 'Tired': 20, 'Love': 70
  };
  return map[mood] || 50;
}

function drawNebulaCloud(ctx, x, y, colorRGB, intensity, mood) {
  const radius = intensity * 1.5 + Math.random() * 50;

  // Create a radial gradient for a soft, glowing orb
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(${colorRGB}, 0.8)`);
  gradient.addColorStop(0.4, `rgba(${colorRGB}, 0.2)`);
  gradient.addColorStop(1, `rgba(${colorRGB}, 0)`);

  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  // Add a core shape depending on mood
  ctx.fillStyle = `rgba(255, 255, 255, 0.6)`;
  ctx.beginPath();
  if (mood === 'Happy' || mood === 'Excited') {
    ctx.arc(x + Math.random() * 20, y - Math.random() * 20, 3, 0, Math.PI * 2); // Sparkles
  } else if (mood === 'Angry' || mood === 'Anxious') {
    ctx.moveTo(x, y);
    ctx.lineTo(x + 10, y + 10); // Jagged hints
    ctx.stroke();
  }
  ctx.fill();
}

function connectMoodPoints(ctx, history, width, height) {
  ctx.globalCompositeOperation = 'overlay';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.lineWidth = 1;
  ctx.beginPath();

  history.forEach((entry, i) => {
    const x = (i / history.length) * width;
    const y = height / 2 + (Math.sin(i) * 100);

    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function addStardust(ctx, width, height) {
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = 'white';
  for (let i = 0; i < 150; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const size = Math.random() * 1.5;
    const alpha = Math.random();

    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
  }
}

// --- DRAWING MODE LOGIC ---
const drawingCanvas = document.getElementById('drawing-canvas');
const ctxDraw = drawingCanvas ? drawingCanvas.getContext('2d') : null;
let isDrawing = false;
let lastX = 0;
let lastY = 0;

// Tabs
document.querySelectorAll('.art-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    // 1. Toggle Tabs
    document.querySelectorAll('.art-tab').forEach(t => t.classList.remove('active'));
    tab.classList.add('active');

    // 2. Toggle Content
    const mode = tab.dataset.mode;
    document.querySelectorAll('.art-mode-content').forEach(c => c.classList.add('hidden'));
    document.getElementById(`art-mode-${mode}`).classList.remove('hidden');
  });
});

if (drawingCanvas && ctxDraw) {
  // Setup Canvas context
  ctxDraw.lineJoin = 'round';
  ctxDraw.lineCap = 'round';
  ctxDraw.lineWidth = 5;
  ctxDraw.strokeStyle = '#ffd700';

  // Tools
  document.getElementById('draw-color')?.addEventListener('input', (e) => {
    ctxDraw.strokeStyle = e.target.value;
    ctxDraw.globalCompositeOperation = 'source-over';
  });

  document.getElementById('draw-size')?.addEventListener('input', (e) => {
    ctxDraw.lineWidth = e.target.value;
  });

  document.getElementById('tool-eraser')?.addEventListener('click', () => {
    ctxDraw.globalCompositeOperation = 'destination-out';
    ctxDraw.lineWidth = 20; // Default eraser size
  });

  document.getElementById('tool-clear')?.addEventListener('click', () => {
    ctxDraw.clearRect(0, 0, drawingCanvas.width, drawingCanvas.height);
  });

  // Download Drawing
  document.getElementById('download-drawing-btn')?.addEventListener('click', () => {
    const link = document.createElement('a');
    link.download = 'my-drawn-mood.png';
    link.href = drawingCanvas.toDataURL();
    link.click();
  });

  // Drawing Events
  const getPos = (e) => {
    const rect = drawingCanvas.getBoundingClientRect();
    if (e.touches) {
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top
      };
    }
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
  };

  const startDraw = (e) => {
    isDrawing = true;
    const pos = getPos(e);
    lastX = pos.x;
    lastY = pos.y;
  };

  const draw = (e) => {
    if (!isDrawing) return;
    e.preventDefault(); // Prevent scrolling on touch
    const pos = getPos(e);

    ctxDraw.beginPath();
    ctxDraw.moveTo(lastX, lastY);
    ctxDraw.lineTo(pos.x, pos.y);
    ctxDraw.stroke();

    lastX = pos.x;
    lastY = pos.y;
  };

  const stopDraw = () => isDrawing = false;

  // Mouse
  drawingCanvas.addEventListener('mousedown', startDraw);
  drawingCanvas.addEventListener('mousemove', draw);
  drawingCanvas.addEventListener('mouseup', stopDraw);
  drawingCanvas.addEventListener('mouseout', stopDraw);

  // Touch
  drawingCanvas.addEventListener('touchstart', startDraw, { passive: false });
  drawingCanvas.addEventListener('touchmove', draw, { passive: false });
  drawingCanvas.addEventListener('touchend', stopDraw);
}


// [Old art helpers removed - replaced by new Generative Nebula logic above]

function drawPlaceholderArt(ctx, width, height) {
  ctx.fillStyle = '#eee';
  ctx.font = '20px Inter';
  ctx.textAlign = 'center';
  ctx.fillText("Log some moods to see your art!", width / 2, height / 2);
}

// Helper function to extract user score logic (needed for other parts of script)
function getMoodScore(mood) {
  const scores = { Happy: 5, Sad: 2, Anxious: 2, Tired: 3, Angry: 2, Confused: 3 };
  return scores[mood] || 3;
}

// --- CRISIS MODAL LOGIC (Global Handlers for Robustness) ---
window.handleCrisisSafe = function () {
  console.log('Crisis: Safe clicked (Global)');
  const crisisModal = document.getElementById('crisis-modal');
  const crisisMainContent = document.getElementById('crisis-main-content');
  const crisisSecondaryContent = document.getElementById('crisis-secondary-content');

  if (crisisModal) crisisModal.classList.add('hidden');

  // Reset view
  setTimeout(() => {
    if (crisisMainContent) crisisMainContent.classList.remove('hidden');
    if (crisisSecondaryContent) crisisSecondaryContent.classList.add('hidden');
  }, 500);
}

window.handleCrisisSilent = function () {
  console.log('Crisis: Silent clicked (Global) -> Deep Chat');
  const crisisModal = document.getElementById('crisis-modal');
  const crisisMainContent = document.getElementById('crisis-main-content');
  const crisisSecondaryContent = document.getElementById('crisis-secondary-content');

  if (crisisModal) crisisModal.classList.add('hidden');

  // Reset view
  setTimeout(() => {
    if (crisisMainContent) crisisMainContent.classList.remove('hidden');
    if (crisisSecondaryContent) crisisSecondaryContent.classList.add('hidden');
  }, 500);

  // Deep Chat Msg
  setTimeout(() => {
    addMessage("I am listening. If you are comfortable, I am here to hold space for whatever you are feeling. No judgment, just presence.", 'bot');
    triggerCrisisAlert("User entered Deep Chat Mode via Crisis Modal");
  }, 600);
}

document.addEventListener('DOMContentLoaded', () => {
  // We keep event listeners as backup, but onclick in HTML is primary now.
  const crisisContactHumanBtn = document.getElementById('crisis-contact-human');
  const crisisContinueBotBtn = document.getElementById('crisis-continue-bot');

  // "Talk to Human/Admin" button
  if (crisisContactHumanBtn) {
    crisisContactHumanBtn.addEventListener('click', () => {
      alert('An admin has been notified. Please call the helplines above for immediate help.');
      triggerCrisisAlert("User requested human intervention via crisis modal");
    });
  }

  // "Continue with MoodMate" button
  if (crisisContinueBotBtn) {
    crisisContinueBotBtn.addEventListener('click', () => {
      const crisisModal = document.getElementById('crisis-modal');
      const crisisMainContent = document.getElementById('crisis-main-content');
      const crisisSecondaryContent = document.getElementById('crisis-secondary-content');

      if (crisisModal) crisisModal.classList.add('hidden');
      triggerCrisisAlert("User reported crisis but chose to continue chatting with bot");

      setTimeout(() => {
        if (crisisMainContent) crisisMainContent.classList.remove('hidden');
        if (crisisSecondaryContent) crisisSecondaryContent.classList.add('hidden');
      }, 500);

      addMessage("I'm here for you. We can talk about anything else, or just sit in silence.", 'bot');
    });
  }
});

// Helper to trigger crisis alert
async function triggerCrisisAlert(message) {
  try {
    const username = currentUser.username || 'Guest';
    await fetch('/api/alert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        message,
        type: 'MANUAL_CRISIS'
      })
    });
    console.log('Crisis alert triggered:', message);
  } catch (error) {
    console.error('Failed to trigger crisis alert:', error);
  }
}

// --- ADMIN FUNCTIONS ---
async function loadAdminAlerts() {
  try {
    const res = await fetch('/api/admin/alerts');
    const alerts = await res.json();
    const tbody = document.getElementById('alerts-body');
    tbody.innerHTML = '';

    if (alerts.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color: #888;">No alerts at this time.</td></tr>';
      notificationBadge.classList.add('hidden');
      return;
    }

    const openAlerts = alerts.filter(a => a.status === 'OPEN').length;
    if (openAlerts > 0) {
      notificationBadge.textContent = openAlerts;
      notificationBadge.classList.remove('hidden');
    } else {
      notificationBadge.classList.add('hidden');
    }

    alerts.forEach(alert => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${alert.timestamp}</td>
        <td><strong>${alert.user}</strong></td>
        <td>"${alert.message}"</td>
        <td class="status-${alert.status}">${alert.status}</td>
        <td>
          ${alert.status === 'OPEN' ? `<button onclick="resolveAlert(${alert.id})" class="resolve-btn">Resolve</button>` : '✅'}
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (error) {
    console.error('Failed to load alerts:', error);
  }
}

async function resolveAlert(id) {
  try {
    await fetch('/api/admin/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id })
    });
    loadAdminAlerts();
  } catch (error) {
    console.error('Failed to resolve alert:', error);
  }
}

// --- QUOTE LOADER ---
async function loadQuote() {
  try {
    const res = await fetch('https://zenquotes.io/api/random');
    const data = await res.json();
    const quoteInput = document.getElementById('quote-text');
    if (quoteInput && data[0]) {
      quoteInput.value = `"${data[0].q}" — ${data[0].a}`;
    }
  } catch (error) {
    console.error('Failed to load quote:', error);
    const quoteInput = document.getElementById('quote-text');
    if (quoteInput) {
      quoteInput.value = '"Take a deep breath. You are doing your best." — MoodMate';
    }
  }
}



// --- ADMIN USER MANAGEMENT ---
async function loadAllUsers() {
  try {
    const res = await fetch('/api/admin/users');
    const users = await res.json();

    const usersBody = document.getElementById('users-body');
    if (!usersBody) return;

    usersBody.innerHTML = '';

    if (!users || users.length === 0) {
      usersBody.innerHTML = '<tr><td colspan="5" style="text-align:center; color: #888;">No users found.</td></tr>';
      return;
    }

    users.forEach(user => {
      const tr = document.createElement('tr');
      const lastActive = new Date(user.lastActive).toLocaleDateString();
      const roleBadge = user.role === 'admin' ? '<span class="badge-admin">Admin</span>' : '<span class="badge-user">User</span>';

      tr.innerHTML = `
        <td>#${user.id.toString().slice(-4)}</td>
        <td><strong>${user.username}</strong></td>
        <td>${roleBadge}</td>
        <td>${user.moodCount} entries</td>
        <td>${lastActive}</td>
      `;
      usersBody.appendChild(tr);
    });
  } catch (error) {
    console.error('Failed to load users:', error);
  }
}

// Call this when admin dashboard loads
if (document.getElementById('admin-dashboard') && !document.getElementById('admin-dashboard').classList.contains('hidden')) {
  loadAllUsers();
}

// --- UNIFIED NAVIGATION LOGIC (SPA) ---
const views = {
  dashboard: document.getElementById('view-dashboard'),
  analytics: document.getElementById('view-analytics'),
  'mood-art': document.getElementById('view-mood-art'),
  capsules: document.getElementById('view-capsules'),
  resources: document.getElementById('view-resources')
};

function switchView(targetId) {
  // Hide all views
  Object.values(views).forEach(el => {
    if (el) el.classList.add('hidden');
  });

  // Show target view
  const targetView = views[targetId];
  if (targetView) {
    targetView.classList.remove('hidden');
  }

  // Update Navbar Active State
  document.querySelectorAll('.app-navbar .nav-link').forEach(link => {
    if (link.dataset.target === targetId) {
      link.classList.add('active');
    } else {
      link.classList.remove('active');
    }
  });

  // Trigger specific view logic
  if (targetId === 'analytics') {
    if (typeof renderAnalytics === 'function') renderAnalytics();
  } else if (targetId === 'capsules') {
    loadCapsules();
  } else if (targetId === 'resources') {
    initResources();
  } else if (targetId === 'mood-art') {
    generateMoodArt();
  }
}

// Bind Navigation Links
document.addEventListener('DOMContentLoaded', () => {
  const navLinks = document.querySelectorAll('.app-navbar .nav-link');
  navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const target = link.dataset.target;
      if (target) switchView(target);
    });
  });

  // Logout Handlers
  const logoutBtns = document.querySelectorAll('.navbar-logout-btn');
  logoutBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      location.reload(); // Simple logout for now
    });
  });

  // Initial Load - Check for capsule button
  const sealBtn = document.getElementById('seal-capsule-btn');
  if (sealBtn) {
    sealBtn.addEventListener('click', createCapsule);
  }

  // Check for regenerate art button within the art view
  const regenArtBtn = document.getElementById('generate-art-btn');
  if (regenArtBtn) {
    regenArtBtn.addEventListener('click', generateMoodArt);
  }
});


// --- CAPSULE LOGIC ---
async function createCapsule() {
  const moodTrigger = document.getElementById('capsule-mood-trigger').value;
  const message = document.getElementById('capsule-message').value;

  if (!message.trim()) {
    alert("Please write a message for your future self.");
    return;
  }

  try {
    const username = currentUser ? currentUser.username : 'Guest'; // Fallback

    // Mock API call for now or real one if backend exists
    const res = await fetch('/api/capsule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: username,
        message,
        triggerMood: moodTrigger
      })
    });

    if (res.ok) {
      alert('Capsule Sealed! It will unlock when you feel ' + moodTrigger);
      document.getElementById('capsule-message').value = '';
    } else {
      alert('Failed to seal capsule.');
    }
  } catch (e) {
    console.error("Capsule error", e);
    // Fallback for demo without backend
    alert('Capsule Sealed! (Local Demo)');
  }
}

async function loadCapsules() {
  const container = document.getElementById('unlocked-capsules-list');
  if (!container) return;

  try {
    const username = currentUser ? currentUser.username : localStorage.getItem('username'); // Persistence check
    if (!username) return;

    const res = await fetch(`/api/capsule/${username}`);
    const data = await res.json(); // returns array

    // Filter only unlocked capsules for this view (UPDATED: Show ALL capsules)
    const allCapsules = Array.isArray(data) ? data : [];

    if (allCapsules.length > 0) {
      container.innerHTML = allCapsules.map(c => {
        const isLocked = !c.isUnlocked;
        const statusClass = isLocked ? 'locked' : 'unlocked';
        const statusText = isLocked ? '🔒 Locked' : '🔓 Unlocked';
        const messageContent = isLocked
          ? `<span class="blurred-text">This message is sealed until you feel ${c.triggerMood}.</span>`
          : `"${c.message}"`;

        return `
                <div class="capsule-card ${statusClass}">
                    <div class="capsule-header">
                        <span class="capsule-mood-badge">${c.triggerMood}</span>
                        <span class="capsule-date">${new Date(c.createdAt).toLocaleDateString()}</span>
                    </div>
                    <div class="capsule-body">
                        <p class="capsule-content">${messageContent}</p>
                    </div>
                    <div class="capsule-footer">
                        <span class="unlock-status">${statusText}</span>
                    </div>
                </div>
            `;
      }).join('');
    } else {
      container.innerHTML = `
        <div class="empty-capsules">
            <span style="font-size: 2rem; opacity: 0.5;">📝</span>
            <p>No capsules created yet.</p>
            <small style="color: rgba(255,255,255,0.4);">Write a note to your future self above.</small>
        </div>
      `;
    }
  } catch (e) {
    console.error("Load capsules error", e);
  }
}


// --- RESOURCES LOGIC (Migrated from resources-nav.js) ---
function initResources() {
  // Music Tabs
  const musicTabs = document.querySelectorAll('.music-tab');
  const musicFrame = document.getElementById('music-frame');
  const tracks = {
    focus: 'jfKfPfyJRdk',
    relax: '7NOSDKb0HlU',
    sleep: '4xDzrJKXOOY'
  };

  musicTabs.forEach(tab => {
    tab.onclick = () => { // Use onclick to avoid duplicate listeners
      musicTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const key = tab.dataset.track;
      if (musicFrame && tracks[key]) {
        musicFrame.src = `https://www.youtube-nocookie.com/embed/${tracks[key]}?controls=0`;
      }
    };
  });

  // Anchor Word
  const savedAnchor = localStorage.getItem('anchorWord');
  const display = document.getElementById('current-anchor-display');
  const inputCont = document.querySelector('.anchor-input-container');
  const wordText = document.getElementById('anchor-word-text');

  if (savedAnchor && wordText) {
    wordText.textContent = savedAnchor;
    if (inputCont) inputCont.classList.add('hidden');
    if (display) display.classList.remove('hidden');
  }

  const saveBtn = document.getElementById('save-anchor-btn');
  if (saveBtn) {
    saveBtn.onclick = () => {
      const val = document.getElementById('anchor-input').value;
      if (val) {
        localStorage.setItem('anchorWord', val);
        if (wordText) wordText.textContent = val;
        if (inputCont) inputCont.classList.add('hidden');
        if (display) display.classList.remove('hidden');
      }
    };
  }

  const editBtn = document.getElementById('edit-anchor-btn');
  if (editBtn) {
    editBtn.onclick = () => {
      if (display) display.classList.add('hidden');
      if (inputCont) inputCont.classList.remove('hidden');
    };
  }
}
