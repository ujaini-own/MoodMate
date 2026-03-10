const mongoose = require('mongoose');

const AlertSchema = new mongoose.Schema({
    user: { type: String, required: true },
    message: { type: String, required: true },
    status: { type: String, default: 'OPEN' }, // OPEN, RESOLVED
    type: { type: String, default: 'MANUAL' },
    timestamp: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Alert', AlertSchema);
