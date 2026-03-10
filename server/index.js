// server/index.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose'); // New: Mongoose
// Fix for node-fetch v3 in CommonJS
const fetch = (...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args));
const MOODMATE_SYSTEM_PROMPT = require('./systemPrompt');
const Sentiment = require('sentiment');
const sentiment = new Sentiment();

const path = require('path');

// Models
const User = require('./models/User');
const Mood = require('./models/Mood');
const Alert = require('./models/Alert');
const Progress = require('./models/Progress');
const Capsule = require('./models/Capsule'); // New: Time Capsule

// Database Connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/moodmate')
  .then(() => console.log('✅ Connected to MongoDB'))
  .catch(err => console.error('❌ MongoDB Connection Error:', err));

const app = express();
const http = require('http');
const server = http.createServer(app);
const { Server } = require('socket.io');
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());
app.use(express.static('../public')); // Serve frontend files

// WebSocket Connection Handler
io.on('connection', (socket) => {
  console.log('🔌 Client connected:', socket.id);

  socket.on('admin-join', () => {
    socket.join('admins');
    console.log('👮 Admin joined monitoring room');
  });

  socket.on('disconnect', () => {
    console.log('🔌 Client disconnected:', socket.id);
  });
});

// Startup Log
console.log('-------------------------------------------');
console.log('🚀 MoodMate Server Starting...');
console.log('📝 Code Version: MONGODB INTEGRATED');
console.log('-------------------------------------------');

// --- AUTH ROUTES ---

// POST /api/register
app.post('/api/register', async (req, res) => {
  try {
    const { username, password, contact } = req.body;

    const existingUser = await User.findOne({ username });
    if (existingUser) {
      return res.status(400).json({ error: "Username already exists" });
    }

    // In a real app, hash password!
    const newUser = new User({
      username,
      password,
      contact: contact || "Not provided"
    });

    await newUser.save();

    // Initialize Progress
    const newProgress = new Progress({ userId: username });
    await newProgress.save();

    res.json({ success: true, user: { username: newUser.username, role: newUser.role } });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: "Server error" });
  }
});

// POST /api/login
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await User.findOne({ username, password }); // Plain text check for now

    if (user) {
      res.json({ success: true, user: { id: user._id, username: user.username, role: user.role } });
    } else {
      res.status(401).json({ error: "Invalid credentials" });
    }
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: "Server error" });
  }
});

// --- ADMIN ROUTES ---

// GET /api/admin/alerts
app.get('/api/admin/alerts', async (req, res) => {
  try {
    const alerts = await Alert.find().sort({ timestamp: -1 });
    res.json(alerts.map(a => ({
      id: a._id,
      user: a.user,
      message: a.message,
      timestamp: a.timestamp.toLocaleString(),
      status: a.status,
      type: a.type
    })));
  } catch (error) {
    console.error('Fetch alerts error:', error);
    res.status(500).json({ error: "Server error" });
  }
});

// POST /api/admin/resolve
app.post('/api/admin/resolve', async (req, res) => {
  try {
    const { id } = req.body;
    const alert = await Alert.findById(id);

    if (alert) {
      alert.status = "Resolved";
      await alert.save();
      res.json({ success: true });
    } else {
      res.status(404).json({ error: "Alert not found" });
    }
  } catch (error) {
    console.error('Resolve alert error:', error);
    res.status(500).json({ error: "Server error" });
  }
});

