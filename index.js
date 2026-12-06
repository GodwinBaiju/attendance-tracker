const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const Employee = require('./models/Employee');
const Attendance = require('./models/Attendance');

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const JWT_SECRET = process.env.JWT_SECRET || 'attendance_tracker_secret_key_2026';

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB connected'))
  .catch((err) => console.log('MongoDB connection error:', err));

// Helper: Only JPG, PNG, WEBP allowed
const isValidImageBase64 = (dataStr) => {
  if (!dataStr || dataStr === '') return true;
  return (
    dataStr.startsWith('data:image/jpeg;base64,') ||
    dataStr.startsWith('data:image/jpg;base64,') ||
    dataStr.startsWith('data:image/png;base64,') ||
    dataStr.startsWith('data:image/webp;base64,')
  );
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ================= JWT AUTHENTICATION MIDDLEWARES =================
const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Unauthorized! Please login again.' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ message: 'Session expired! Please login again.' });
  }
};

const verifyAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Access denied! Admin privileges required.' });
  }
  next();
};

app.get('/', (req, res) => {
  res.send('Attendance Tracker Server with JWT Security is running successfully!');
});

// ================= EMPLOYEE MANAGEMENT ROUTES =================

// 1. Add / Register Employee
// (Admin ടോക്കൺ ഉണ്ടെങ്കിൽ മാത്രം Admin role അനുവദിക്കും; അല്ലെങ്കിൽ Staff ആയി മാത്രം സേവ് ചെയ്യും)
app.post('/api/employees', async (req, res) => {
  try {
    const { name, empId, email, role, designation, phone, photo, password } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Full Name is required!' });
    }
    if (!empId || !empId.trim()) {
      return res.status(400).json({ message: 'Employee ID is required!' });
    }
    if (!phone || !phone.trim()) {
      return res.status(400).json({ message: 'Phone Number is mandatory!' });
    }

    const cleanPhone = phone.trim();
    if (!/^\d{10}$/.test(cleanPhone)) {
      return res.status(400).json({ message: 'Please enter a valid 10-digit Phone Number!' });
    }

    if (!password || !password.trim()) {
      return res.status(400).json({ message: 'Password is required!' });
    }

    if (!isValidImageBase64(photo)) {
      return res.status(400).json({
        message: 'Only valid image files (JPG, PNG, WEBP) are allowed! Documents cannot be uploaded.',
      });
    }

    // Check if request is made by an authenticated Admin
    let isRequesterAdmin = false;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const decoded = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
        if (decoded.role === 'admin') {
          isRequesterAdmin = true;
        }
      } catch {
        // Public self-registration fallback
      }
    }

    const assignedRole = isRequesterAdmin && role === 'admin' ? 'admin' : 'staff';
    const cleanEmpId = empId.trim().toUpperCase();
    const cleanEmail = email ? email.trim().toLowerCase() : '';

    // Duplicate Employee ID Check
    const existingId = await Employee.findOne({
      empId: { $regex: new RegExp(`^${escapeRegex(cleanEmpId)}$`, 'i') },
    });
    if (existingId) {
      return res.status(400).json({
        message: `Employee ID "${cleanEmpId}" is already registered!`,
      });
    }

    // Duplicate Phone Check
    const existingPhone = await Employee.findOne({ phone: cleanPhone });
    if (existingPhone) {
      return res.status(400).json({
        message: `Phone number "${cleanPhone}" is already registered with ${existingPhone.name} (${existingPhone.empId})!`,
      });
    }

    // Duplicate Email Check
    if (cleanEmail) {
      const existingEmail = await Employee.findOne({
        email: { $regex: new RegExp(`^${escapeRegex(cleanEmail)}$`, 'i') },
      });
      if (existingEmail) {
        return res.status(400).json({
          message: `Email "${cleanEmail}" is already registered with ${existingEmail.name} (${existingEmail.empId})!`,
        });
      }
    }

    // Clear old orphaned attendance logs if ID was previously deleted
    await Attendance.deleteMany({
      empId: { $regex: new RegExp(`^${escapeRegex(cleanEmpId)}$`, 'i') },
    });

    // Encrypt password using bcrypt
    const hashedPassword = await bcrypt.hash(password.trim(), 10);

    const employee = new Employee({
      name: name.trim(),
      empId: cleanEmpId,
      email: cleanEmail,
      role: assignedRole,
      designation: designation ? designation.trim() : '',
      phone: cleanPhone,
      photo: photo || '',
      password: hashedPassword,
    });

    await employee.save();
    res.status(201).json({
      _id: employee._id,
      name: employee.name,
      empId: employee.empId,
      role: employee.role,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// 2. Get All Employees (Admin Only)
app.get('/api/employees', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const employees = await Employee.find().select('-password');
    res.status(200).json(employees);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// 3. Edit / Update Employee Details & Photo (Admin Only)
app.put('/api/employees/:id', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { name, empId, email, role, designation, phone, photo, password } = req.body;

    if (!phone || !phone.trim()) {
      return res.status(400).json({ message: 'Phone Number is mandatory!' });
    }

    const cleanPhone = phone.trim();
    if (!/^\d{10}$/.test(cleanPhone)) {
      return res.status(400).json({ message: 'Please enter a valid 10-digit Phone Number!' });
    }

    if (photo !== undefined && !isValidImageBase64(photo)) {
      return res.status(400).json({
        message: 'Only valid image files (JPG, PNG, WEBP) are allowed! Documents cannot be uploaded.',
      });
    }

    const employee = await Employee.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    const oldEmpId = employee.empId;
    const cleanEmpId = empId ? empId.trim().toUpperCase() : oldEmpId;
    const cleanEmail = email !== undefined ? email.trim().toLowerCase() : employee.email;

    const duplicateId = await Employee.findOne({
      _id: { $ne: req.params.id },
      empId: { $regex: new RegExp(`^${escapeRegex(cleanEmpId)}$`, 'i') },
    });
    if (duplicateId) {
      return res.status(400).json({ message: `Employee ID "${cleanEmpId}" is already used by another staff!` });
    }

    const duplicatePhone = await Employee.findOne({
      _id: { $ne: req.params.id },
      phone: cleanPhone,
    });
    if (duplicatePhone) {
      return res.status(400).json({ message: `Phone number "${cleanPhone}" is already used by ${duplicatePhone.name}!` });
    }

    if (cleanEmail) {
      const duplicateEmail = await Employee.findOne({
        _id: { $ne: req.params.id },
        email: { $regex: new RegExp(`^${escapeRegex(cleanEmail)}$`, 'i') },
      });
      if (duplicateEmail) {
        return res.status(400).json({ message: `Email "${cleanEmail}" is already used by ${duplicateEmail.name}!` });
      }
    }

    employee.name = name ? name.trim() : employee.name;
    employee.empId = cleanEmpId;
    employee.email = cleanEmail;
    employee.role = role || employee.role;
    employee.designation = designation !== undefined ? designation.trim() : employee.designation;
    employee.phone = cleanPhone;
    if (photo !== undefined) {
      employee.photo = photo;
    }
    if (password && password.trim() !== '') {
      employee.password = await bcrypt.hash(password.trim(), 10);
    }

    await employee.save();

    await Attendance.updateMany(
      { empId: { $regex: new RegExp(`^${escapeRegex(oldEmpId)}$`, 'i') } },
      { $set: { empId: employee.empId, empName: employee.name } }
    );

    res.status(200).json({
      _id: employee._id,
      name: employee.name,
      empId: employee.empId,
      role: employee.role,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// 4. Delete Employee (Admin Only - Cascade Deletes Employee + ID + Attendance Logs)
app.delete('/api/employees/:id', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    const targetEmpId = employee.empId.trim();

    await Attendance.deleteMany({
      empId: { $regex: new RegExp(`^${escapeRegex(targetEmpId)}$`, 'i') },
    });

    await Employee.findByIdAndDelete(req.params.id);

    res.status(200).json({
      message: `Employee (${targetEmpId}) and all related records deleted completely.`,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// 5. Employee Login (Generates JWT Token)
app.post('/api/employees/login', async (req, res) => {
  try {
    const { empId, password } = req.body;
    if (!empId || !password) {
      return res.status(400).json({ message: 'Employee ID and Password are required' });
    }

    const cleanEmpId = empId.trim();
    const employee = await Employee.findOne({
      empId: { $regex: new RegExp(`^${escapeRegex(cleanEmpId)}$`, 'i') },
    });

    if (!employee) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    // Verify encrypted password (with fallback for older plain-text admin account)
    let isPasswordValid = false;
    if (employee.password.startsWith('$2a$') || employee.password.startsWith('$2b$')) {
      isPasswordValid = await bcrypt.compare(password, employee.password);
    } else {
      isPasswordValid = employee.password === password;
    }

    if (!isPasswordValid) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }

    // Sign JWT Token (valid for 7 days)
    const token = jwt.sign(
      {
        id: employee._id,
        empId: employee.empId,
        role: employee.role,
      },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(200).json({
      message: 'Login successful',
      token,
      employee: {
        _id: employee._id,
        name: employee.name,
        empId: employee.empId,
        email: employee.email,
        role: employee.role,
        designation: employee.designation,
        photo: employee.photo,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ================= ATTENDANCE ROUTES (PROTECTED BY JWT) =================

// Check In
app.post('/api/attendance', verifyToken, async (req, res) => {
  try {
    const now = new Date();
    const currentTotalMinutes = now.getHours() * 60 + now.getMinutes();

    const START_MINUTES = 7 * 60; // 7:00 AM
    const ON_TIME_END_MINUTES = 9 * 60; // 9:00 AM

    if (currentTotalMinutes < START_MINUTES) {
      return res.status(403).json({
        message: 'Attendance starts at 7:00 AM!',
      });
    }

    const { empId, empName, date, checkInTime, photo, location } = req.body;
    const cleanEmpId = empId.trim().toUpperCase();

    if (!photo || !isValidImageBase64(photo)) {
      return res.status(400).json({ message: 'Valid live photo is required for Check-In!' });
    }

    const existing = await Attendance.findOne({
      empId: { $regex: new RegExp(`^${escapeRegex(cleanEmpId)}$`, 'i') },
      date,
    });
    if (existing) {
      return res.status(400).json({ message: 'Already checked in today!' });
    }

    let employeeName = empName;
    if (!employeeName) {
      const empRecord = await Employee.findOne({
        empId: { $regex: new RegExp(`^${escapeRegex(cleanEmpId)}$`, 'i') },
      });
      employeeName = empRecord ? empRecord.name : '-';
    }

    const isLate = currentTotalMinutes > ON_TIME_END_MINUTES;
    const approvalStatus = isLate ? 'Pending' : 'Approved';
    const status = isLate ? 'Pending Approval' : 'Present';

    const attendance = new Attendance({
      empId: cleanEmpId,
      empName: employeeName,
      date,
      checkInTime,
      checkInTimestamp: Date.now(),
      photo,
      location,
      approvalStatus,
      status,
    });

    await attendance.save();
    res.status(201).json({
      attendance,
      message: isLate
        ? 'Checked in after 9:00 AM. Waiting for Admin Approval!'
        : `Checked in successfully at ${checkInTime}`,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Check Out
app.post('/api/attendance/checkOut', verifyToken, async (req, res) => {
  try {
    const { empId, date, checkOutTime } = req.body;
    const cleanEmpId = empId.trim().toUpperCase();

    const attendance = await Attendance.findOne({
      empId: { $regex: new RegExp(`^${escapeRegex(cleanEmpId)}$`, 'i') },
      date,
    });

    if (!attendance) {
      return res.status(404).json({ message: 'No Check-In record found for today!' });
    }

    if (attendance.checkOutTime) {
      return res.status(400).json({ message: 'Already checked out today!' });
    }

    attendance.checkOutTime = checkOutTime;

    const FULL_DAY_HOURS = 6; // >= 6h -> Full Day
    const HALF_DAY_HOURS = 3; // 3h - 6h -> Half Day

    let workedHoursDecimal = 0;

    if (attendance.checkInTimestamp) {
      const diffMs = Date.now() - attendance.checkInTimestamp;
      const totalMinutes = Math.floor(diffMs / 60000);
      const hours = Math.floor(totalMinutes / 60);
      const minutes = totalMinutes % 60;

      attendance.workingHours = `${hours}h ${minutes}m`;
      workedHoursDecimal = diffMs / (1000 * 60 * 60);
    }

    let dayType = 'Incomplete (< 3h)';
    if (workedHoursDecimal >= FULL_DAY_HOURS) {
      dayType = 'Full Day';
    } else if (workedHoursDecimal >= HALF_DAY_HOURS) {
      dayType = 'Half Day';
    }

    attendance.dayType = dayType;

    if (attendance.approvalStatus === 'Approved') {
      attendance.status =
        dayType === 'Incomplete (< 3h)' ? 'Incomplete (< 3h)' : `Present (${dayType})`;
    }

    await attendance.save();
    res.status(200).json(attendance);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Admin Approval Route (Admin Only)
app.put('/api/attendance/:id/approval', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const { action } = req.body;
    const attendance = await Attendance.findById(req.params.id);

    if (!attendance) {
      return res.status(404).json({ message: 'Record not found' });
    }

    attendance.approvalStatus = action;

    if (action === 'Approved') {
      if (attendance.dayType === 'Incomplete (< 3h)') {
        attendance.status = 'Incomplete (< 3h)';
      } else if (attendance.dayType && attendance.dayType !== '-') {
        attendance.status = `Present (${attendance.dayType})`;
      } else {
        attendance.status = 'Present';
      }
    } else {
      attendance.status = 'Rejected';
    }

    await attendance.save();
    res.status(200).json(attendance);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Delete Single Attendance Record (Admin Only)
app.delete('/api/attendance/:id', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const deleted = await Attendance.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Record not found' });
    }
    res.status(200).json({ message: 'Attendance record deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Get Attendance Records (Admin gets all; Staff gets only their own)
app.get('/api/attendance', verifyToken, async (req, res) => {
  try {
    const query =
      req.user.role === 'admin'
        ? {}
        : { empId: { $regex: new RegExp(`^${escapeRegex(req.user.empId)}$`, 'i') } };

    const records = await Attendance.find(query);
    const employees = await Employee.find();
    const empMap = {};
    employees.forEach((emp) => {
      empMap[emp.empId.toUpperCase()] = emp.name;
    });

    const activeRecords = records
      .filter((rec) => Boolean(empMap[rec.empId.toUpperCase()]))
      .map((rec) => {
        const obj = rec.toObject();
        obj.empName = empMap[obj.empId.toUpperCase()];
        return obj;
      });

    res.status(200).json(activeRecords);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});