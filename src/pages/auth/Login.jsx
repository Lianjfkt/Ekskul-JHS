import { useState, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import * as z from 'zod'
import { useNavigate, Link } from 'react-router-dom'
import { useAuthStore } from '../../stores/authStore'
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Eye, EyeOff } from 'lucide-react'
import { soundManager } from '@/utils/soundEffects'

const loginSchema = z.object({
  email: z.string().email({ message: "Email tidak valid" }),
  password: z.string().min(6, { message: "Password minimal 6 karakter" }),
})

export default function Login() {
  const navigate = useNavigate()
  const { login } = useAuthStore()
  const [showPassword, setShowPassword] = useState(false)

  const stars = useMemo(() => Array.from({ length: 20 }, (_, i) => ({
    left: `${(i * 37 + 13) % 100}%`,
    top: `${(i * 53 + 7) % 100}%`,
    delay: `${((i * 19) % 20) / 10}s`,
  })), [])
  
  const { register, handleSubmit, formState: { errors, isSubmitting }, setError } = useForm({
    resolver: zodResolver(loginSchema),
  })

  const onSubmit = async (data) => {
    try {
      const loginResult = await login(data.email, data.password)
      const targetRole = loginResult?.role || useAuthStore.getState().role
      if (targetRole) {
        soundManager.playSuccess?.()
        navigate(`/${targetRole}/dashboard`, { replace: true })
      } else {
        setError("root", { message: "Akun Anda tidak memiliki role yang valid. Hubungi administrator." })
      }
    } catch (error) {
      soundManager.playError?.()
      setError("root", { message: "Login gagal. Periksa kembali email dan password Anda." })
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-pixel-navy pixel-bg-dots overflow-hidden px-4 py-12 sm:px-6 lg:px-8">
      {/* Pixel art decorative stars */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {stars.map((s, i) => (
          <div
            key={i}
            className="absolute w-1 h-1 bg-pixel-white/30"
            style={{
              left: s.left,
              top: s.top,
              animationDelay: s.delay,
            }}
          />
        ))}
      </div>

      {/* Large watermark / shadow logo behind card */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <img
          src="/logo.png"
          alt=""
          className="w-[520px] h-[520px] object-contain opacity-[0.04] select-none"
          style={{ filter: 'blur(2px)' }}
        />
      </div>

      {/* Pixel grid overlay */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(95,87,79,0.08)_1px,transparent_1px),linear-gradient(to_bottom,rgba(95,87,79,0.08)_1px,transparent_1px)] bg-[size:16px_16px] pointer-events-none" />

      <div className="relative z-10 w-full max-w-md">
        <Card className="border-4 border-pixel-gray bg-pixel-panel overflow-hidden">
          {/* Top pixel accent bar */}
          <div className="h-2 bg-pixel-blue" />
          
          <CardHeader className="space-y-3 flex flex-col items-center pt-8 pb-5 border-b-4 border-pixel-gray">
            {/* School Logo with white circle background */}
            <div className="relative">
              {/* Outer blue glow */}
              <div className="absolute inset-0 rounded-full blur-xl opacity-50 bg-pixel-blue scale-125" />
              {/* White circle background */}
              <div className="relative w-32 h-32 rounded-full bg-white flex items-center justify-center shadow-[0_0_24px_rgba(255,255,255,0.35)]">
                <img
                  src="/logo.png"
                  alt="Logo JHS Global Madani"
                  className="w-28 h-28 object-contain"
                />
              </div>
            </div>
            <CardTitle className="text-base font-pixel text-pixel-white pixel-text-shadow text-center leading-loose tracking-wide" style={{ textShadow: '0 0 12px rgba(100,136,234,0.9), 2px 2px 0 #0a0f1e' }}>
              Ekskul JHS GM
            </CardTitle>
            <CardDescription className="text-pixel-peach font-retro text-xl text-center font-semibold" style={{ textShadow: '1px 1px 4px rgba(0,0,0,0.8)' }}>
              Aplikasi Layanan Kegiatan Ekstrakurikuler<br />Junior High School Global Madani
            </CardDescription>
          </CardHeader>
          
          <CardContent className="px-8 pb-8 pt-6">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="email" className="font-pixel text-[8px] uppercase tracking-widest text-pixel-lavender">
                  Email
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="nama@sekolah.com"
                  {...register("email")}
                />
                {errors.email && <p className="font-retro text-base text-pixel-red mt-1">! {errors.email.message}</p>}
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label htmlFor="password" className="font-pixel text-[8px] uppercase tracking-widest text-pixel-lavender">
                    Password
                  </Label>
                  <span className="font-retro text-sm text-pixel-lavender/70">Min. 6 karakter</span>
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    className="pr-11"
                    {...register("password")}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      soundManager.playBlip?.()
                      setShowPassword(!showPassword)
                    }}
                    aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-pixel-lavender hover:text-pixel-peach focus:outline-none transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                {errors.password && <p className="font-retro text-base text-pixel-red mt-1">! {errors.password.message}</p>}
              </div>

              <div className="flex justify-end">
                <span className="font-retro text-sm text-pixel-lavender hover:text-pixel-peach transition-colors">
                  Lupa password? Hubungi Admin Sekolah
                </span>
              </div>

              {errors.root && (
                <div className="p-3 bg-pixel-red/10 border-3 border-pixel-red text-pixel-red font-retro text-lg text-center">
                  {errors.root.message}
                </div>
              )}

              <Button 
                type="submit" 
                className="w-full bg-pixel-blue text-pixel-navy font-pixel text-[10px] h-12 shadow-pixel hover:brightness-110" 
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="pixel-blink">LOADING...</span>
                  </span>
                ) : (
                  "MASUK"
                )}
              </Button>
              <div className="text-center font-retro text-lg text-pixel-lavender mt-4">
                Belum punya akun? <Link to="/auth/register" className="text-pixel-green hover:text-pixel-yellow font-bold">Daftar sebagai Siswa</Link>
              </div>
            </form>
          </CardContent>

          <CardFooter className="flex flex-col items-center justify-center border-t-4 border-pixel-gray bg-pixel-navy/50 py-4 px-8 text-center">
            <p className="font-pixel text-[7px] text-pixel-lavender tracking-widest uppercase">
              Aplikasi Ekskul JHS GM
            </p>
            <p className="font-retro text-base text-pixel-lavender/60 mt-1">
              Pembuat: Jalian Pebriandy 2026
            </p>
          </CardFooter>
        </Card>
      </div>
    </div>
  )
}
