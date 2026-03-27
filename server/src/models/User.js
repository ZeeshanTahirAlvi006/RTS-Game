const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    minlength: 3,
    maxlength: 24,
  },
  passwordHash: {
    type: String,
    required: true,
  },
  gold: {
    type: Number,
    default: 500, // starting gold
  },
  xp: {
    type: Number,
    default: 0,
  },
  lastResourceClaim: {
    type: Date,
    default: Date.now,
  },
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
