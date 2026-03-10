const mongoose = require('mongoose');

const ProgressSchema = new mongoose.Schema({
    userId: { type: String, required: true, unique: true },
    streak: { type: Number, default: 0 },
    lastCheckIn: { type: Date },
    totalCheckIns: { type: Number, default: 0 },
    level: { type: Number, default: 1 },
    xp: { type: Number, default: 0 },
    badges: [{ type: String }]
});

module.exports = mongoose.model('Progress', ProgressSchema);