// GET /api/admin/users - Get all users with statistics
app.get('/api/admin/users', async (req, res) => {
  try {
    const users = await User.find();

    // This is inefficient for large datasets, but fine for now
    const userList = await Promise.all(users.map(async (user) => {
      const moodCount = await Mood.countDocuments({ userId: user.username });
      const lastMood = await Mood.findOne({ userId: user.username }).sort({ timestamp: -1 });

      let lastActive = 'Never';
      if (lastMood) {
        const diffMs = new Date() - lastMood.timestamp;
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 60) {
          lastActive = `${diffMins} min${diffMins !== 1 ? 's' : ''} ago`;
        } else if (diffHours < 24) {
          lastActive = `${diffHours} hour${diffHours !== 1 ? 's' : ''} ago`;
        } else {
          lastActive = `${diffDays} day${diffDays !== 1 ? 's' : ''} ago`;
        }
      }

      return {
        id: user._id,
        username: user.username,
        role: user.role,
        moodCount: moodCount,
        lastActive: lastActive
      };
    }));

    res.json(userList);
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// API Route: Chat with MoodMate (Updated to keep async flow)
app.post('/api/chat', async (req, res) => {
  const { message, username } = req.body;
  console.log(`📩 Received message from ${username || 'Guest'}: "${message}"`);

  // Check AI service availability
  const apiKey = process.env.OPENAI_API_KEY;
  const useOpenAI = apiKey && !apiKey.includes('YOUR_OPENAI_API_KEY');

  if (!useOpenAI) {
    console.log('🧠 Using Advanced AI Intelligence (Hugging Face + Local NLP)');
    const { reply, crisis } = await getHybridResponse(message, username);
    // Natural response timing for premium feel
    await new Promise(resolve => setTimeout(resolve, 600 + Math.random() * 400));
    return res.json({ reply, crisis });
  }

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-3.5-turbo',
        messages: [
          { role: 'system', content: MOODMATE_SYSTEM_PROMPT },
          { role: 'user', content: message }
        ],
        temperature: 0.7,
      }),
    });

    const data = await response.json();
    if (data.error) {
      console.error("OpenAI API returned error:", data.error);
      throw new Error(data.error.message);
    }

    const reply = data.choices?.[0]?.message?.content || 'I am listening...';
    res.json({ reply, crisis: false });
  } catch (error) {
    console.error('❌ Error handling chat:', error.message);
    // Fallback to demo mode on error so the user never sees "Server error"
    const { reply, crisis } = await getHybridResponse(message, username);
    res.json({ reply, crisis });
  }
});

const MAX_RETRIES = 3;

// Helper: Query Hugging Face API
async function queryHuggingFace(model, inputs) {
  if (!process.env.HF_API_TOKEN || process.env.HF_API_TOKEN.includes('YOUR_HUGGINGFACE_TOKEN')) {
    throw new Error("No HF Token");
  }

  const response = await fetch(`https://api-inference.huggingface.co/models/${model}`, {
    headers: {
      Authorization: `Bearer ${process.env.HF_API_TOKEN}`,
      "Content-Type": "application/json",
    },
    method: "POST",
    body: JSON.stringify({ inputs }),
  });

  if (!response.ok) {
    throw new Error(`HF API Error: ${response.statusText}`);
  }
  return await response.json();
}

