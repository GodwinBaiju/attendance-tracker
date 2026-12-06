import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

// ================= DATE & REPORT HELPER FUNCTIONS =================
const getLocalDateStr = (d = new Date()) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getCurrentMonthStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const getCurrentWeekStr = () => {
  const d = new Date();
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
};

const getWeekDateRange = (weekStr) => {
  if (!weekStr || !weekStr.includes('-W')) {
    const today = getLocalDateStr();
    return { start: today, end: today };
  }
  const [yearStr, wStr] = weekStr.split('-W');
  const year = parseInt(yearStr, 10);
  const week = parseInt(wStr, 10);

  const simple = new Date(Date.UTC(year, 0, 1 + (week - 1) * 7));
  const dow = simple.getUTCDay();
  const monday = new Date(simple);
  if (dow <= 4) {
    monday.setUTCDate(simple.getUTCDate() - simple.getUTCDay() + 1);
  } else {
    monday.setUTCDate(simple.getUTCDate() + 8 - simple.getUTCDay());
  }
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  const fmt = (dt) =>
    `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
      dt.getUTCDate()
    ).padStart(2, '0')}`;

  return { start: fmt(monday), end: fmt(sunday) };
};

const getMonthDateRange = (monthStr) => {
  if (!monthStr || !monthStr.includes('-')) {
    const today = getLocalDateStr();
    return { start: today, end: today };
  }
  const [yearStr, mStr] = monthStr.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(mStr, 10);
  const lastDay = new Date(year, month, 0).getDate();
  return {
    start: `${yearStr}-${mStr}-01`,
    end: `${yearStr}-${mStr}-${String(lastDay).padStart(2, '0')}`,
  };
};

const getYearDateRange = (yearStr) => {
  return {
    start: `${yearStr}-01-01`,
    end: `${yearStr}-12-31`,
  };
};

const getWorkingDatesInRange = (startStr, endStr, maxDateStr) => {
  const effectiveEnd = endStr < maxDateStr ? endStr : maxDateStr;
  if (startStr > effectiveEnd) return [];

  const dates = [];
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = effectiveEnd.split('-').map(Number);

  const curr = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);

  while (curr <= end) {
    if (curr.getDay() !== 0) {
      dates.push(getLocalDateStr(curr));
    }
    curr.setDate(curr.getDate() + 1);
  }
  return dates;
};

const getAllDatesInRange = (startStr, endStr, maxDateStr) => {
  const effectiveEnd = endStr < maxDateStr ? endStr : maxDateStr;
  if (startStr > effectiveEnd) return [];

  const dates = [];
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = effectiveEnd.split('-').map(Number);

  const curr = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);

  while (curr <= end) {
    dates.push(getLocalDateStr(curr));
    curr.setDate(curr.getDate() + 1);
  }
  return dates;
};

const parseHoursToMinutes = (hoursStr) => {
  if (!hoursStr || hoursStr === '-') return 0;
  const match = hoursStr.match(/(\d+)h\s*(\d+)m/);
  if (!match) return 0;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
};

