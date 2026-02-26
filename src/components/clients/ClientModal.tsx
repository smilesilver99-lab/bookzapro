import { useState, useEffect } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X, CheckCircle, AlertTriangle, AlertCircle } from 'lucide-react';
import { useTranslation, useApp } from '@/contexts/AppContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { clientsApi } from '@/lib/api';

interface ClientModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client?: any;
  // onSuccess optionally receives the created/updated client record
  onSuccess?: (createdClient?: any) => void;
  noOverlay?: boolean;
}

const COUNTRY_CODES = [
  { code: '+1', country: 'US/CA', displayDropdown: '+1 (US/CA)' },
  { code: '+34', country: 'ES', displayDropdown: '+34 (ES)' },
  { code: '+52', country: 'MX', displayDropdown: '+52 (MX)' },
  { code: '+57', country: 'CO', displayDropdown: '+57 (CO)' },
  { code: '+54', country: 'AR', displayDropdown: '+54 (AR)' },
  { code: '+56', country: 'CL', displayDropdown: '+56 (CL)' },
  { code: '+51', country: 'PE', displayDropdown: '+51 (PE)' },
  { code: '+593', country: 'EC', displayDropdown: '+593 (EC)' },
  { code: '+58', country: 'VE', displayDropdown: '+58 (VE)' },
  { code: '+502', country: 'GT', displayDropdown: '+502 (GT)' },
  { code: '+503', country: 'SV', displayDropdown: '+503 (SV)' },
  { code: '+504', country: 'HN', displayDropdown: '+504 (HN)' },
  { code: '+505', country: 'NI', displayDropdown: '+505 (NI)' },
  { code: '+506', country: 'CR', displayDropdown: '+506 (CR)' },
  { code: '+507', country: 'PA', displayDropdown: '+507 (PA)' },
  { code: '+591', country: 'BO', displayDropdown: '+591 (BO)' },
  { code: '+595', country: 'PY', displayDropdown: '+595 (PY)' },
  { code: '+598', country: 'UY', displayDropdown: '+598 (UY)' },
  { code: '+1-809', country: 'DO', displayDropdown: '+1-809 (DO)' },
];