// Advanced Hybrid AI Logic
async function getHybridResponse(input, username = "Guest") {
  const lowerInput = input.toLowerCase();
  let replyText = "";

  // 1. SAFETY & CRISIS CHECK + LOGGING
  if (lowerInput.includes('die') || lowerInput.includes('kill') || lowerInput.includes('suicide') || lowerInput.includes('end it')) {

    // CREATE ALERT IN DB
    const newAlert = new Alert({
      user: username,
      message: input,
      status: "OPEN"
    });
    await newAlert.save();

    // Broadcast to all connected admins via WebSocket
    const alertData = {
      id: newAlert._id,
      user: newAlert.user,
      message: newAlert.message,
      timestamp: newAlert.timestamp.toLocaleString(),
      status: newAlert.status
    };

    io.to('admins').emit('new-crisis-alert', alertData);
    console.log('🚨 Crisis alert broadcasted to admins:', alertData);

    return {
      reply: "I hear that you are in a lot of pain right now. Please know that you are not alone. <br><br>I have alerted a support admin to check on you. Please stay safe.",
      crisis: true
    };
  }

  // Normal Logic Wrapper
  try {
    // 2. Try Hugging Face (True AI)
    if (process.env.HF_API_TOKEN && !process.env.HF_API_TOKEN.includes('YOUR_HUGGINGFACE_TOKEN')) {
      console.log("🧠 Querying Hugging Face Emotion Model...");
      const emotionData = await queryHuggingFace("SamLowe/roberta-base-go_emotions", input);

      // Extract top emotion
      const topEmotion = (Array.isArray(emotionData) && emotionData[0] && emotionData[0][0]) ? emotionData[0][0].label : 'neutral';
      console.log(`💡 Detected Emotion: ${topEmotion}`);

      console.log("💬 Querying Hugging Face BlenderBot...");
      const chatData = await queryHuggingFace("facebook/blenderbot-400M-distill", {
        past_user_inputs: [],
        generated_responses: [],
        text: input
      });

      let botReply = "I'm here with you.";
      if (chatData.generated_text) botReply = chatData.generated_text;
      else if (Array.isArray(chatData) && chatData[0] && chatData[0].generated_text) botReply = chatData[0].generated_text;

      // Enhanced emotion-based responses with premium feel
      let flavor = "";
      if (topEmotion === 'sadness' || topEmotion === 'grief' || topEmotion === 'remorse') {
        flavor = "<br><br>I can sense the weight you're carrying. Remember, it's okay to feel this way—your emotions are valid. Would you like to try a gentle breathing exercise? Sometimes grounding ourselves in the present moment can offer a bit of relief.";
      } else if (topEmotion === 'confusion' || topEmotion === 'nervousness' || topEmotion === 'fear') {
        flavor = "<br><br>I notice there's a lot swirling in your mind right now. When things feel overwhelming, it can help to focus on just one small, manageable thing. What's one tiny step you could take right now to feel a bit more grounded?";
      } else if (topEmotion === 'joy' || topEmotion === 'excitement' || topEmotion === 'gratitude') {
        flavor = "<br><br>I love seeing this positive energy from you! These moments of lightness are so important—hold onto that feeling. What's bringing you joy today?";
      } else if (topEmotion === 'anger' || topEmotion === 'annoyance' || topEmotion === 'disapproval') {
        flavor = "<br><br>I hear the frustration in your words. It's completely natural to feel this way. Sometimes acknowledging our anger is the first step to understanding what we truly need. What do you think is at the heart of this feeling?";
      } else if (topEmotion === 'anxiety' || topEmotion === 'nervousness') {
        flavor = "<br><br>Anxiety can feel so consuming. Remember to breathe—you're safe in this moment. Let's take this one step at a time together.";
      } else if (topEmotion === 'love' || topEmotion === 'caring') {
        flavor = "<br><br>The warmth in your words is beautiful. Connection and care are such powerful forces in our lives.";
      }

      replyText = `${botReply}${flavor}`;
    } else {
      throw new Error("No Token");
    }
  } catch (error) {
    console.error("⚠️ HF API Failed (Falling back to enhanced local):", error.message);
    // 3. Enhanced Fallback: Sophisticated Local Logic
    console.log("🎯 Using Enhanced Local Intelligence");
    const result = sentiment.analyze(input);
    const score = result.score;

    // More sophisticated pattern matching
    if (lowerInput.includes('anxious') || lowerInput.includes('worried') || lowerInput.includes('nervous')) {
      replyText = "Anxiety can feel overwhelming, but you're taking a brave step by acknowledging it. Let's work through this together—what's weighing most heavily on your mind right now?";
    } else if (lowerInput.includes('sad') || lowerInput.includes('depressed') || lowerInput.includes('down')) {
      replyText = "I hear the sadness in your words, and I want you to know that what you're feeling is valid. You don't have to face this alone. Sometimes, just naming our emotions can help us understand them better.";
    } else if (lowerInput.includes('happy') || lowerInput.includes('great') || lowerInput.includes('good')) {
      replyText = "It's wonderful to hear that you're feeling positive! These moments of joy are precious—what's contributing to this good feeling today?";
    } else if (lowerInput.includes('angry') || lowerInput.includes('frustrated') || lowerInput.includes('mad')) {
      replyText = "I can sense your frustration, and that's completely understandable. Anger often signals that something important to us isn't being honored. What do you think is at the core of this feeling?";
    } else if (lowerInput.includes('how') || lowerInput.includes('what') || lowerInput.includes('help')) {
      replyText = "That's a meaningful question you're asking. While I'm here to support you, I believe the answers often lie within us. When we feel stuck, finding one small thing we can control can make a difference. What's one tiny step you could take right now?";
    } else if (lowerInput.includes('thank') || lowerInput.includes('appreciate')) {
      replyText = "Your gratitude means a lot. I'm here for you whenever you need support. Remember, taking care of your mental health is one of the most important things you can do.";
    } else if (score < -2) {
      replyText = "I can feel the heaviness in your words. You don't have to carry this weight alone—I'm here with you. Would you like to talk more about what you're experiencing?";
    } else if (score > 2) {
      replyText = "There's a beautiful lightness in what you're sharing. Hold onto that feeling—these positive moments are so valuable for our wellbeing.";
    } else {
      replyText = "I'm here, listening to you. Your thoughts and feelings matter. Imagine them as passing clouds—you are the vast, steady sky beneath. What would you like to explore together?";
    }
  }

  return { reply: replyText, crisis: false };
}