const formatMinutesToHours = (totalMins) => {
  if (!totalMins || totalMins <= 0) return '0h 0m';
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${h}h ${m}m`;
};

const escapeCsvValue = (val) => {
  if (val === null || val === undefined) return '""';
  const str = String(val).replace(/"/g, '""');
  return `"${str}"`;
};

const escapeHtml = (val) => {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
};

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function Dashboard() {
  const [statusMsg, setStatusMsg] = useState('');
  const [msgType, setMsgType] = useState('info');
  const [records, setRecords] = useState([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Admin Navigation Tabs: 'attendance' | 'reports' | 'staff'
  const [activeTab, setActiveTab] = useState('attendance');

  // Report Filter States
  const [reportPeriod, setReportPeriod] = useState('monthly'); // 'daily' | 'weekly' | 'monthly' | 'yearly'
  const [selectedEmpFilter, setSelectedEmpFilter] = useState('ALL');
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateStr());
  const [selectedWeek, setSelectedWeek] = useState(() => getCurrentWeekStr());
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentMonthStr());
  const [selectedYear, setSelectedYear] = useState(() => String(new Date().getFullYear()));

  // Staff Management States (Admin)
  const [staffList, setStaffList] = useState([]);
  const [editingStaffId, setEditingStaffId] = useState(null);
  const [staffForm, setStaffForm] = useState({
    name: '',
    empId: '',
    email: '',
    designation: '',
    phone: '',
    role: 'staff',
    password: '',
    photo: '',
  });
  const [staffMsg, setStaffMsg] = useState('');
  const [staffMsgType, setStaffMsgType] = useState('success');

  // Photo Crop & Edit Modal States
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [loadedImg, setLoadedImg] = useState(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropRotation, setCropRotation] = useState(0);
  const [cropBrightness, setCropBrightness] = useState(100);
  const [cropOffset, setCropOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);
  const cropCanvasRef = useRef(null);
  const navigate = useNavigate();

  const [employee] = useState(() => {
    const saved = localStorage.getItem('employee');
    return saved && saved !== 'undefined' ? JSON.parse(saved) : null;
  });

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  }, []);

  const handleLogout = useCallback(() => {
    stopCamera();
    localStorage.removeItem('employee');
    localStorage.removeItem('token');
    navigate('/', { replace: true });
  }, [stopCamera, navigate]);

  const getAuthHeaders = useCallback((includeJson = true) => {
    const token = localStorage.getItem('token');
    const headers = {};
    if (includeJson) headers['Content-Type'] = 'application/json';
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  }, []);

  const fetchAttendance = useCallback(async () => {
    if (!employee) return;
    try {
      const res = await fetch(`${API_URL}/api/attendance`, {
        headers: getAuthHeaders(false),
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        const filtered =
          employee.role === 'admin'
            ? data
            : data.filter((item) => item.empId.toUpperCase() === employee.empId.toUpperCase());
        setRecords(filtered.reverse());
      }
    } catch {
      // Handled on action
    }
  }, [employee, getAuthHeaders, handleLogout]);

  const fetchStaff = useCallback(async () => {
    if (!employee || employee.role !== 'admin') return;
    try {
      const res = await fetch(`${API_URL}/api/employees`, {
        headers: getAuthHeaders(false),
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setStaffList(data);
      }
    } catch {
      // Handled on action
    }
  }, [employee, getAuthHeaders, handleLogout]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!employee || !token) {
      handleLogout();
    } else {
      fetchAttendance();
      if (employee.role === 'admin') {
        fetchStaff();
      }
    }
  }, [employee, handleLogout, fetchAttendance, fetchStaff]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  useEffect(() => {
    if (!cropModalOpen || !loadedImg || !cropCanvasRef.current) return;
    const canvas = cropCanvasRef.current;
    const size = 250;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    const isRotated90 = cropRotation % 180 !== 0;
    const effW = isRotated90 ? loadedImg.height : loadedImg.width;
    const effH = isRotated90 ? loadedImg.width : loadedImg.height;
    const baseScale = Math.max(size / effW, size / effH);
    const totalScale = baseScale * cropZoom;

    ctx.save();
    ctx.filter = `brightness(${cropBrightness}%)`;
    ctx.translate(size / 2 + cropOffset.x, size / 2 + cropOffset.y);
    ctx.rotate((cropRotation * Math.PI) / 180);
    ctx.scale(totalScale, totalScale);
    ctx.drawImage(loadedImg, -loadedImg.width / 2, -loadedImg.height / 2);
    ctx.restore();
  }, [cropModalOpen, loadedImg, cropZoom, cropRotation, cropBrightness, cropOffset]);

  const todayStr = getLocalDateStr();

  // ================= REPORT COMPUTATION ENGINE =================
  const effectiveEmpFilter = employee?.role === 'admin' ? selectedEmpFilter : employee?.empId;

  const activeRange = useMemo(() => {
    if (reportPeriod === 'daily') {
      return { start: selectedDate, end: selectedDate, label: `Date: ${selectedDate}` };
    }
    if (reportPeriod === 'weekly') {
      const { start, end } = getWeekDateRange(selectedWeek);
      return { start, end, label: `Week: ${selectedWeek} (${start} to ${end})` };
    }
    if (reportPeriod === 'monthly') {
      const { start, end } = getMonthDateRange(selectedMonth);
      return { start, end, label: `Month: ${selectedMonth} (${start} to ${end})` };
    }
    const { start, end } = getYearDateRange(selectedYear);
    return { start, end, label: `Year: ${selectedYear} (${start} to ${end})` };
  }, [reportPeriod, selectedDate, selectedWeek, selectedMonth, selectedYear]);

  const reportData = useMemo(() => {
    if (!employee) {
      return {
        workingDates: [],
        periodRecords: [],
        employeeSummaries: [],
        totals: { fullDays: 0, halfDays: 0, leaves: 0, incomplete: 0, totalMins: 0 },
        individualDailyBreakdown: [],
        individualMonthlyBreakdown: [],
      };
    }

    const workingDates = getWorkingDatesInRange(activeRange.start, activeRange.end, todayStr);

    const periodRecords = records.filter(
      (rec) => rec.date >= activeRange.start && rec.date <= activeRange.end
    );

    let targetEmployees = [];
    if (employee.role === 'admin') {
      const reportableStaff = staffList.filter(
        (s) => s.role !== 'admin' || records.some((r) => r.empId === s.empId)
      );
      if (effectiveEmpFilter === 'ALL') {
        targetEmployees = reportableStaff;
      } else {
        targetEmployees = reportableStaff.filter((s) => s.empId === effectiveEmpFilter);
      }
    } else {
      targetEmployees = [employee];
    }

    let totalFull = 0;
    let totalHalf = 0;
    let totalLeaves = 0;
    let totalIncomplete = 0;
    let grandTotalMins = 0;

    const employeeSummaries = targetEmployees.map((emp) => {
      const empRecs = periodRecords.filter((r) => r.empId === emp.empId);
      let fullDays = 0;
      let halfDays = 0;
      let incomplete = 0;
      let mins = 0;
      const presentDates = new Set();

      empRecs.forEach((r) => {
        if (r.approvalStatus !== 'Rejected') {
          presentDates.add(r.date);
          if (r.dayType === 'Full Day') {
            fullDays += 1;
          } else if (r.dayType === 'Half Day') {
            halfDays += 1;
          } else {
            incomplete += 1;
          }
          mins += parseHoursToMinutes(r.workingHours);
        }
      });

      const leaves = workingDates.filter((d) => !presentDates.has(d)).length;

      totalFull += fullDays;
      totalHalf += halfDays;
      totalLeaves += leaves;
      totalIncomplete += incomplete;
      grandTotalMins += mins;

      return {
        empId: emp.empId,
        name: emp.name,
        designation: emp.designation || '-',
        photo: emp.photo || '',
        workingDaysCount: workingDates.length,
        fullDays,
        halfDays,
        incomplete,
        leaves,
        totalHours: formatMinutesToHours(mins),
      };
    });

    let individualDailyBreakdown = [];
    let individualMonthlyBreakdown = [];

    if (effectiveEmpFilter !== 'ALL' && targetEmployees.length === 1) {
      const emp = targetEmployees[0];
      const empRecMap = {};
      periodRecords
        .filter((r) => r.empId === emp.empId)
        .forEach((r) => {
          empRecMap[r.date] = r;
        });

      if (reportPeriod === 'yearly') {
        individualMonthlyBreakdown = MONTH_NAMES.map((mName, idx) => {
          const mStr = `${selectedYear}-${String(idx + 1).padStart(2, '0')}`;
          const { start: mStart, end: mEnd } = getMonthDateRange(mStr);
          const mWorkingDates = getWorkingDatesInRange(mStart, mEnd, todayStr);
          const mRecs = periodRecords.filter(
            (r) => r.empId === emp.empId && r.date >= mStart && r.date <= mEnd
          );

          let mFull = 0;
          let mHalf = 0;
          let mInc = 0;
          let mMins = 0;
          const mPresent = new Set();

          mRecs.forEach((r) => {
            if (r.approvalStatus !== 'Rejected') {
              mPresent.add(r.date);
              if (r.dayType === 'Full Day') mFull += 1;
              else if (r.dayType === 'Half Day') mHalf += 1;
              else mInc += 1;
              mMins += parseHoursToMinutes(r.workingHours);
            }
          });

          const mLeaves = mWorkingDates.filter((d) => !mPresent.has(d)).length;

          return {
            monthStr: mStr,
            monthName: mName,
            workingDays: mWorkingDates.length,
            fullDays: mFull,
            halfDays: mHalf,
            incomplete: mInc,
            leaves: mLeaves,
            totalHours: formatMinutesToHours(mMins),
          };
        });
      } else {
        const allDates = getAllDatesInRange(activeRange.start, activeRange.end, todayStr);
        individualDailyBreakdown = allDates.reverse().map((dateStr) => {
          const [y, m, d] = dateStr.split('-').map(Number);
          const dayOfWeek = new Date(y, m - 1, d).getDay();
          const dayName = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][
            dayOfWeek
          ];
          const rec = empRecMap[dateStr];

          let dayResult = 'Leave';
          if (rec) {
            if (rec.approvalStatus === 'Rejected') {
              dayResult = 'Leave (Rejected)';
            } else if (rec.dayType === 'Full Day') {
              dayResult = 'Full Day';
            } else if (rec.dayType === 'Half Day') {
              dayResult = 'Half Day';
            } else {
              dayResult = rec.approvalStatus === 'Pending' ? 'Pending Approval' : 'Incomplete (< 3h)';
            }
          } else if (dayOfWeek === 0) {
            dayResult = 'Sunday (Holiday)';
          }

          return {
            date: dateStr,
            dayName,
            dayResult,
            checkInTime: rec?.checkInTime || '-',
            checkOutTime: rec?.checkOutTime || '-',
            workingHours: rec?.workingHours || '-',
            photo: rec?.photo || '',
            mapLink: rec?.location?.mapLink || '',
          };
        });
      }
    }

    const filteredLogs =
      effectiveEmpFilter === 'ALL'
        ? periodRecords
        : periodRecords.filter((r) => r.empId === effectiveEmpFilter);

    return {
      workingDates,
      periodRecords: filteredLogs,
      employeeSummaries,
      totals: {
        fullDays: totalFull,
        halfDays: totalHalf,
        leaves: totalLeaves,
        incomplete: totalIncomplete,
        totalMins: grandTotalMins,
      },
      individualDailyBreakdown,
      individualMonthlyBreakdown,
    };
  }, [employee, records, staffList, effectiveEmpFilter, activeRange, reportPeriod, selectedYear, todayStr]);

  if (!employee) return null;

  const todayRecord = records.find(
    (rec) => rec.empId.toUpperCase() === employee.empId.toUpperCase() && rec.date === todayStr
  );
  const hasCheckedIn = Boolean(todayRecord);
  const hasCheckedOut = Boolean(todayRecord && todayRecord.checkOutTime);

  // ================= EXPORT TO EXCEL (CSV) & PDF HANDLERS =================
  const getReportScopeTitle = () => {
    if (effectiveEmpFilter === 'ALL') return 'All Employees Consolidated Report';
    const found =
      reportData.employeeSummaries[0] ||
      staffList.find((s) => s.empId === effectiveEmpFilter) ||
      employee;
    return `${found.name} (${found.empId})`;
  };

  const handleExportExcel = () => {
    const scopeTitle = getReportScopeTitle();
    const lines = [];

    lines.push(['Attendance Tracker Report'].map(escapeCsvValue).join(','));
    lines.push(['Scope', scopeTitle].map(escapeCsvValue).join(','));
    lines.push(['Period', activeRange.label].map(escapeCsvValue).join(','));
    lines.push(['Working Days (Mon-Sat)', reportData.workingDates.length].map(escapeCsvValue).join(','));
    lines.push('');

    lines.push(['SUMMARY'].map(escapeCsvValue).join(','));
    lines.push(
      ['Full Days', 'Half Days', 'Leaves (Absent)', 'Total Worked Hours'].map(escapeCsvValue).join(',')
    );
    lines.push(
      [
        reportData.totals.fullDays,
        reportData.totals.halfDays,
        reportData.totals.leaves,
        formatMinutesToHours(reportData.totals.totalMins),
      ]
        .map(escapeCsvValue)
        .join(',')
    );
    lines.push('');

    if (employee.role === 'admin' && effectiveEmpFilter === 'ALL') {
      lines.push(['ALL EMPLOYEES SUMMARY'].map(escapeCsvValue).join(','));
      lines.push(
        [
          'Emp ID',
          'Name',
          'Designation',
          'Working Days',
          'Full Days',
          'Half Days',
          'Leaves',
          'Total Hours',
        ]
          .map(escapeCsvValue)
          .join(',')
      );
      reportData.employeeSummaries.forEach((item) => {
        lines.push(
          [
            item.empId,
            item.name,
            item.designation,
            item.workingDaysCount,
            item.fullDays,
            item.halfDays,
            item.leaves,
            item.totalHours,
          ]
            .map(escapeCsvValue)
            .join(',')
        );
      });
    } else if (reportPeriod === 'yearly') {
      lines.push([`MONTH-BY-MONTH BREAKDOWN (${selectedYear})`].map(escapeCsvValue).join(','));
      lines.push(
        ['Month', 'Working Days', 'Full Days', 'Half Days', 'Leaves', 'Total Hours']
          .map(escapeCsvValue)
          .join(',')
      );
      reportData.individualMonthlyBreakdown.forEach((m) => {
        lines.push(
          [m.monthName, m.workingDays, m.fullDays, m.halfDays, m.leaves, m.totalHours]
            .map(escapeCsvValue)
            .join(',')
        );
      });
    } else {
      lines.push(['DAY-BY-DAY ATTENDANCE STATUS'].map(escapeCsvValue).join(','));
      lines.push(
        ['Date', 'Day', 'Status', 'Check In', 'Check Out', 'Worked Hours']
          .map(escapeCsvValue)
          .join(',')
      );
      reportData.individualDailyBreakdown.forEach((d) => {
        lines.push(
          [d.date, d.dayName, d.dayResult, d.checkInTime, d.checkOutTime, d.workingHours]
            .map(escapeCsvValue)
            .join(',')
        );
      });
    }

    if (reportData.periodRecords.length > 0) {
      lines.push('');
      lines.push(['DETAILED CHECK-IN / CHECK-OUT LOGS'].map(escapeCsvValue).join(','));
      lines.push(
        [
          'Emp ID',
          'Name',
          'Date',
          'Check In',
          'Check Out',
          'Hours',
          'Day Type',
          'Status',
          'Approval',
          'Location Link',
        ]
          .map(escapeCsvValue)
          .join(',')
      );
      reportData.periodRecords.forEach((rec) => {
        lines.push(
          [
            rec.empId,
            rec.empName || '-',
            rec.date,
            rec.checkInTime || '-',
            rec.checkOutTime || '-',
            rec.workingHours || '-',
            rec.dayType || '-',
            rec.status || '-',
            rec.approvalStatus || '-',
            rec.location?.mapLink || '-',
          ]
            .map(escapeCsvValue)
            .join(',')
        );
      });
    }

    const csvContent = '\uFEFF' + lines.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const periodTag =
      reportPeriod === 'daily'
        ? selectedDate
        : reportPeriod === 'weekly'
        ? selectedWeek
        : reportPeriod === 'monthly'
        ? selectedMonth
        : selectedYear;

    const link = document.createElement('a');
    link.href = url;
    link.download = `Attendance_Report_${effectiveEmpFilter}_${periodTag}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPDF = () => {
    const scopeTitle = getReportScopeTitle();
    const printWindow = window.open('', '_blank', 'width=1000,height=750');
    if (!printWindow) {
      alert('Please allow pop-ups in your browser to download/print the PDF report.');
      return;
    }

    let mainTableHtml = '';
    if (employee.role === 'admin' && effectiveEmpFilter === 'ALL') {
      const rows = reportData.employeeSummaries
        .map(
          (item) => `
          <tr>
            <td>${escapeHtml(item.empId)}</td>
            <td><strong>${escapeHtml(item.name)}</strong></td>
            <td>${escapeHtml(item.designation)}</td>
            <td style="text-align:center;">${item.workingDaysCount}</td>
            <td style="text-align:center;color:#198754;font-weight:bold;">${item.fullDays}</td>
            <td style="text-align:center;color:#0dcaf0;font-weight:bold;">${item.halfDays}</td>
            <td style="text-align:center;color:#dc3545;font-weight:bold;">${item.leaves}</td>
            <td style="text-align:center;">${escapeHtml(item.totalHours)}</td>
          </tr>`
        )
        .join('');

      mainTableHtml = `
        <h3>All Employees Summary</h3>
        <table>
          <thead>
            <tr>
              <th>Emp ID</th>
              <th>Name</th>
              <th>Designation</th>
              <th style="text-align:center;">Working Days</th>
              <th style="text-align:center;">Full Days</th>
              <th style="text-align:center;">Half Days</th>
              <th style="text-align:center;">Leaves</th>
              <th style="text-align:center;">Total Hours</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`;
    } else if (reportPeriod === 'yearly') {
      const rows = reportData.individualMonthlyBreakdown
        .map(
          (m) => `
          <tr>
            <td><strong>${escapeHtml(m.monthName)}</strong></td>
            <td style="text-align:center;">${m.workingDays}</td>
            <td style="text-align:center;color:#198754;font-weight:bold;">${m.fullDays}</td>
            <td style="text-align:center;color:#0dcaf0;font-weight:bold;">${m.halfDays}</td>
            <td style="text-align:center;color:#dc3545;font-weight:bold;">${m.leaves}</td>
            <td style="text-align:center;">${escapeHtml(m.totalHours)}</td>
          </tr>`
        )
        .join('');

      mainTableHtml = `
        <h3>Month-by-Month Breakdown (${escapeHtml(selectedYear)})</h3>
        <table>
          <thead>
            <tr>
              <th>Month</th>
              <th style="text-align:center;">Working Days</th>
              <th style="text-align:center;">Full Days</th>
              <th style="text-align:center;">Half Days</th>
              <th style="text-align:center;">Leaves</th>
              <th style="text-align:center;">Total Hours</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`;
    } else {
      const rows = reportData.individualDailyBreakdown
        .map(
          (d) => `
          <tr>
            <td>${escapeHtml(d.date)}</td>
            <td>${escapeHtml(d.dayName)}</td>
            <td><strong>${escapeHtml(d.dayResult)}</strong></td>
            <td>${escapeHtml(d.checkInTime)}</td>
            <td>${escapeHtml(d.checkOutTime)}</td>
            <td>${escapeHtml(d.workingHours)}</td>
          </tr>`
        )
        .join('');

      mainTableHtml = `
        <h3>Day-by-Day Attendance Status</h3>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Day</th>
              <th>Status</th>
              <th>Check In</th>
              <th>Check Out</th>
              <th>Worked Hours</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>`;
    }

    let punchLogsHtml = '';
    if (reportData.periodRecords.length > 0) {
      const logRows = reportData.periodRecords
        .map(
          (rec) => `
          <tr>
            <td>${escapeHtml(rec.empId)}</td>
            <td>${escapeHtml(rec.empName || '-')}</td>
            <td>${escapeHtml(rec.date)}</td>
            <td>${escapeHtml(rec.checkInTime || '-')}</td>
            <td>${escapeHtml(rec.checkOutTime || '-')}</td>
            <td>${escapeHtml(rec.workingHours || '-')}</td>
            <td>${escapeHtml(rec.dayType || '-')}</td>
            <td>${escapeHtml(rec.status || '-')}</td>
          </tr>`
        )
        .join('');

      punchLogsHtml = `
        <h3>Detailed Check-In / Check-Out Logs (${reportData.periodRecords.length})</h3>
        <table>
          <thead>
            <tr>
              <th>Emp ID</th>
              <th>Name</th>
              <th>Date</th>
              <th>Check In</th>
              <th>Check Out</th>
              <th>Hours</th>
              <th>Day Type</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>${logRows}</tbody>
        </table>`;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Attendance Report - ${escapeHtml(scopeTitle)}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; color: #222; }
            .header { border-bottom: 2px solid #0d6efd; padding-bottom: 12px; margin-bottom: 18px; }
            .header h1 { margin: 0 0 6px; color: #0d6efd; font-size: 22px; }
            .header p { margin: 3px 0; font-size: 13px; color: #555; }
            .summary { display: flex; gap: 12px; margin-bottom: 20px; }
            .box { flex: 1; border: 1px solid #ccc; border-radius: 6px; padding: 10px; text-align: center; }
            .box .lbl { font-size: 11px; text-transform: uppercase; color: #666; font-weight: bold; }
            .box .val { font-size: 20px; font-weight: bold; margin-top: 4px; }
            h3 { font-size: 15px; margin: 18px 0 8px; color: #333; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 16px; }
            th, td { border: 1px solid #ccc; padding: 7px 8px; text-align: left; }
            th { background-color: #f1f5f9; font-weight: bold; }
            @media print {
              body { padding: 0; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>Attendance Tracker Report</h1>
            <p><strong>Staff Scope:</strong> ${escapeHtml(scopeTitle)}</p>
            <p><strong>Period:</strong> ${escapeHtml(activeRange.label)} | <strong>Working Days (Mon–Sat):</strong> ${reportData.workingDates.length}</p>
            <p><strong>Generated On:</strong> ${escapeHtml(new Date().toLocaleString())}</p>
          </div>

          <div class="summary">
            <div class="box">
              <div class="lbl">Full Days</div>
              <div class="val" style="color:#198754;">${reportData.totals.fullDays}</div>
            </div>
            <div class="box">
              <div class="lbl">Half Days</div>
              <div class="val" style="color:#0dcaf0;">${reportData.totals.halfDays}</div>
            </div>
            <div class="box">
              <div class="lbl">Leaves (Absent)</div>
              <div class="val" style="color:#dc3545;">${reportData.totals.leaves}</div>
            </div>
            <div class="box">
              <div class="lbl">Total Worked Hours</div>
              <div class="val" style="color:#b45309;">${escapeHtml(formatMinutesToHours(reportData.totals.totalMins))}</div>
            </div>
          </div>

          ${mainTableHtml}
          ${punchLogsHtml}

          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // ================= ATTENDANCE HANDLERS =================
  const handleStartCamera = async () => {
    setStatusMsg('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 100);
    } catch {
      setMsgType('danger');
      setStatusMsg('Camera access denied! Please allow camera permission.');
    }
  };

  const handleCaptureAndCheckIn = () => {
    if (!videoRef.current || !canvasRef.current) return;
    setSubmitting(true);
    setStatusMsg('Getting location & submitting attendance...');
    setMsgType('info');

    const canvas = canvasRef.current;
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    const photoData = canvas.toDataURL('image/jpeg', 0.7);

    if (!navigator.geolocation) {
      setSubmitting(false);
      setMsgType('danger');
      setStatusMsg('Geolocation is not supported by your browser.');
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        const mapLink = `https://www.google.com/maps?q=${latitude},${longitude}`;
        const timeNow = new Date().toLocaleTimeString();

        try {
          const res = await fetch(`${API_URL}/api/attendance`, {
            method: 'POST',
            headers: getAuthHeaders(true),
            body: JSON.stringify({
              empId: employee.empId,
              empName: employee.name,
              date: todayStr,
              checkInTime: timeNow,
              photo: photoData,
              location: { latitude, longitude, mapLink },
            }),
          });
          if (res.status === 401) {
            handleLogout();
            return;
          }
          const data = await res.json();
          if (res.ok) {
            stopCamera();
            const isPending = data.attendance?.approvalStatus === 'Pending';
            setMsgType(isPending ? 'warning' : 'success');
            setStatusMsg(data.message || `Checked in at ${timeNow}`);
            fetchAttendance();
          } else {
            setMsgType('danger');
            setStatusMsg(data.message || 'Check-in failed');
          }
        } catch {
          setMsgType('danger');
          setStatusMsg('Error connecting to server');
        } finally {
          setSubmitting(false);
        }
      },
      () => {
        setSubmitting(false);
        setMsgType('danger');
        setStatusMsg('Location permission denied! Please turn on GPS/Location.');
      }
    );
  };

  const handleCheckOut = async () => {
    const timeNow = new Date().toLocaleTimeString();

    try {
      const res = await fetch(`${API_URL}/api/attendance/checkOut`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          empId: employee.empId,
          date: todayStr,
          checkOutTime: timeNow,
        }),
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setMsgType('info');
        setStatusMsg(`Checked out at ${timeNow} (${data.dayType})`);
        fetchAttendance();
      } else {
        setMsgType('danger');
        setStatusMsg(data.message || 'Check-out failed');
      }
    } catch {
      setMsgType('danger');
      setStatusMsg('Error connecting to server');
    }
  };

  const handleApproval = async (id, action) => {
    try {
      const res = await fetch(`${API_URL}/api/attendance/${id}/approval`, {
        method: 'PUT',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ action }),
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (res.ok) {
        fetchAttendance();
      }
    } catch {
      alert('Failed to update approval status');
    }
  };

  const handleDeleteAttendance = async (id, empName) => {
    if (!window.confirm(`Delete this attendance record for ${empName}?`)) return;
    try {
      const res = await fetch(`${API_URL}/api/attendance/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(false),
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      if (res.ok) {
        fetchAttendance();
      }
    } catch {
      alert('Failed to delete attendance record');
    }
  };

  // ================= PHOTO ONLY VALIDATION & CROP HANDLERS =================
  const openCropEditor = (imageSrc) => {
    const img = new Image();
    img.onload = () => {
      setLoadedImg(img);
      setCropZoom(1);
      setCropRotation(0);
      setCropBrightness(100);
      setCropOffset({ x: 0, y: 0 });
      setCropModalOpen(true);
    };
    img.onerror = () => {
      setStaffMsgType('danger');
      setStaffMsg('Invalid image file! Only valid photos (JPG, PNG, WEBP) are allowed.');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    };
    img.src = imageSrc;
  };

  const handleStaffPhotoUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setStaffMsg('');

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setStaffMsgType('danger');
      setStaffMsg('Only photos (JPG, PNG, WEBP) are allowed! Documents or other files cannot be uploaded.');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setStaffMsgType('danger');
      setStaffMsg('Photo size must be less than 5 MB.');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      openCropEditor(event.target.result);
    };
    reader.readAsDataURL(file);
  };

  const handleCropMouseDown = (e) => {
    e.preventDefault();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    setIsDragging(true);
    setDragStart({ x: clientX - cropOffset.x, y: clientY - cropOffset.y });
  };

  const handleCropMouseMove = (e) => {
    if (!isDragging) return;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    setCropOffset({
      x: clientX - dragStart.x,
      y: clientY - dragStart.y,
    });
  };

  const handleCropMouseUp = () => {
    setIsDragging(false);
  };

  const handleApplyCrop = () => {
    if (!cropCanvasRef.current) return;
    const croppedBase64 = cropCanvasRef.current.toDataURL('image/jpeg', 0.8);
    setStaffForm((prev) => ({ ...prev, photo: croppedBase64 }));
    setCropModalOpen(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleCancelCrop = () => {
    setCropModalOpen(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // ================= STAFF MANAGEMENT HANDLERS (ADMIN) =================
  const resetStaffForm = () => {
    setEditingStaffId(null);
    setStaffForm({
      name: '',
      empId: '',
      email: '',
      designation: '',
      phone: '',
      role: 'staff',
      password: '',
      photo: '',
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSaveStaff = async (e) => {
    e.preventDefault();
    setStaffMsg('');

    const cleanPhone = staffForm.phone.trim();
    if (!/^\d{10}$/.test(cleanPhone)) {
      setStaffMsgType('danger');
      setStaffMsg('Please enter a valid 10-digit Phone Number!');
      return;
    }

    try {
      const url = editingStaffId
        ? `${API_URL}/api/employees/${editingStaffId}`
        : `${API_URL}/api/employees`;
      const method = editingStaffId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          ...staffForm,
          name: staffForm.name.trim(),
          empId: staffForm.empId.trim().toUpperCase(),
          email: staffForm.email.trim().toLowerCase(),
          phone: cleanPhone,
        }),
      });

      if (res.status === 401) {
        handleLogout();
        return;
      }

      const data = await res.json();
      if (res.ok) {
        setStaffMsgType('success');
        setStaffMsg(
          editingStaffId
            ? 'Staff details updated successfully!'
            : 'New staff added successfully!'
        );
        resetStaffForm();
        fetchStaff();
        fetchAttendance();
      } else {
        setStaffMsgType('danger');
        setStaffMsg(data.message || 'Operation failed');
      }
    } catch {
      setStaffMsgType('danger');
      setStaffMsg('Error connecting to server');
    }
  };

  const handleEditStaffClick = (staff) => {
    setStaffMsg('');
    setEditingStaffId(staff._id);
    setStaffForm({
      name: staff.name || '',
      empId: staff.empId || '',
      email: staff.email || '',
      designation: staff.designation || '',
      phone: staff.phone || '',
      role: staff.role || 'staff',
      password: '',
      photo: staff.photo || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteStaff = async (id, name, empIdToDelete) => {
    if (
      !window.confirm(
        `Are you sure you want to delete ${name} (${empIdToDelete})? Their Employee ID "${empIdToDelete}" and all attendance records will be removed.`
      )
    )
      return;

    try {
      const res = await fetch(`${API_URL}/api/employees/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(false),
      });
      if (res.status === 401) {
        handleLogout();
        return;
      }
      const data = await res.json();
      if (res.ok) {
        setStaffMsgType('warning');
        setStaffMsg(data.message || `${name} (${empIdToDelete}) deleted successfully.`);
        if (editingStaffId === id) resetStaffForm();
        if (selectedEmpFilter === empIdToDelete) setSelectedEmpFilter('ALL');
        fetchStaff();
        fetchAttendance();
      }
    } catch {
      setStaffMsgType('danger');
      setStaffMsg('Failed to delete staff');
    }
  };

  const getStatusBadgeClass = (status) => {
    if (!status) return 'bg-secondary';
    if (status.includes('Rejected') || status.startsWith('Leave') || status.includes('Incomplete'))
      return 'bg-danger';
    if (status.includes('Pending')) return 'bg-warning text-dark';
    if (status.includes('Half Day')) return 'bg-info text-dark';
    if (status.includes('Sunday')) return 'bg-secondary';
    return 'bg-success';
  };

  // ================= REUSABLE REPORT VIEW COMPONENT =================
  const renderReportSection = () => {
    const reportableStaff = staffList.filter(
      (s) => s.role !== 'admin' || records.some((r) => r.empId === s.empId)
    );
    const currentYearNum = new Date().getFullYear();
    const yearOptions = [currentYearNum - 1, currentYearNum, currentYearNum + 1].map(String);

    return (
      <div className="card shadow-sm border-0 p-4 mb-4" style={{ borderRadius: '12px' }}>
        <div className="d-flex flex-wrap justify-content-between align-items-center mb-3 gap-2">
          <div>
            <h5 className="fw-bold text-primary mb-0">
              📊 Attendance Reports (Full Day / Half Day / Leave Summary)
            </h5>
            <small className="text-muted">
              {activeRange.label} • Working Days (Mon–Sat): {reportData.workingDates.length}
            </small>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            {/* Period Mode Buttons */}
            <div className="btn-group shadow-sm" role="group">
              {[
                { id: 'daily', label: '📅 Daily' },
                { id: 'weekly', label: '📆 Weekly' },
                { id: 'monthly', label: '🗓️ Monthly' },
                { id: 'yearly', label: '📈 Yearly' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReportPeriod(tab.id)}
                  className={`btn btn-sm fw-semibold ${
                    reportPeriod === tab.id ? 'btn-primary' : 'btn-outline-primary'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Excel & PDF Export Buttons */}
            <div className="d-flex gap-2">
              <button
                type="button"
                onClick={handleExportExcel}
                className="btn btn-sm btn-success fw-semibold shadow-sm"
                title="Download as Excel (CSV)"
              >
                📥 Excel
              </button>
              <button
                type="button"
                onClick={handleExportPDF}
                className="btn btn-sm btn-danger fw-semibold shadow-sm"
                title="Download / Print as PDF"
              >
                📄 PDF
              </button>
            </div>
          </div>
        </div>

        {/* Filter Controls Row */}
        <div className="row g-3 bg-light p-3 rounded border mb-4 align-items-end">
          {employee.role === 'admin' && (
            <div className="col-md-5">
              <label className="form-label small fw-bold mb-1">
                Select Staff (All Employees / Individual)
              </label>
              <select
                className="form-select"
                value={selectedEmpFilter}
                onChange={(e) => setSelectedEmpFilter(e.target.value)}
              >
                <option value="ALL">👥 All Employees Together (എല്ലാ സ്റ്റാഫും ഒരുമിച്ച്)</option>
                {reportableStaff.map((st) => (
                  <option key={st.empId} value={st.empId}>
                    👤 {st.name} ({st.empId}) {st.designation ? `- ${st.designation}` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={employee.role === 'admin' ? 'col-md-4' : 'col-md-6'}>
            {reportPeriod === 'daily' && (
              <>
                <label className="form-label small fw-bold mb-1">Select Date (ദിവസം)</label>
                <input
                  type="date"
                  className="form-control"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                />
              </>
            )}

            {reportPeriod === 'weekly' && (
              <>
                <label className="form-label small fw-bold mb-1">Select Week (ആഴ്ച)</label>
                <input
                  type="week"
                  className="form-control"
                  value={selectedWeek}
                  onChange={(e) => setSelectedWeek(e.target.value)}
                />
              </>
            )}

            {reportPeriod === 'monthly' && (
              <>
                <label className="form-label small fw-bold mb-1">Select Month (മാസം)</label>
                <input
                  type="month"
                  className="form-control"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                />
              </>
            )}

            {reportPeriod === 'yearly' && (
              <>
                <label className="form-label small fw-bold mb-1">Select Year (വർഷം)</label>
                <select
                  className="form-select"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                >
                  {yearOptions.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>

          <div className={employee.role === 'admin' ? 'col-md-3' : 'col-md-6'}>
            <button
              type="button"
              onClick={() => {
                setSelectedDate(getLocalDateStr());
                setSelectedWeek(getCurrentWeekStr());
                setSelectedMonth(getCurrentMonthStr());
                setSelectedYear(String(new Date().getFullYear()));
                if (employee.role === 'admin') setSelectedEmpFilter('ALL');
              }}
              className="btn btn-outline-secondary w-100"
            >
              ↺ Current Period / Reset
            </button>
          </div>
        </div>

        {/* Summary Count Cards */}
        <div className="row g-3 mb-4 text-center">
          <div className="col-6 col-md-3">
            <div className="p-3 rounded border bg-success-subtle border-success">
              <div className="small fw-bold text-success text-uppercase">Full Days</div>
              <div className="fs-3 fw-bold text-success">{reportData.totals.fullDays}</div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div className="p-3 rounded border bg-info-subtle border-info">
              <div className="small fw-bold text-info-emphasis text-uppercase">Half Days</div>
              <div className="fs-3 fw-bold text-info-emphasis">{reportData.totals.halfDays}</div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div className="p-3 rounded border bg-danger-subtle border-danger">
              <div className="small fw-bold text-danger text-uppercase">Leaves (Absent)</div>
              <div className="fs-3 fw-bold text-danger">{reportData.totals.leaves}</div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div className="p-3 rounded border bg-warning-subtle border-warning">
              <div className="small fw-bold text-warning-emphasis text-uppercase">Total Worked Hours</div>
              <div className="fs-4 fw-bold text-warning-emphasis mt-1">
                {formatMinutesToHours(reportData.totals.totalMins)}
              </div>
            </div>
          </div>
        </div>

        {/* VIEW A: ALL EMPLOYEES CONSOLIDATED SUMMARY TABLE */}
        {employee.role === 'admin' && effectiveEmpFilter === 'ALL' && (
          <div className="mb-4">
            <h6 className="fw-bold mb-2 text-dark">
              👥 All Employees Summary ({activeRange.label})
            </h6>
            {reportData.employeeSummaries.length === 0 ? (
              <p className="text-muted small">No staff registered yet.</p>
            ) : (
              <div className="table-responsive">
                <table className="table table-bordered table-hover align-middle mb-0">
                  <thead className="table-primary">
                    <tr>
                      <th>Photo</th>
                      <th>Emp ID</th>
                      <th>Name</th>
                      <th>Designation</th>
                      <th className="text-center">Working Days</th>
                      <th className="text-center text-success">Full Days</th>
                      <th className="text-center text-info-emphasis">Half Days</th>
                      <th className="text-center text-danger">Leaves</th>
                      <th className="text-center">Total Hours</th>
                      <th className="text-center">Individual Report</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.employeeSummaries.map((item) => (
                      <tr key={item.empId}>
                        <td>
                          {item.photo ? (
                            <img
                              src={item.photo}
                              alt={item.name}
                              className="rounded-circle border"
                              style={{ width: '36px', height: '36px', objectFit: 'cover' }}
                            />
                          ) : (
                            <span className="badge bg-secondary rounded-circle p-2">👤</span>
                          )}
                        </td>
                        <td className="fw-semibold">{item.empId}</td>
                        <td className="fw-semibold">{item.name}</td>
                        <td>{item.designation}</td>
                        <td className="text-center">{item.workingDaysCount}</td>
                        <td className="text-center">
                          <span className="badge bg-success fs-6">{item.fullDays}</span>
                        </td>
                        <td className="text-center">
                          <span className="badge bg-info text-dark fs-6">{item.halfDays}</span>
                        </td>
                        <td className="text-center">
                          <span className="badge bg-danger fs-6">{item.leaves}</span>
                        </td>
                        <td className="text-center fw-semibold">{item.totalHours}</td>
                        <td className="text-center">
                          <button
                            type="button"
                            onClick={() => setSelectedEmpFilter(item.empId)}
                            className="btn btn-sm btn-outline-primary"
                          >
                            View Details →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* VIEW B: INDIVIDUAL EMPLOYEE YEARLY BREAKDOWN */}
        {effectiveEmpFilter !== 'ALL' && reportPeriod === 'yearly' && (
          <div className="mb-4">
            <h6 className="fw-bold mb-2 text-dark">
              📈 Month-by-Month Breakdown ({selectedYear})
            </h6>
            <div className="table-responsive">
              <table className="table table-bordered table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Month</th>
                    <th className="text-center">Working Days</th>
                    <th className="text-center">Full Days</th>
                    <th className="text-center">Half Days</th>
                    <th className="text-center">Leaves</th>
                    <th className="text-center">Total Hours</th>
                    <th className="text-center">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {reportData.individualMonthlyBreakdown.map((m) => (
                    <tr key={m.monthStr}>
                      <td className="fw-semibold">{m.monthName}</td>
                      <td className="text-center">{m.workingDays}</td>
                      <td className="text-center">
                        <span className="badge bg-success">{m.fullDays}</span>
                      </td>
                      <td className="text-center">
                        <span className="badge bg-info text-dark">{m.halfDays}</span>
                      </td>
                      <td className="text-center">
                        <span className="badge bg-danger">{m.leaves}</span>
                      </td>
                      <td className="text-center">{m.totalHours}</td>
                      <td className="text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedMonth(m.monthStr);
                            setReportPeriod('monthly');
                          }}
                          className="btn btn-sm btn-outline-secondary"
                        >
                          Open Month
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* VIEW C: INDIVIDUAL EMPLOYEE DAILY / WEEKLY / MONTHLY DAY-BY-DAY LOG */}
        {effectiveEmpFilter !== 'ALL' && reportPeriod !== 'yearly' && (
          <div className="mb-4">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <h6 className="fw-bold mb-0 text-dark">
                📅 Day-by-Day Attendance Status ({activeRange.label})
              </h6>
              {employee.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => setSelectedEmpFilter('ALL')}
                  className="btn btn-sm btn-outline-primary"
                >
                  ← Back to All Employees
                </button>
              )}
            </div>
            {reportData.individualDailyBreakdown.length === 0 ? (
              <p className="text-muted small">Selected date is in the future.</p>
            ) : (
              <div className="table-responsive">
                <table className="table table-bordered table-hover align-middle mb-0">
                  <thead className="table-light">
                    <tr>
                      <th>Date</th>
                      <th>Day</th>
                      <th>Status (Full / Half / Leave)</th>
                      <th>Check In</th>
                      <th>Check Out</th>
                      <th>Hours</th>
                      <th>Photo</th>
                      <th>Location</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.individualDailyBreakdown.map((d) => (
                      <tr key={d.date}>
                        <td className="fw-semibold">{d.date}</td>
                        <td>{d.dayName}</td>
                        <td>
                          <span className={`badge ${getStatusBadgeClass(d.dayResult)}`}>
                            {d.dayResult}
                          </span>
                        </td>
                        <td>{d.checkInTime}</td>
                        <td>{d.checkOutTime}</td>
                        <td>{d.workingHours}</td>
                        <td>
                          {d.photo ? (
                            <img
                              src={d.photo}
                              alt="Check-in"
                              style={{ width: '42px', height: '34px', objectFit: 'cover', borderRadius: '4px' }}
                            />
                          ) : (
                            '-'
                          )}
                        </td>
                        <td>
                          {d.mapLink ? (
                            <a
                              href={d.mapLink}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-sm btn-outline-primary"
                            >
                              Map 📍
                            </a>
                          ) : (
                            '-'
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* VIEW D: DETAILED PUNCH LOGS FOR SELECTED PERIOD */}
        <div>
          <h6 className="fw-bold mb-2 text-dark">
            🕒 Check-In / Check-Out Logs in Selected Period ({reportData.periodRecords.length})
          </h6>
          {reportData.periodRecords.length === 0 ? (
            <p className="text-muted small mb-0">No punch records found for this period.</p>
          ) : (
            <div className="table-responsive">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Emp ID</th>
                    <th>Name</th>
                    <th>Date</th>
                    <th>Photo</th>
                    <th>Location</th>
                    <th>Check In</th>
                    <th>Check Out</th>
                    <th>Hours</th>
                    <th>Day Type</th>
                    <th>Status</th>
                    {employee.role === 'admin' && <th>Admin Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {reportData.periodRecords.map((rec, index) => (
                    <tr key={rec._id || index}>
                      <td>{rec.empId}</td>
                      <td className="fw-semibold">{rec.empName || '-'}</td>
                      <td>{rec.date}</td>
                      <td>
                        {rec.photo ? (
                          <img
                            src={rec.photo}
                            alt="Staff"
                            style={{ width: '46px', height: '36px', objectFit: 'cover', borderRadius: '6px' }}
                          />
                        ) : (
                          '-'
                        )}
                      </td>
                      <td>
                        {rec.location && rec.location.mapLink ? (
                          <a
                            href={rec.location.mapLink}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-sm btn-outline-primary"
                          >
                            View Map 📍
                          </a>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td>{rec.checkInTime || '-'}</td>
                      <td>{rec.checkOutTime || '-'}</td>
                      <td>{rec.workingHours || '-'}</td>
                      <td>
                        {rec.dayType && rec.dayType !== '-' ? (
                          <span className="badge bg-secondary">{rec.dayType}</span>
                        ) : (
                          '-'
                        )}
                      </td>
                      <td>
                        <span className={`badge ${getStatusBadgeClass(rec.status)}`}>
                          {rec.status}
                        </span>
                      </td>
                      {employee.role === 'admin' && (
                        <td>
                          <div className="d-flex align-items-center gap-1">
                            {rec.approvalStatus === 'Pending' ? (
                              <>
                                <button
                                  onClick={() => handleApproval(rec._id, 'Approved')}
                                  className="btn btn-sm btn-success"
                                >
                                  Approve
                                </button>
                                <button
                                  onClick={() => handleApproval(rec._id, 'Rejected')}
                                  className="btn btn-sm btn-danger"
                                >
                                  Reject
                                </button>
                              </>
                            ) : (
                              <span className="text-muted small me-1">{rec.approvalStatus}</span>
                            )}
                            <button
                              onClick={() => handleDeleteAttendance(rec._id, rec.empName)}
                              className="btn btn-sm btn-outline-danger"
                              title="Delete Record"
                            >
                              🗑️
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-vh-100 bg-light">
      {/* Navbar */}
      <nav className="navbar navbar-dark bg-primary px-4 shadow-sm">
        <span className="navbar-brand fw-bold mb-0 h1">Attendance Tracker</span>
        <div className="d-flex align-items-center gap-3">
          <span className="text-white small">
            {employee.name} ({employee.empId})
          </span>
          <button onClick={handleLogout} className="btn btn-outline-light btn-sm">
            Logout
          </button>
        </div>
      </nav>

      {/* Main Content */}
      <div className="container py-4">
        {/* Admin Navigation Tabs */}
        {employee.role === 'admin' && (
          <div className="d-flex flex-wrap justify-content-center gap-3 mb-4">
            <button
              onClick={() => setActiveTab('attendance')}
              className={`btn px-4 py-2 fw-semibold ${
                activeTab === 'attendance' ? 'btn-primary shadow-sm' : 'btn-outline-primary'
              }`}
            >
              📋 Check-In & Live Logs
            </button>
            <button
              onClick={() => setActiveTab('reports')}
              className={`btn px-4 py-2 fw-semibold ${
                activeTab === 'reports' ? 'btn-primary shadow-sm' : 'btn-outline-primary'
              }`}
            >
              📊 Attendance Reports (Day / Week / Month / Year)
            </button>
            <button
              onClick={() => setActiveTab('staff')}
              className={`btn px-4 py-2 fw-semibold ${
                activeTab === 'staff' ? 'btn-primary shadow-sm' : 'btn-outline-primary'
              }`}
            >
              👥 Manage Staff (Add / Edit / Delete)
            </button>
          </div>
        )}

        {/* ==================== TAB 1: CHECK-IN & LIVE ATTENDANCE VIEW ==================== */}
        {activeTab === 'attendance' && (
          <>
            <div className="row justify-content-center">
              <div className="col-md-6">
                <div className="card shadow-sm border-0 p-4 text-center mb-4" style={{ borderRadius: '12px' }}>
                  <h4 className="fw-bold text-dark mb-1">Welcome, {employee.name}!</h4>
                  <p className="text-muted mb-2">
                    Employee ID: <strong>{employee.empId}</strong> | Role:{' '}
                    <span className="badge bg-secondary text-uppercase">{employee.role}</span>
                  </p>
                  <p className="small text-primary fw-semibold mb-4">
                    On-Time Check-In: 7:00 AM – 9:00 AM (After 9:00 AM requires Admin Approval)
                  </p>

                  {cameraOpen && (
                    <div className="mb-3">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        className="rounded border mb-2"
                        style={{ width: '100%', maxWidth: '300px' }}
                      />
                      <canvas ref={canvasRef} style={{ display: 'none' }} />
                      <div className="d-flex gap-2 justify-content-center">
                        <button
                          onClick={handleCaptureAndCheckIn}
                          disabled={submitting}
                          className="btn btn-primary fw-semibold"
                        >
                          {submitting ? 'Submitting...' : 'Capture Photo & Submit'}
                        </button>
                        <button onClick={stopCamera} className="btn btn-outline-secondary">
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {!cameraOpen && (
                    <div className="d-flex flex-column align-items-center gap-2">
                      {!hasCheckedIn && (
                        <button
                          onClick={handleStartCamera}
                          className="btn btn-success px-5 py-2 fw-semibold shadow-sm"
                        >
                          📸 Check In (Photo + GPS)
                        </button>
                      )}

                      {hasCheckedIn && !hasCheckedOut && (
                        <div className="d-flex flex-wrap gap-3 justify-content-center align-items-center">
                          <span className="badge bg-success-subtle text-success border border-success px-3 py-2">
                            ✓ Checked In at {todayRecord.checkInTime}
                          </span>
                          <button
                            onClick={handleCheckOut}
                            className="btn btn-warning px-4 py-2 fw-semibold shadow-sm"
                          >
                            🚪 Check Out
                          </button>
                        </div>
                      )}

                      {hasCheckedIn && hasCheckedOut && (
                        <div className="alert alert-secondary mb-0 py-2 px-4 fw-semibold">
                          ✓ Today's Attendance Completed ({todayRecord.checkInTime} – {todayRecord.checkOutTime})
                        </div>
                      )}
                    </div>
                  )}

                  {statusMsg && (
                    <div className={`alert alert-${msgType} mt-4 mb-0 py-2`}>
                      {statusMsg}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {employee.role !== 'admin' && renderReportSection()}

            {employee.role === 'admin' && (
              <div className="row justify-content-center">
                <div className="col-12">
                  <div className="card shadow-sm border-0 p-4" style={{ borderRadius: '12px' }}>
                    <div className="d-flex justify-content-between align-items-center mb-3">
                      <h5 className="fw-bold mb-0">All Staff Recent Attendance & Approvals</h5>
                      <button
                        onClick={() => setActiveTab('reports')}
                        className="btn btn-sm btn-primary"
                      >
                        Open Detailed Reports (Day / Week / Month / Year) →
                      </button>
                    </div>
                    {records.length === 0 ? (
                      <p className="text-muted mb-0">No attendance records found yet.</p>
                    ) : (
                      <div className="table-responsive">
                        <table className="table table-hover align-middle mb-0">
                          <thead className="table-light">
                            <tr>
                              <th>Employee ID</th>
                              <th>Name</th>
                              <th>Date</th>
                              <th>Photo</th>
                              <th>Location</th>
                              <th>Check In</th>
                              <th>Check Out</th>
                              <th>Hours</th>
                              <th>Day Type</th>
                              <th>Status</th>
                              <th>Admin Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {records.map((rec, index) => (
                              <tr key={rec._id || index}>
                                <td>{rec.empId}</td>
                                <td className="fw-semibold">{rec.empName || '-'}</td>
                                <td>{rec.date}</td>
                                <td>
                                  {rec.photo ? (
                                    <img
                                      src={rec.photo}
                                      alt="Staff"
                                      style={{ width: '50px', height: '40px', objectFit: 'cover', borderRadius: '6px' }}
                                    />
                                  ) : (
                                    '-'
                                  )}
                                </td>
                                <td>
                                  {rec.location && rec.location.mapLink ? (
                                    <a
                                      href={rec.location.mapLink}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="btn btn-sm btn-outline-primary"
                                    >
                                      View Map 📍
                                    </a>
                                  ) : (
                                    '-'
                                  )}
                                </td>
                                <td>{rec.checkInTime || '-'}</td>
                                <td>{rec.checkOutTime || '-'}</td>
                                <td>{rec.workingHours || '-'}</td>
                                <td>
                                  {rec.dayType && rec.dayType !== '-' ? (
                                    <span className="badge bg-secondary">{rec.dayType}</span>
                                  ) : (
                                    '-'
                                  )}
                                </td>
                                <td>
                                  <span className={`badge ${getStatusBadgeClass(rec.status)}`}>
                                    {rec.status}
                                  </span>
                                </td>
                                <td>
                                  <div className="d-flex align-items-center gap-1">
                                    {rec.approvalStatus === 'Pending' ? (
                                      <>
                                        <button
                                          onClick={() => handleApproval(rec._id, 'Approved')}
                                          className="btn btn-sm btn-success"
                                        >
                                          Approve
                                        </button>
                                        <button
                                          onClick={() => handleApproval(rec._id, 'Rejected')}
                                          className="btn btn-sm btn-danger"
                                        >
                                          Reject
                                        </button>
                                      </>
                                    ) : (
                                      <span className="text-muted small me-1">{rec.approvalStatus}</span>
                                    )}
                                    <button
                                      onClick={() => handleDeleteAttendance(rec._id, rec.empName)}
                                      className="btn btn-sm btn-outline-danger"
                                      title="Delete Record"
                                    >
                                      🗑️
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* ==================== TAB 2: ATTENDANCE REPORTS (ADMIN) ==================== */}
        {employee.role === 'admin' && activeTab === 'reports' && renderReportSection()}

        {/* ==================== TAB 3: MANAGE STAFF (ADMIN ONLY) ==================== */}
        {employee.role === 'admin' && activeTab === 'staff' && (
          <div className="row g-4">
            {/* Add / Edit Staff Form */}
            <div className="col-lg-4">
              <div className="card shadow-sm border-0 p-4" style={{ borderRadius: '12px' }}>
                <h5 className="fw-bold text-primary mb-3">
                  {editingStaffId ? '✏️ Edit Staff Details' : '➕ Add New Staff'}
                </h5>

                <form onSubmit={handleSaveStaff}>
                  <div className="text-center mb-3 p-3 bg-light rounded border">
                    {staffForm.photo ? (
                      <div>
                        <img
                          src={staffForm.photo}
                          alt="Preview"
                          className="rounded-circle border shadow-sm mb-2"
                          style={{ width: '90px', height: '90px', objectFit: 'cover' }}
                        />
                        <div className="d-flex justify-content-center gap-2 mb-2">
                          <button
                            type="button"
                            onClick={() => openCropEditor(staffForm.photo)}
                            className="btn btn-sm btn-outline-primary"
                          >
                            ✂️ Crop / Edit Photo
                          </button>
                          <button
                            type="button"
                            onClick={() => setStaffForm({ ...staffForm, photo: '' })}
                            className="btn btn-sm btn-outline-danger"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className="rounded-circle bg-secondary text-white d-inline-flex align-items-center justify-content-center mb-2"
                        style={{ width: '85px', height: '85px', fontSize: '28px' }}
                      >
                        👤
                      </div>
                    )}
                    <div>
                      <label className="form-label small fw-semibold mb-1">
                        Upload Photo Only (JPG, PNG, WEBP | 250×250 px)
                      </label>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg, image/png, image/webp"
                        className="form-control form-control-sm"
                        onChange={handleStaffPhotoUpload}
                      />
                      <small className="text-muted d-block mt-1" style={{ fontSize: '11px' }}>
                        Only photos allowed. Documents (PDF, Word, etc.) are blocked.
                      </small>
                    </div>
                  </div>

                  <div className="mb-2">
                    <label className="form-label small fw-semibold mb-1">Full Name *</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. Rahul Kumar"
                      value={staffForm.name}
                      onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                      required
                    />
                  </div>

                  <div className="mb-2">
                    <label className="form-label small fw-semibold mb-1">Employee ID *</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. EMP03"
                      value={staffForm.empId}
                      onChange={(e) =>
                        setStaffForm({ ...staffForm, empId: e.target.value.toUpperCase() })
                      }
                      required
                    />
                  </div>

                  <div className="mb-2">
                    <label className="form-label small fw-semibold mb-1">Phone Number (Mandatory) *</label>
                    <input
                      type="tel"
                      className="form-control"
                      placeholder="e.g. 9876543210 (10 digits)"
                      maxLength="10"
                      value={staffForm.phone}
                      onChange={(e) =>
                        setStaffForm({ ...staffForm, phone: e.target.value.replace(/\D/g, '') })
                      }
                      required
                    />
                  </div>

                  <div className="mb-2">
                    <label className="form-label small fw-semibold mb-1">Email ID</label>
                    <input
                      type="email"
                      className="form-control"
                      placeholder="e.g. rahul@example.com"
                      value={staffForm.email}
                      onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                    />
                  </div>

                  <div className="mb-2">
                    <label className="form-label small fw-semibold mb-1">Designation / Post</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. Teacher / Accountant / Manager"
                      value={staffForm.designation}
                      onChange={(e) => setStaffForm({ ...staffForm, designation: e.target.value })}
                    />
                  </div>

                  <div className="mb-2">
                    <label className="form-label small fw-semibold mb-1">Role</label>
                    <select
                      className="form-select"
                      value={staffForm.role}
                      onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}
                    >
                      <option value="staff">Staff</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>

                  <div className="mb-3">
                    <label className="form-label small fw-semibold mb-1">
                      {editingStaffId ? 'New Password (leave blank to keep old)' : 'Password *'}
                    </label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Enter password"
                      value={staffForm.password}
                      onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                      required={!editingStaffId}
                    />
                  </div>

                  <div className="d-flex gap-2">
                    <button type="submit" className="btn btn-success w-100 fw-semibold">
                      {editingStaffId ? 'Update Staff' : 'Add Staff'}
                    </button>
                    {editingStaffId && (
                      <button
                        type="button"
                        onClick={resetStaffForm}
                        className="btn btn-outline-secondary"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>

                {staffMsg && (
                  <div className={`alert alert-${staffMsgType} mt-3 mb-0 py-2 text-center small`}>
                    {staffMsg}
                  </div>
                )}
              </div>
            </div>

            {/* Staff List Table (Edit & Delete) */}
            <div className="col-lg-8">
              <div className="card shadow-sm border-0 p-4" style={{ borderRadius: '12px' }}>
                <h5 className="fw-bold mb-3">All Registered Staff ({staffList.length})</h5>

                {staffList.length === 0 ? (
                  <p className="text-muted mb-0">No staff registered yet.</p>
                ) : (
                  <div className="table-responsive">
                    <table className="table table-hover align-middle mb-0">
                      <thead className="table-light">
                        <tr>
                          <th>Photo</th>
                          <th>ID</th>
                          <th>Name</th>
                          <th>Phone</th>
                          <th>Email</th>
                          <th>Designation</th>
                          <th>Role</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {staffList.map((staff) => (
                          <tr key={staff._id}>
                            <td>
                              {staff.photo ? (
                                <img
                                  src={staff.photo}
                                  alt={staff.name}
                                  className="rounded-circle border"
                                  style={{ width: '42px', height: '42px', objectFit: 'cover' }}
                                />
                              ) : (
                                <span className="badge bg-secondary rounded-circle p-2">👤</span>
                              )}
                            </td>
                            <td className="fw-semibold">{staff.empId}</td>
                            <td>{staff.name}</td>
                            <td>{staff.phone || '-'}</td>
                            <td>{staff.email || '-'}</td>
                            <td>{staff.designation || '-'}</td>
                            <td>
                              <span
                                className={`badge text-uppercase ${
                                  staff.role === 'admin' ? 'bg-primary' : 'bg-secondary'
                                }`}
                              >
                                {staff.role}
                              </span>
                            </td>
                            <td>
                              <div className="d-flex gap-2">
                                <button
                                  onClick={() => handleEditStaffClick(staff)}
                                  className="btn btn-sm btn-outline-primary"
                                >
                                  Edit
                                </button>
                                {staff.empId !== employee.empId && (
                                  <button
                                    onClick={() =>
                                      handleDeleteStaff(staff._id, staff.name, staff.empId)
                                    }
                                    className="btn btn-sm btn-outline-danger"
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ==================== PHOTO CROP & EDIT MODAL ==================== */}
      {cropModalOpen && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex justify-content-center align-items-center"
          style={{ backgroundColor: 'rgba(0,0,0,0.65)', zIndex: 1050 }}
        >
          <div className="card shadow-lg border-0 p-4" style={{ width: '100%', maxWidth: '400px', borderRadius: '14px' }}>
            <h5 className="fw-bold text-center text-primary mb-1">✂️ Crop & Edit Photo</h5>
            <p className="text-muted text-center small mb-3">
              Drag photo to adjust position (Output: 250 × 250 px)
            </p>

            <div className="d-flex justify-content-center mb-3">
              <div
                className="border border-2 border-primary rounded overflow-hidden shadow-sm"
                style={{ width: '250px', height: '250px', cursor: isDragging ? 'grabbing' : 'grab', touchAction: 'none' }}
              >
                <canvas
                  ref={cropCanvasRef}
                  onMouseDown={handleCropMouseDown}
                  onMouseMove={handleCropMouseMove}
                  onMouseUp={handleCropMouseUp}
                  onMouseLeave={handleCropMouseUp}
                  onTouchStart={handleCropMouseDown}
                  onTouchMove={handleCropMouseMove}
                  onTouchEnd={handleCropMouseUp}
                  style={{ display: 'block', width: '250px', height: '250px' }}
                />
              </div>
            </div>

            <div className="mb-2">
              <div className="d-flex justify-content-between small fw-semibold">
                <span>🔍 Zoom</span>
                <span>{Math.round(cropZoom * 100)}%</span>
              </div>
              <input
                type="range"
                className="form-range"
                min="1"
                max="3"
                step="0.05"
                value={cropZoom}
                onChange={(e) => setCropZoom(parseFloat(e.target.value))}
              />
            </div>

            <div className="mb-3">
              <div className="d-flex justify-content-between small fw-semibold">
                <span>☀️ Brightness</span>
                <span>{cropBrightness}%</span>
              </div>
              <input
                type="range"
                className="form-range"
                min="70"
                max="140"
                step="5"
                value={cropBrightness}
                onChange={(e) => setCropBrightness(parseInt(e.target.value, 10))}
              />
            </div>

            <div className="d-flex justify-content-center gap-2 mb-3">
              <button
                type="button"
                onClick={() => setCropRotation((prev) => (prev + 90) % 360)}
                className="btn btn-sm btn-outline-secondary"
              >
                ↻ Rotate 90°
              </button>
              <button
                type="button"
                onClick={() => {
                  setCropZoom(1);
                  setCropRotation(0);
                  setCropBrightness(100);
                  setCropOffset({ x: 0, y: 0 });
                }}
                className="btn btn-sm btn-outline-secondary"
              >
                ↺ Reset
              </button>
            </div>

            <div className="d-flex gap-2">
              <button
                type="button"
                onClick={handleApplyCrop}
                className="btn btn-success w-100 fw-semibold"
              >
                ✓ Save Cropped Photo
              </button>
              <button
                type="button"
                onClick={handleCancelCrop}
                className="btn btn-outline-danger"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Dashboard;


