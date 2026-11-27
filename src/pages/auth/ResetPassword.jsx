import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabaseClient'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Eye, EyeOff, CheckCircle2, Lock } from 'lucide-react'
import { soundManager } from '@/utils/soundEffects'

export default function ResetPassword() {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [success, setSuccess] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMsg('')

    if (password.length < 6) {
      setErrorMsg('Password minimal 6 karakter.')
      return
    }
    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi password tidak cocok.')
      return
    }

    setIsSubmitting(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      soundManager.playSuccess?.()
      setSuccess(true)
      setTimeout(() => navigate('/auth/login', { replace: true }), 2500)
    } catch (err) {
      soundManager.playError?.()
      setErrorMsg(err.message || 'Gagal memperbarui password. Pastikan link reset masih berlaku.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-pixel-navy pixel-bg-dots px-4 py-12">
      <div className="w-full max-w-md">
        <Card className="border-4 border-pixel-gray bg-pixel-panel overflow-hidden">
          <div className="h-2 bg-pixel-blue" />
          <CardHeader className="space-y-2 border-b-4 border-pixel-gray text-center pt-6 pb-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center border-2 border-pixel-blue bg-pixel-blue/10 text-pixel-blue">
              <Lock className="h-6 w-6" />
            </div>
            <CardTitle className="font-pixel text-sm text-pixel-white">ATUR ULANG PASSWORD</CardTitle>
            <CardDescription className="font-retro text-lg text-pixel-peach">
              Masukkan password baru untuk akun Ekskul JHS GM Anda.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-6">
            {success ? (
              <div className="space-y-4 text-center">
                <div className="flex items-center justify-center gap-2 border-2 border-pixel-green bg-pixel-green/10 p-4 font-retro text-lg text-pixel-green">
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                  <span>Password berhasil diperbarui! Mengalihkan ke halaman login...</span>
                </div>
                <Link
                  to="/auth/login"
                  className="inline-block font-retro text-base text-pixel-blue hover:underline"
                >
                  Klik di sini jika tidak dialihkan otomatis
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="new-password" className="font-pixel text-[8px] uppercase tracking-widest text-pixel-lavender">
                    Password Baru
                  </Label>
                  <div className="relative">
                    <Input
                      id="new-password"
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Minimal 6 karakter"
                      className="pr-11"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-pixel-lavender hover:text-pixel-peach"
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirm-password" className="font-pixel text-[8px] uppercase tracking-widest text-pixel-lavender">
                    Konfirmasi Password
                  </Label>
                  <Input
                    id="confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Ulangi password baru"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>

                {errorMsg && (
                  <div className="border-2 border-pixel-red bg-pixel-red/10 p-3 text-center font-retro text-base text-pixel-red">
                    {errorMsg}
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full bg-pixel-blue text-pixel-navy font-pixel text-[10px] h-12 shadow-pixel hover:brightness-110"
                >
                  {isSubmitting ? 'MENYIMPAN...' : 'SIMPAN PASSWORD BARU'}
                </Button>

                <div className="text-center">
                  <Link to="/auth/login" className="font-retro text-base text-pixel-lavender hover:text-pixel-peach">
                    Kembali ke Login
                  </Link>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