// API Route: Get Daily MoodMate Quote
app.get('/api/quote', async (req, res) => {
  try {
    // Fetch a random inspirational quote
    const response = await fetch('https://zenquotes.io/api/random');
    const data = await response.json();

    // ZenQuotes returns an array with one object
    if (data && data.length > 0) {
      res.json({
        q: data[0].q, // Quote text
        a: data[0].a  // Author
      });
    } else {
      res.status(404).json({ error: 'No quote found' });
    }
  } catch (error) {
    console.error('Quote API Error:', error.message);
    // Silent fail for quote is fine, frontend has default
    res.status(500).json({ error: 'Failed to fetch quote' });
  }
});

// --- MOOD TRACKING & ANALYTICS ROUTES ---

// POST /api/alert - Manually trigger a crisis alert
app.post('/api/alert', async (req, res) => {
  const { username, message, type } = req.body;

  if (!username || !message) {
    return res.status(400).json({ error: 'Missing fields' });
  }

  try {
    const newAlert = new Alert({
      user: username,
      message: message,
      status: "OPEN",
      type: type || 'MANUAL'
    });

    await newAlert.save();

    // Broadcast to admins
    const alertData = {
      id: newAlert._id,
      user: newAlert.user,
      message: newAlert.message,
      timestamp: newAlert.timestamp.toLocaleString(),
      status: newAlert.status,
      type: newAlert.type
    };

    io.to('admins').emit('new-crisis-alert', alertData);
    console.log('🚨 Manual Crisis Alert:', alertData);
    res.json({ success: true, alert: alertData });
  } catch (err) {
    console.error("Alert Error:", err);
    res.status(500).json({ error: "Failed to create alert" });
  }
});

// POST /api/mood - Log a mood selection
app.post('/api/mood', async (req, res) => {
  const { userId, mood, message } = req.body;

  try {
    const moodEntry = new Mood({
      userId,
      mood,
      message: message || ''
    });
    await moodEntry.save();

    // Check for Time Capsules to unlock
    const capsulesToUnlock = await Capsule.find({
      userId,
      triggerMood: mood,
      isUnlocked: false
    });

    let unlockedCapsules = [];
    if (capsulesToUnlock.length > 0) {
      for (const capsule of capsulesToUnlock) {
        capsule.isUnlocked = true;
        capsule.unlockedAt = new Date();
        await capsule.save();
        unlockedCapsules.push(capsule);
      }
      console.log(`🔓 Unlocked ${unlockedCapsules.length} capsules for ${userId}`);
    }

    // Update progress (check-in streak)
    await updateProgress(userId);

    res.json({ success: true, mood: moodEntry, unlockedCapsules });
  } catch (err) {
    console.error("Mood Log Error:", err);
    res.status(500).json({ error: "Failed to log mood" });
  }
});

// --- TIME CAPSULE ROUTES ---

// POST /api/capsule - Create a new time capsule
app.post('/api/capsule', async (req, res) => {
  const { userId, message, triggerMood } = req.body;
  if (!userId || !message || !triggerMood) {
    return res.status(400).json({ error: "Missing fields" });
  }

  try {
    const newCapsule = new Capsule({
      userId,
      message,
      triggerMood
    });
    await newCapsule.save();
    res.json({ success: true, capsule: newCapsule });
  } catch (err) {
    console.error("Create Capsule Error:", err);
    res.status(500).json({ error: "Failed to create capsule" });
  }
});

