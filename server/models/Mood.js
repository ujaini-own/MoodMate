const mongoose = require('mongoose');

const MoodSchema = new mongoose.Schema({
    userId: { type: String, required: true }, // Keeping as String to match current username-based linking
    mood: { type: String, required: true },
    message: { type: String },
    timestamp: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Mood', MoodSchema);
