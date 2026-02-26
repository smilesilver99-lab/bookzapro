import { useTranslation, useApp } from '@/contexts/AppContext';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { format } from 'date-fns';
import { es, enUS, fr } from 'date-fns/locale';

interface Appointment {
  id: string;
  client_name: string;
  appt_date: string; // yyyy-mm-dd
  appt_hour: string; // HH:mm or similar
}

interface DeleteAppointmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointment?: Appointment | null;
  onConfirm?: () => void;
}

export function DeleteAppointmentModal({ open, onOpenChange, appointment, onConfirm }: DeleteAppointmentModalProps) {
  const t = useTranslation();
  const { language } = useApp();
  
  const getDateLocale = () => {
    switch (language) {
      case 'es':
        return es;
      case 'en':
        return enUS;
      case 'fr':
        return fr;
      default:
        return enUS;
    }
  };

  if (!appointment) return null;

  const formattedDate = (() => {
    try {
      if (/^\d{4}-\d{2}-\d{2}$/.test(appointment.appt_date)) {
        const [y, m, d] = appointment.appt_date.split('-').map(Number);
        return format(new Date(y, m - 1, d), 'd MMMM yyyy', { locale: getDateLocale() });
      }
      return format(new Date(appointment.appt_date), 'd MMMM yyyy', { locale: getDateLocale() });
    } catch {
      return appointment.appt_date;
    }
  })();

  const message = t('confirm_delete_appointment')
    .replace('{client}', appointment.client_name)
    .replace('{date}', formattedDate)
    .replace('{time}', appointment.appt_hour?.slice(0,5) || '');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('delete_appointment')}</DialogTitle>
          <DialogDescription>{message}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-row justify-end space-x-2 items-center">
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
          <Button variant="destructive" onClick={() => { onConfirm?.(); onOpenChange(false); }}>{t('delete')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