// GET /api/capsules/:userId - Get all capsules for a user
app.get('/api/capsules/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const capsules = await Capsule.find({ userId }).sort({ createdAt: -1 });
    res.json(capsules);
  } catch (err) {
    console.error("Fetch Capsules Error:", err);
    res.status(500).json({ error: "Failed to fetch capsules" });
  }
});

// --- NEW FEATURES: EMOTION CHART & VOICE ---

// POST /api/emotion - Analyze detailed emotions
app.post('/api/emotion', async (req, res) => {
  try {
    const { text } = req.body;
    if (!text) return res.status(400).json({ error: 'Text required' });

    const HF_TOKEN = process.env.HF_API_TOKEN;
    let emotions = [];

    // 1. Try Hugging Face API
    if (HF_TOKEN) {
      try {
        const response = await fetch(
          "https://api-inference.huggingface.co/models/SamLowe/roberta-base-go_emotions",
          {
            headers: { Authorization: `Bearer ${HF_TOKEN}` },
            method: "POST",
            body: JSON.stringify({ inputs: text }),
          }
        );
        const result = await response.json();
        // HF returns [[{label, score}, ...]]
        if (Array.isArray(result) && result[0] && Array.isArray(result[0])) {
          emotions = result[0]; // Top emotions
        }
      } catch (hfError) {
        console.error("HF API Error:", hfError.message);
      }
    }

    // 2. Local Fallback (Smart Mock) if HF fails or no token
    if (emotions.length === 0) {
      const sentimentResult = sentiment.analyze(text);
      const score = sentimentResult.score;

      // Map sentiment to emotion probabilities
      // Base: Neutral
      let joy = 0.1, sadness = 0.1, anger = 0.05, fear = 0.05, surprise = 0.1, neutral = 0.6;

      if (score > 2) { joy = 0.8; neutral = 0.2; }
      else if (score > 0) { joy = 0.5; surprise = 0.2; neutral = 0.3; }
      else if (score < -2) { sadness = 0.6; anger = 0.3; neutral = 0.1; }
      else if (score < 0) { sadness = 0.4; fear = 0.2; neutral = 0.4; }

      // Add simple keyword detection for nuance
      const lower = text.toLowerCase();
      if (lower.includes('wow') || lower.includes('omg')) surprise += 0.4;
      if (lower.includes('hate') || lower.includes('furious')) anger += 0.5;
      if (lower.includes('scared') || lower.includes('anxious')) fear += 0.5;

      // Normalize
      const total = joy + sadness + anger + fear + surprise + neutral;
      emotions = [
        { label: 'joy', score: joy / total },
        { label: 'sadness', score: sadness / total },
        { label: 'anger', score: anger / total },
        { label: 'fear', score: fear / total },
        { label: 'surprise', score: surprise / total },
        { label: 'neutral', score: neutral / total },
      ].sort((a, b) => b.score - a.score);
    }

    res.json({ success: true, emotions });
  } catch (error) {
    console.error('Emotion analysis failed:', error);
    res.status(500).json({ error: 'Failed to analyze emotion' });
  }
});

