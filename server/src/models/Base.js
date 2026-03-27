const mongoose = require('mongoose');

const buildQueueItemSchema = new mongoose.Schema({
  buildingType: { type: String, required: true },
  startTime:    { type: Date, required: true },
  finishTime:   { type: Date, required: true },
}, { _id: false });

const baseSchema = new mongoose.Schema({
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  position: {
    x: { type: Number, required: true },
    y: { type: Number, required: true },
  },
  level: {
    type: Number,
    default: 1,
  },
  defensiveArmor: {
    type: Number,
    default: 80, // matches HQ armor from constants
  },
  health: {
    type: Number,
    default: 5000,
  },
  maxHealth: {
    type: Number,
    default: 5000,
  },
  barracksCount: { type: Number, default: 0 },
  factoryCount:  { type: Number, default: 0 },
  wallCount:     { type: Number, default: 0 },
  buildingQueue: [buildQueueItemSchema],
  sectorId: {
    type: String,
    required: true,
    index: true,
  },
}, { timestamps: true });

module.exports = mongoose.model('Base', baseSchema);