export function ClientModal({ open, onOpenChange, client, onSuccess, noOverlay }: ClientModalProps) {
  const t = useTranslation();
  const { businessInfo, user } = useApp();
  const [isLoading, setIsLoading] = useState(false);

  // Logic to split initial phone
  const initialPhoneData = () => {
    if (client?.client_phone_number) {
      // Simple heuristic: check if starts with one of our codes
      // Ideally we would have stored them separately, but we parse for now
      for (const c of COUNTRY_CODES) {
        if (client.client_phone_number.startsWith(c.code)) {
          return {
            code: c.code,
            number: client.client_phone_number.slice(c.code.length).trim()
          };
        }
      }
    }

    // Default from business info if available
    if (businessInfo?.phone_number) {
      for (const c of COUNTRY_CODES) {
        if (businessInfo.phone_number.startsWith(c.code)) {
          return { code: c.code, number: '' };
        }
      }
    }

    return { code: '+1', number: '' };
  };

  const [name, setName] = useState(client?.client_name || '');
  const [email, setEmail] = useState(client?.client_email || '');
  const [phoneData, setPhoneData] = useState(initialPhoneData());
  const [clientLanguage, setClientLanguage] = useState(businessInfo?.language || 'es');
  const [notes, setNotes] = useState(client?.notes || '');
  const [active, setActive] = useState(client?.client_state !== 'Inactive');
  const [showDeactivateConfirm, setShowDeactivateConfirm] = useState(false);

  // Update state when client changes (e.g. reopening modal with different client)
  useEffect(() => {
    if (client) {
      const initial = initialPhoneData();
      setPhoneData(initial);
      setName(client.client_name);
      setEmail(client.client_email);
      setClientLanguage(client.client_language || businessInfo?.language || 'es');
      setNotes(client.notes);
      setActive(client.client_state !== 'Inactive');
    } else {
      // Reset if new client
      const initial = initialPhoneData(); // Will use business default
      setPhoneData(initial);
      setName('');
      setEmail('');
      setClientLanguage(businessInfo?.language || 'es');
      setNotes('');
      setActive(true);
    }
  }, [client, businessInfo]);

  // Reset form when modal opens for new client
  useEffect(() => {
    if (open && !client) {
      // Reset all fields when opening modal for new client
      const initial = initialPhoneData();
      setPhoneData(initial);
      setName('');
      setEmail('');
      setClientLanguage(businessInfo?.language || 'es');
      setNotes('');
      setActive(true);
    }
  }, [open, client, businessInfo]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    // Validar campos requeridos ANTES de setIsLoading
    if (!name.trim()) {
      toast.error(
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-orange-500" />
          <span>{t('client_name_required')}</span>
        </div>
      );
      return;
    }

    if (!phoneData.number.trim()) {
      toast.error(
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-orange-500" />
          <span>{t('phone_number_required')}</span>
        </div>
      );
      return;
    }

    // Validate email format if provided
    if (email.trim()) {
      // Prefer a user-friendly, translated toast instead of native browser message
      if (!email.includes('@')) {
        toast.warning(
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-orange-500" />
            <span>{t('email_missing_at')}</span>
          </div>,
          { position: 'bottom-right' }
        );
        return;
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        toast.warning(
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-orange-500" />
            <span>{t('invalid_email')}</span>
          </div>,
          { position: 'bottom-right' }
        );
        return;
      }
    }

    // Validate phone number format (E.164-ish length check)
    const fullPhoneDigits = (phoneData.code + phoneData.number).replace(/\D/g, '');
    if (fullPhoneDigits.length < 7 || fullPhoneDigits.length > 15) {
      toast.warning(
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-orange-500" />
          <span>{t('invalid_phone_number')}</span>
        </div>,
        { position: 'bottom-right' }
      );
      return;
    }

    setIsLoading(true);
    const fullPhone = `${phoneData.code}${phoneData.number}`;

    try {
      if (!user?.id) {
        toast.error('Usuario no autenticado');
        setIsLoading(false);
        return;
      }

      // Validate unique phone number
      if (fullPhone) {
        const { data: existingClientsByPhone, error: checkPhoneError } = await supabase
          .from('client')
          .select('id')
          .eq('client_phone_number', fullPhone);

        if (checkPhoneError) throw checkPhoneError;

        const isPhoneDuplicate = existingClientsByPhone?.some(c => c.id !== client?.id);

        if (isPhoneDuplicate) {
          toast.error(
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-orange-500" />
              <span>{t('phone_duplicate')}</span>
            </div>
          );
          setIsLoading(false);
          return;
        }
      }

      // Validate unique email
      if (email) {
        const { data: existingClients, error: checkError } = await supabase
          .from('client')
          .select('id')
          .eq('client_email', email);

        if (checkError) throw checkError;

        const isDuplicate = existingClients?.some(c => c.id !== client?.id);

        if (isDuplicate) {
          toast.error(
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-orange-500" />
              <span>{t('email_duplicate')}</span>
            </div>
          );
          setIsLoading(false);
          return;
        }
      }

      // If updating existing client, use n8n API as before
      if (client) {
        const response = await clientsApi.updateClient(
          user.id,
          businessInfo?.id || '',
          businessInfo?.business_name || '',
          client.id,
          name,
          email,
          fullPhone,
          notes,
          clientLanguage,
          user.full_name || '',
          user.role || '',
          active ? 'active' : 'inactive'
        );

        if (response.success) {
          toast.success(
            <div className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-green-600" />
              <span>{t('client_updated')}</span>
            </div>
          );
          // Try to fetch the updated record from Supabase
          try {
            const { data: fetched, error: fetchErr } = await supabase
              .from('client')
              .select('*')
              .eq('id', client.id)
              .limit(1);
            const updated = (!fetchErr && fetched && fetched.length > 0) ? fetched[0] : null;
            onSuccess?.(response.data ?? updated ?? null);
            onOpenChange(false);
          } catch (e) {
            onSuccess?.(response.data ?? null);
            onOpenChange(false);
          }
        } else {
          toast.error(response.error || 'Error al actualizar cliente');
        }
        setIsLoading(false);
        return;
      }

      // Creating a new client: create via n8n and then attempt to fetch the created
      // record from Supabase. Do NOT insert directly from the frontend to avoid
      // duplicate records — n8n is the single source of truth for creation.
      const response = await clientsApi.createClient(
        user.id,
        businessInfo?.id || '',
        businessInfo?.business_name || '',
        name,
        email,
        fullPhone,
        notes,
        clientLanguage,
        user.full_name || '',
        user.role || '',
        'active'
      );

      if (!response.success) {
        toast.error(response.error || 'Error al crear cliente');
        setIsLoading(false);
        return;
      }

      toast.success(
        <div className="flex items-center gap-2">
          <CheckCircle className="h-5 w-5 text-green-600" />
          <span>{t('client_created')}</span>
        </div>
      );

      // Immediately return to the caller to avoid blocking the UI while n8n
      // propagates the new record to Supabase. Use the data returned by n8n
      // as the best-effort result and fall back to an input-based object.
      const fallbackFromInput = { id: response.data?.id ?? null, client_name: name, client_phone_number: fullPhone, client_email: email || '' };
      const respData = response.data;
      const hasClientData = respData && (respData.id || respData.client_id || respData.client_name || respData.client_phone_number || respData.phone_number || respData.email);
      const initialReturn = hasClientData ? respData : fallbackFromInput;
      onSuccess?.(initialReturn);
      onOpenChange(false);
      setIsLoading(false);

      // In background, try to fetch the canonical record from Supabase and
      // call onSuccess again if we find a record with an id (keeps UI in sync)
      (async () => {
        try {
          if (fullPhone || email) {
            const maxAttempts = 6;
            for (let attempt = 1; attempt <= maxAttempts; attempt++) {
              let fetched: any = null;
              let fetchErr: any = null;

              if (fullPhone) {
                const resp = await supabase
                  .from('client')
                  .select('*')
                  .eq('client_phone_number', fullPhone)
                    .order('registration_date', { ascending: false })
                  .limit(1);
                fetched = resp.data;
                fetchErr = resp.error;
              }

              if ((!fetched || fetched.length === 0) && email) {
                const resp2 = await supabase
                  .from('client')
                  .select('*')
                  .eq('client_email', email)
                    .order('registration_date', { ascending: false })
                  .limit(1);
                fetched = resp2.data;
                fetchErr = resp2.error;
              }

              if (!fetchErr && fetched && fetched.length > 0) {
                const createdClient = fetched[0];
                try {
                  onSuccess?.(createdClient);
                } catch (e) {
                  console.debug('onSuccess callback failed when returning created client', e);
                }
                break;
              }

              await new Promise((res) => setTimeout(res, 400 * attempt));
            }
          }
        } catch (e) {
          console.debug('Background fetch for created client failed', e);
        }
      })();
      return;
    } catch (err) {
      console.error(err);
      toast.error(t('error'));
    } finally {
      setIsLoading(false);
    }
  };

  if (noOverlay) {
    return (
      <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Content
            className="fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 shadow-lg duration-200 rounded-lg"
          >
            <div className="flex flex-col space-y-1.5 text-center sm:text-left">
              <h3 className="text-lg font-semibold leading-none tracking-tight">{client ? t('edit_client') : t('new_client')}</h3>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="space-y-2"><Label>{t('client_name')}</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
              <div className="space-y-2"><Label>{t('client_email')}</Label><Input type="text" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
              <div className="space-y-2">
                <Label>{t('client_phone')}</Label>
                <div className="flex gap-2">
                  <Select value={phoneData.code} onValueChange={(v) => setPhoneData(prev => ({ ...prev, code: v }))}>
                    <SelectTrigger className="w-[100px]">
                      <SelectValue placeholder="Code" />
                    </SelectTrigger>
                    <SelectContent>
                      {COUNTRY_CODES.map((c) => (
                        <SelectItem key={c.code} value={c.code}>{c.displayDropdown}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input type="text" value={phoneData.number} onChange={(e) => setPhoneData(prev => ({ ...prev, number: e.target.value }))} className="flex-1" />
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t('client_language')}</Label>
                <Select value={clientLanguage} onValueChange={setClientLanguage}>
                  <SelectTrigger>
                    <SelectValue placeholder={t('select_language')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="es">Español</SelectItem>
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="fr">Français</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2"><Label>{t('notes')}</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
              {client && (
                <div className="flex items-center gap-2">
                  <Switch
                    checked={active}
                    onCheckedChange={(newValue) => {
                      // Si está intentando desactivar (newValue = false), mostrar confirmación
                      if (!newValue) {
                        setShowDeactivateConfirm(true);
                      } else {
                        // Si está reactivando, permitir sin confirmación
                        setActive(true);
                      }
                    }}
                  />
                  <Label>{t('active')}</Label>
                </div>
              )}
              <div className="flex gap-2 justify-end">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
                <Button type="submit" disabled={isLoading}>{isLoading ? t('loading') : t('save')}</Button>
              </div>
            </form>

            <AlertDialog open={showDeactivateConfirm} onOpenChange={setShowDeactivateConfirm}>
              <AlertDialogContent>
                <AlertDialogTitle>{t('confirm_deactivate_title')}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t('confirm_deactivate_description')}
                </AlertDialogDescription>
                <div className="flex gap-2 justify-end">
                  <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() => {
                      setActive(false);
                      setShowDeactivateConfirm(false);
                    }}
                  >
                    {t('confirm')}
                  </AlertDialogAction>
                </div>
              </AlertDialogContent>
            </AlertDialog>

            <DialogPrimitive.Close className="absolute right-4 top-4 rounded-sm opacity-70 hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2">
              <X className="h-4 w-4" />
              <span className="sr-only">Close</span>
            </DialogPrimitive.Close>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{client ? t('edit_client') : t('new_client')}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-2"><Label>{t('client_name')}</Label><Input value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-2"><Label>{t('client_email')}</Label><Input type="text" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="space-y-2">
            <Label>{t('client_phone')}</Label>
            <div className="flex gap-2">
              <Select value={phoneData.code} onValueChange={(v) => setPhoneData(prev => ({ ...prev, code: v }))}>
                <SelectTrigger className="w-[100px]">
                  <SelectValue placeholder={t('country_code')} />
                </SelectTrigger>
                <SelectContent>
                  {COUNTRY_CODES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>{c.displayDropdown}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                value={phoneData.number}
                onChange={(e) => setPhoneData(prev => ({ ...prev, number: e.target.value }))}
                className="flex-1"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label>{t('client_language')}</Label>
            <Select value={clientLanguage} onValueChange={setClientLanguage}>
              <SelectTrigger>
                <SelectValue placeholder={t('select_language')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="es">{t('language_spanish') || 'Español'}</SelectItem>
                <SelectItem value="en">{t('language_english') || 'English'}</SelectItem>
                <SelectItem value="fr">{t('language_french') || 'Français'}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2"><Label>{t('notes')}</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
          {client && (
            <div className="flex items-center gap-2">
              <Switch
                checked={active}
                onCheckedChange={(newValue) => {
                  if (!newValue) {
                    setShowDeactivateConfirm(true);
                  } else {
                    setActive(true);
                  }
                }}
              />
              <Label>{t('active')}</Label>
            </div>
          )}
          <div className="flex gap-2 justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
            <Button type="submit" disabled={isLoading}>{isLoading ? t('loading') : t('save')}</Button>
          </div>
        </form>
      </DialogContent>

      <AlertDialog open={showDeactivateConfirm} onOpenChange={setShowDeactivateConfirm}>
        <AlertDialogContent>
          <AlertDialogTitle>{t('confirm_deactivate_title')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('confirm_deactivate_description')}
          </AlertDialogDescription>
          <div className="flex gap-2 justify-end">
            <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setActive(false);
                setShowDeactivateConfirm(false);
              }}
            >
              {t('confirm')}
            </AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </Dialog>
  );
}