// GET /api/user/dna/:username - Get Emotional DNA Profile
app.get('/api/user/dna/:username', async (req, res) => {
  try {
    const { username } = req.params;

    // Fetch moods for this user
    // Note: userId is stored as username string in Mood model for now
    const moods = await Mood.find({ userId: username });

    if (moods.length < 3) {
      return res.json({
        velocity: "Not enough data",
        signature: "Developing...",
        resonance: "Developing...",
        weather: "Clear",
        pattern: "Start logging moods to build your DNA."
      });
    }

    // Categories
    const NEGATIVE_MOODS = ['Sad', 'Heavy', 'Anxious', 'Tired', 'Angry', 'Frustrated', 'Confused', 'Lonely', 'Grief', 'Fear'];
    const POSITIVE_MOODS = ['Happy', 'Excited', 'Calm', 'Grateful', 'Optimistic', 'Love', 'Joy', 'Relief'];

    // 1. Stress Signature (Most frequent negative mood)
    const negativeCounts = {};
    moods.forEach(m => {
      if (NEGATIVE_MOODS.includes(m.mood)) {
        negativeCounts[m.mood] = (negativeCounts[m.mood] || 0) + 1;
      }
    });
    // Check if empty
    let signature = 'None';
    if (Object.keys(negativeCounts).length > 0) {
      signature = Object.keys(negativeCounts).reduce((a, b) => negativeCounts[a] > negativeCounts[b] ? a : b);
    }

    // 2. Resonance (Most frequent positive mood)
    const positiveCounts = {};
    moods.forEach(m => {
      if (POSITIVE_MOODS.includes(m.mood)) {
        positiveCounts[m.mood] = (positiveCounts[m.mood] || 0) + 1;
      }
    });

    let resonance = 'Neutral';
    if (Object.keys(positiveCounts).length > 0) {
      resonance = Object.keys(positiveCounts).reduce((a, b) => positiveCounts[a] > positiveCounts[b] ? a : b);
    }

    // 3. Emotional Velocity (Avg time from Negative -> Positive)
    let totalRecoveryTime = 0;
    let recoveryCount = 0;
    let sortedMoods = moods.sort((a, b) => a.timestamp - b.timestamp);

    for (let i = 0; i < sortedMoods.length - 1; i++) {
      const current = sortedMoods[i];
      const next = sortedMoods[i + 1];
      if (NEGATIVE_MOODS.includes(current.mood) && POSITIVE_MOODS.includes(next.mood)) {
        const diffMs = next.timestamp - current.timestamp;
        totalRecoveryTime += diffMs;
        recoveryCount++;
      }
    }

    let velocity = "Variable";
    if (recoveryCount > 0) {
      const avgMs = totalRecoveryTime / recoveryCount;
      const avgHours = avgMs / 3600000;
      if (avgHours < 1) velocity = "Rapid (Under 1h)";
      else if (avgHours < 24) velocity = "Steady (Within a day)";
      else velocity = "Deep Processing (> 24h)";
    }

    // 4. Emotional Weather Forecast (Based on last 3 moods)
    const recent = sortedMoods.slice(-3);
    let score = 0;
    recent.forEach(m => {
      if (POSITIVE_MOODS.includes(m.mood)) score += 1;
      else if (NEGATIVE_MOODS.includes(m.mood)) score -= 1;
    });

    let weather = "Partly Cloudy";
    if (score >= 2) weather = "Sunny & Clear";
    else if (score <= -2) weather = "Overcast / Heavy";
    else if (Math.abs(score) < 2 && recent.length === 3) weather = "Variable / Turbulent";

    const pattern = `You tend to default to ${signature !== 'None' ? signature : 'Balance'} under stress, but ${resonance !== 'Neutral' ? resonance : 'Calmness'} restores you.`;

    res.json({
      velocity,
      signature: signature !== 'None' ? signature : 'Balanced',
      resonance: resonance !== 'Neutral' ? resonance : 'Calm',
      weather,
      pattern
    });
  } catch (error) {
    console.error('Error in DNA endpoint:', error);
    res.status(500).json({ error: 'Failed to calculate DNA' });
  }
});

