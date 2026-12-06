const mongoose = require('mongoose');

const employeeSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  empId: {
    type: String,
    required: true,
    unique: true,
    uppercase: true,
    trim: true,
  },
  email: {
    type: String,
    default: '',
    lowercase: true,
    trim: true,
  },
  role: {
    type: String,
    default: 'staff',
  },
  designation: {
    type: String,
    default: '',
    trim: true,
  },
  phone: {
    type: String,
    required: true,
    trim: true,
  },
  photo: {
    type: String,
    default: '',
  },
  password: {
    type: String,
    required: true,
  },
});

module.exports = mongoose.model('Employee', employeeSchema);