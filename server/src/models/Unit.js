const mongoose = require('mongoose');

const unitSchema = new mongoose.Schema({
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  type: {
    type: String,
    enum: ['Tank', 'Plane', 'Artillery'],
    required: true,
  },
  currentPos: {
    x: { type: Number, required: true },
    y: { type: Number, required: true },
  },
  targetPos: {
    x: { type: Number, default: null },
    y: { type: Number, default: null },
  },
  departureTime: {
    type: Date,
    default: null,
  },
  arrivalTime: {
    type: Date,
    default: null,
  },
  health: {
    type: Number,
    required: true,
  },
  attack: {
    type: Number,
    required: true,
  },
  armor: {
    type: Number,
    required: true,
  },
  speed: {
    type: Number,
    required: true,
  },
  sectorId: {
    type: String,
    required: true,
    index: true,
  },
}, { timestamps: true });

module.exports = mongoose.model('Unit', unitSchema);
