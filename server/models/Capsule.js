const mongoose = require('mongoose');

const CapsuleSchema = new mongoose.Schema({
    userId: { type: String, required: true },
    message: { type: String, required: true },
    triggerMood: { type: String, required: true }, // The mood that unlocks this message
    isUnlocked: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
    unlockedAt: { type: Date }
});

module.exports = mongoose.model('Capsule', CapsuleSchema);
