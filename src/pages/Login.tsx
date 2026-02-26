import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useApp, useTranslation, translations } from '@/contexts/AppContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from '@/components/ui/sonner';
import { supabase } from '@/lib/supabase';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { setUser, setBusinessInfo } = useApp();
  const t = useTranslation();

  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);

  // Clear any persisted/autofilled values when the Login page mounts (e.g., on refresh)
  useEffect(() => {
    setEmail('');
    setPassword('');

    // Ensure native DOM values and autocomplete attributes are reset to avoid browser autofill
    if (emailRef.current) {
      try {
        emailRef.current.autocomplete = 'off';
        emailRef.current.value = '';
      } catch {}
    }
    if (passwordRef.current) {
      try {
        // use new-password to hint browsers not to autofill with saved credentials
        passwordRef.current.autocomplete = 'new-password';
        passwordRef.current.value = '';
      } catch {}
    }

    // Some browsers refill inputs after mount; clear again shortly after to override autofill
    const id = window.setTimeout(() => {
      if (emailRef.current) emailRef.current.value = '';
      if (passwordRef.current) passwordRef.current.value = '';
    }, 100);
    return () => window.clearTimeout(id);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validaciones antes de enviar
    if (!email || !email.trim()) {
      toast.warning('Please enter your email');
      return;
    }

    if (!password || !password.trim()) {
      toast.warning('Please enter your password');
      return;
    }

    // Validación básica de formato de email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      toast.warning('Please enter a valid email address');
      return;
    }

    setIsLoading(true);

    try {
      // Authenticate with Supabase
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (authError) {
        // Mensajes específicos según el tipo de error
        if (authError.message.includes('Invalid login credentials')) {
          toast.warning('Incorrect email or password');
        } else if (authError.message.includes('Email not confirmed')) {
          toast.warning('Please confirm your email');
        } else {
          toast.warning(authError.message || 'Invalid credentials');
        }
        setIsLoading(false);
        return;
      }

      if (!authData.user) throw new Error('No user data returned');

      // Fetch user profile from business_users
      const { data: userProfile, error: profileError } = await supabase
        .from('business_users')
        .select('*')
        .eq('email', email) // Using email to link for now, could use id if it matches auth.uid
        .single();

      if (profileError) {
        console.error('Error fetching user profile:', profileError);
        // Optional: Handle case where user exists in Auth but not in business_users
        // For now, we might want to proceed with basic info or throw error
      }

      // If the user exists in business_users but is marked inactive, block login
      if (userProfile && userProfile.active === false) {
        toast.warning('Incorrect email or password');
        setIsLoading(false);
        return;
      }

      // Fetch business info
      const { data: businessData, error: businessError } = await supabase
        .from('business_info')
        .select('*')
        .single(); // Assuming single business for this app

      if (businessError) console.error('Error fetching business info:', businessError);

      // Construct User object
      const user = {
        id: authData.user.id,
        email: authData.user.email || email,
        full_name: userProfile?.full_name || authData.user.email || 'User',
        role: (userProfile?.role as 'admin' | 'staff') || 'staff',
        active: userProfile?.active ?? true,
        language: (userProfile?.language as 'es' | 'en' | 'fr') || 'es',
        theme: (userProfile?.light as 'light' | 'dark') || 'light',
        avatar_url: userProfile?.avatar_url,
      };

      // Construct BusinessInfo object
      const businessInfo = businessData ? {
        ...businessData,
        // Ensure required fields exist if DB partial
        schedules: businessData.schedules || {},
        appt_slots: businessData.appt_slots || {},
        blocked_day: businessData.blocked_day || [],
        additional_appt_durations: businessData.additional_appt_durations || [15, 30, 45, 60],
      } : null;

      setUser(user);
      if (businessInfo) setBusinessInfo(businessInfo);

      // Use the user's language for the success message
      const userLanguage = user.language || 'es';
      const successMessage = translations[userLanguage]['login_success'] || translations['es']['login_success'];
      toast.success(successMessage);
      navigate('/dashboard');
    } catch (error: any) {
      console.error('Login error:', error);
      toast.warning('Login error. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-muted/30 p-4">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-primary/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-primary/5 rounded-full blur-3xl" />
      </div>

      <Card className="w-full max-w-md relative animate-fade-in shadow-xl border-border/50">
        <CardHeader className="text-center space-y-4">
          <div className="mx-auto w-16 h-16 rounded-2xl gradient-primary flex items-center justify-center shadow-lg">
            <span className="text-2xl font-bold text-primary-foreground">AP</span>
          </div>
          <div>
            <CardTitle className="text-2xl font-bold">Login</CardTitle>
            <CardDescription className="mt-2">
              Appointment Management Panel
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                ref={emailRef}
                autoComplete="off"
                type="email"
                placeholder="email@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isLoading}
                className="bg-muted/30"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  ref={passwordRef}
                  autoComplete="new-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoading}
                  className="bg-muted/30 pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <Eye className="h-4 w-4 text-muted-foreground" />
                  )}
                </Button>
              </div>
            </div>

            <div className="pt-2">
              <Button
                type="submit"
                className="w-full gradient-primary text-primary-foreground hover:opacity-90 transition-opacity"
                disabled={isLoading}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Loading...
                  </>
                ) : (
                  'Sign In'
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
