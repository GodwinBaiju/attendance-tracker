const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema({
  empId: {
    type: String,
    required: true,
  },
  empName: {
    type: String,
    default: '',
  },
  date: {
    type: String,
    required: true,
  },
  checkInTime: {
    type: String,
    required: true,
  },
  checkInTimestamp: {
    type: Number,
  },
  checkOutTime: {
    type: String,
    default: '',
  },
  workingHours: {
    type: String,
    default: '-',
  },
  dayType: {
    type: String,
    default: '-', // 'Full Day' or 'Half Day'
  },
  approvalStatus: {
    type: String,
    enum: ['Approved', 'Pending', 'Rejected'],
    default: 'Approved',
  },
  photo: {
    type: String,
    default: '',
  },
  location: {
    latitude: Number,
    longitude: Number,
    mapLink: String,
  },
  status: {
    type: String,
    default: 'Present',
  },
});

module.exports = mongoose.model('Attendance', attendanceSchema);