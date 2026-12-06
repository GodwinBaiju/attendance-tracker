import { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

function Register() {
  const [name, setName] = useState('');
  const [empId, setEmpId] = useState('');
  const [email, setEmail] = useState('');
  const [designation, setDesignation] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [photo, setPhoto] = useState('');
  const [message, setMessage] = useState('');
  const [msgType, setMsgType] = useState('danger');

  // Photo Crop & Edit Modal States
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [loadedImg, setLoadedImg] = useState(null);
  const [cropZoom, setCropZoom] = useState(1);
  const [cropRotation, setCropRotation] = useState(0);
  const [cropBrightness, setCropBrightness] = useState(100);
  const [cropOffset, setCropOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const fileInputRef = useRef(null);
  const cropCanvasRef = useRef(null);
  const navigate = useNavigate();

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
      setMsgType('danger');
      setMessage('Invalid image file! Only valid photos (JPG, PNG, WEBP) are allowed.');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    };
    img.src = imageSrc;
  };

  const handlePhotoUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setMessage('');

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setMsgType('danger');
      setMessage('Only photos (JPG, PNG, WEBP) are allowed! Documents or other files cannot be uploaded.');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMsgType('danger');
      setMessage('Photo size must be less than 5 MB.');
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
    setPhoto(croppedBase64);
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

  const handleRegister = async (e) => {
    e.preventDefault();
    setMessage('');

    const cleanPhone = phone.trim();
    if (!/^\d{10}$/.test(cleanPhone)) {
      setMsgType('danger');
      setMessage('Please enter a valid 10-digit Phone Number!');
      return;
    }

    try {
      const res = await fetch(`${API_URL}/api/employees`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          empId: empId.trim().toUpperCase(),
          email: email.trim().toLowerCase(),
          designation: designation.trim(),
          role: 'staff',
          phone: cleanPhone,
          photo,
          password,
        }),
      });

      const data = await res.json();

      if (res.ok) {
        alert('Staff Registered Successfully! Now Login.');
        navigate('/');
      } else {
        setMsgType('danger');
        setMessage(data.message || 'Registration failed');
      }
    } catch {
      setMsgType('danger');
      setMessage('Server error. Make sure backend is running.');
    }
  };

  return (
    <div className="min-vh-100 py-4 d-flex justify-content-center align-items-center bg-light">
      <div className="card shadow p-4" style={{ width: '100%', maxWidth: '440px', borderRadius: '12px' }}>
        <h3 className="text-center mb-1 text-primary fw-bold">Staff Registration</h3>
        <p className="text-center text-muted small mb-3">Create your employee attendance account</p>

        <form onSubmit={handleRegister}>
          {/* Profile Photo Upload, Preview & Crop/Edit */}
          <div className="text-center mb-3 p-3 bg-light rounded border">
            {photo ? (
              <div>
                <img
                  src={photo}
                  alt="Preview"
                  className="rounded-circle border shadow-sm mb-2"
                  style={{ width: '90px', height: '90px', objectFit: 'cover' }}
                />
                <div className="d-flex justify-content-center gap-2 mb-2">
                  <button
                    type="button"
                    onClick={() => openCropEditor(photo)}
                    className="btn btn-sm btn-outline-primary"
                  >
                    ✂️ Crop / Edit Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => setPhoto('')}
                    className="btn btn-sm btn-outline-danger"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <div
                className="rounded-circle bg-secondary text-white d-inline-flex align-items-center justify-content-center mb-2"
                style={{ width: '80px', height: '80px', fontSize: '26px' }}
              >
                👤
              </div>
            )}
            <div>
              <label className="form-label small fw-semibold mb-1">
                Upload Photo Only (JPG, PNG, WEBP | Output: 250×250 px, ~25 KB)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg, image/png, image/webp"
                className="form-control form-control-sm"
                onChange={handlePhotoUpload}
              />
              <small className="text-muted d-block mt-1" style={{ fontSize: '11px' }}>
                Max upload size: 5 MB. Documents (PDF, Word, etc.) are not allowed.
              </small>
            </div>
          </div>

          <div className="mb-2">
            <input
              type="text"
              className="form-control"
              placeholder="Full Name *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="mb-2">
            <input
              type="text"
              className="form-control"
              placeholder="Employee ID (e.g. EMP01) *"
              value={empId}
              onChange={(e) => setEmpId(e.target.value.toUpperCase())}
              required
            />
          </div>

          <div className="mb-2">
            <input
              type="tel"
              className="form-control"
              placeholder="Phone Number (10 Digits) *"
              maxLength="10"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
              required
            />
          </div>

          <div className="mb-2">
            <input
              type="email"
              className="form-control"
              placeholder="Email ID (e.g. name@example.com)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="mb-2">
            <input
              type="text"
              className="form-control"
              placeholder="Designation / Post (e.g. Teacher / Staff)"
              value={designation}
              onChange={(e) => setDesignation(e.target.value)}
            />
          </div>

          <div className="input-group mb-3">
            <input
              type={showPassword ? 'text' : 'password'}
              className="form-control"
              placeholder="Password *"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button
              type="button"
              className="btn btn-outline-secondary"
              onClick={() => setShowPassword(!showPassword)}
              title={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? '🙈' : '👁️'}
            </button>
          </div>

          <button type="submit" className="btn btn-success w-100 fw-semibold">
            Register as Staff
          </button>
        </form>

        {message && (
          <div className={`alert alert-${msgType} mt-3 py-2 text-center small`}>
            {message}
          </div>
        )}

        <p className="text-center mt-3 mb-0 text-muted small">
          Already have an account?{' '}
          <Link to="/" className="text-decoration-none fw-semibold">
            Login
          </Link>
        </p>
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

export default Register;