// GET /api/analytics/:userId - Get mood history for analytics
app.get('/api/analytics/:userId', async (req, res) => {
  const { userId } = req.params;

  try {
    const userMoods = await Mood.find({ userId }).sort({ timestamp: 1 }); // Oldest first for history chart? usually charts want chronological

    // Calculate mood distribution
    const moodCounts = {};
    userMoods.forEach(m => {
      moodCounts[m.mood] = (moodCounts[m.mood] || 0) + 1;
    });

    // --- PATTERN ANALYSIS ---
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const timeSlots = { Morning: 0, Afternoon: 0, Evening: 0, Night: 0 };
    const daySentiments = {}; // { 0: { total: 0, count: 0 }, ... }

    userMoods.forEach(m => {
      const date = new Date(m.timestamp);
      const dayIndex = date.getDay();
      const hour = date.getHours();

      // Time Slot
      if (hour >= 5 && hour < 12) timeSlots.Morning++;
      else if (hour >= 12 && hour < 17) timeSlots.Afternoon++;
      else if (hour >= 17 && hour < 22) timeSlots.Evening++;
      else timeSlots.Night++;

      // Day Sentiment
      if (!daySentiments[dayIndex]) daySentiments[dayIndex] = { total: 0, count: 0 };
      daySentiments[dayIndex].total += getMoodValue(m.mood);
      daySentiments[dayIndex].count++;
    });

    // Best & Worst Day
    let bestDay = 'N/A';
    let worstDay = 'N/A';
    let maxAvg = -1;
    let minAvg = 10;

    Object.keys(daySentiments).forEach(d => {
      const avg = daySentiments[d].total / daySentiments[d].count;
      if (avg > maxAvg) { maxAvg = avg; bestDay = days[d]; }
      if (avg < minAvg) { minAvg = avg; worstDay = days[d]; }
    });

    // Best Time
    const bestTime = Object.keys(timeSlots).reduce((a, b) => timeSlots[a] > timeSlots[b] ? a : b);

    res.json({
      history: userMoods.slice(-30), // Last 30 entries
      distribution: moodCounts,
      totalEntries: userMoods.length,
      insights: {
        bestDay: bestDay,
        worstDay: worstDay,
        bestTime: bestTime,
        totalLogged: userMoods.length,
        timeDistribution: timeSlots
      }
    });
  } catch (err) {
    console.error("Analytics Error:", err);
    res.status(500).json({ error: "Server Error" });
  }
});

function getMoodValue(mood) {
  const map = {
    'Happy': 5, 'Excited': 5, 'Proud': 5, 'Grateful': 5, 'Love': 5,
    'Calm': 4, 'Relaxed': 4,
    'Neutral': 3,
    'Tired': 2, 'Confused': 2, 'Bored': 2,
    'Sad': 1, 'Anxious': 1, 'Angry': 1, 'Lonely': 1, 'Fear': 1
  };
  return map[mood] || 3;
}

// GET /api/progress/:userId - Get gamification progress
app.get('/api/progress/:userId', async (req, res) => {
  const { userId } = req.params;

  try {
    let userProgress = await Progress.findOne({ userId });

    if (!userProgress) {
      // Create if not exists (should have been created on register, but safe fallback)
      userProgress = new Progress({ userId });
      await userProgress.save();
    }

    res.json({
      streak: userProgress.streak,
      lastCheckIn: userProgress.lastCheckIn,
      totalCheckIns: userProgress.totalCheckIns,
      badges: userProgress.badges,
      level: userProgress.level,
      xp: userProgress.xp
    });
  } catch (err) {
    console.error("Progress Error:", err);
    res.status(500).json({ error: "Server Error" });
  }
});

// Helper: Update user progress
async function updateProgress(userId) {
  try {
    let user = await Progress.findOne({ userId });

    if (!user) {
      user = new Progress({ userId });
    }

    const now = new Date();
    const lastCheckIn = user.lastCheckIn ? new Date(user.lastCheckIn) : null;

    // Check streak
    if (lastCheckIn) {
      const daysDiff = Math.floor((now - lastCheckIn) / (1000 * 60 * 60 * 24));
      if (daysDiff === 1) {
        user.streak += 1;
      } else if (daysDiff > 1) {
        user.streak = 1; // Reset streak
      }
    } else {
      user.streak = 1;
    }

    user.lastCheckIn = now;
    user.totalCheckIns += 1;
    user.xp += 10;
    user.level = Math.floor(user.xp / 100) + 1;

    // Award badges
    if (user.totalCheckIns === 1 && !user.badges.includes('first_step')) {
      user.badges.push('first_step');
    }
    if (user.streak === 7 && !user.badges.includes('week_warrior')) {
      user.badges.push('week_warrior');
    }
    if (user.totalCheckIns === 10 && !user.badges.includes('open_heart')) {
      user.badges.push('open_heart');
    }
    if (user.streak === 30 && !user.badges.includes('resilient')) {
      user.badges.push('resilient');
    }

    await user.save();
    console.log("Progress Updated for:", userId);
  } catch (err) {
    console.error("Progress Update Failed:", err);
  }
}

server.listen(PORT, () => {
  console.log(`✅ MoodMate Server (WebSocket + Analytics + MongoDB) running at http://localhost:${PORT}`);
});
