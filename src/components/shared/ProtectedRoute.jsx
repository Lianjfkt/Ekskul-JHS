import { Navigate, Outlet } from 'react-router-dom'
import { useAuthStore } from '../../stores/authStore'

const VALID_ROLES = ['admin', 'coach', 'student', 'parent']

export const ProtectedRoute = ({ allowedRoles }) => {
  const { user, role, isLoading, logout } = useAuthStore()

  if (isLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-pixel-navy">
        <span className="font-retro text-2xl text-pixel-peach pixel-blink">Memuat...</span>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/auth/login" replace />
  }

  if (!role || !VALID_ROLES.includes(role)) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-4 bg-pixel-navy p-6 text-center text-pixel-white">
        <h1 className="font-retro text-2xl text-pixel-red">AKSES TIDAK VALID</h1>
        <p className="max-w-md text-sm text-pixel-peach/80">
          Role akun Anda tidak ditemukan atau belum dikonfigurasi. Silakan keluar dan masuk kembali atau hubungi administrator.
        </p>
        <button
          onClick={() => logout()}
          className="border-2 border-pixel-gray bg-pixel-red px-4 py-2 font-retro text-sm text-white hover:opacity-90"
        >
          KELUAR
        </button>
      </div>
    )
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    // If logged in but wrong role, redirect to their appropriate dashboard
    return <Navigate to={`/${role}/dashboard`} replace />
  }

  return <Outlet />
}

