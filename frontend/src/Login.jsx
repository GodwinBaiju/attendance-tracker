import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

function Login() {
  const [empId, setEmpId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/employees/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          empId: empId.trim(),
          password,
        }),
      });

      const data = await res.json();

      if (res.ok && data.token) {
        localStorage.setItem('token', data.token);
        localStorage.setItem('employee', JSON.stringify(data.employee));
        navigate('/dashboard');
      } else {
        setError(data.message || 'Invalid Employee ID or Password');
      }
    } catch {
      setError('Cannot connect to server. Please check if backend is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-vh-100 d-flex justify-content-center align-items-center bg-light">
      <div className="card shadow p-4" style={{ width: '100%', maxWidth: '400px', borderRadius: '12px' }}>
        <h3 className="text-center mb-1 text-primary fw-bold">Attendance Tracker</h3>
        <p className="text-center text-muted small mb-4">Sign in to mark or manage attendance</p>

        <form onSubmit={handleLogin}>
          <div className="mb-3">
            <label className="form-label small fw-semibold">Employee ID</label>
            <input
              type="text"
              className="form-control"
              placeholder="Enter Employee ID (e.g. EMP01)"
              value={empId}
              onChange={(e) => setEmpId(e.target.value)}
              required
            />
          </div>

          <div className="mb-3">
            <label className="form-label small fw-semibold">Password</label>
            <div className="input-group">
              <input
                type={showPassword ? 'text' : 'password'}
                className="form-control"
                placeholder="Enter Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="btn btn-outline-secondary"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? '🙈' : '👁️'}
              </button>
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn btn-primary w-100 fw-semibold">
            {loading ? 'Signing in...' : 'Login'}
          </button>
        </form>

        {error && (
          <div className="alert alert-danger mt-3 py-2 text-center small mb-0">
            {error}
          </div>
        )}

        <p className="text-center mt-3 mb-0 text-muted small">
          New Staff?{' '}
          <Link to="/register" className="text-decoration-none fw-semibold">
            Register Here
          </Link>
        </p>
      </div>
    </div>
  );
}

export default Login;