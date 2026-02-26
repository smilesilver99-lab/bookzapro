import { useState, useEffect } from 'react';
import { useApp, useTranslation } from '@/contexts/AppContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Calendar as CalendarIcon } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { appointmentsApi } from '@/lib/api';

interface Appointment {
  id: string;
  client_id: string;
  client_name: string;
  client_phone: string;
  appt_date: string;
  appt_hour: string;
  status: string;
  notes: string;
  appt_duration?: number;
  appt_day_week?: string;
}

interface AppointmentDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointment: Appointment | null;
  onSuccess?: () => void;
}

export function AppointmentDetailModal({ 
  open, 
  onOpenChange, 
  appointment, 
  onSuccess 
}: AppointmentDetailModalProps) {
  const t = useTranslation();
  const { businessInfo, user } = useApp();

  const [clientName, setClientName] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [duration, setDuration] = useState('30');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState('scheduled');
  const [isLoading, setIsLoading] = useState(false);
  const [openDatePicker, setOpenDatePicker] = useState(false);

  // Load appointment data when modal opens
  useEffect(() => {
    if (open && appointment) {
      setClientName(appointment.client_name);
      setDate(appointment.appt_date);
      setTime(appointment.appt_hour);
      setDuration((appointment.appt_duration || 30).toString());
      setNotes(appointment.notes || '');
      setStatus(appointment.status.toLowerCase());
      setOpenDatePicker(false);
    }
  }, [open, appointment]);

  const handleDateSelect = (selectedDate: Date | undefined) => {
    if (selectedDate) {
      setDate(format(selectedDate, 'yyyy-MM-dd'));
    }
    setOpenDatePicker(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName || !date || !time) {
      toast.error(t('complete_required_fields') || 'Completa todos los campos requeridos');
      return;
    }

    setIsLoading(true);
    try {
      // Get day of week from the date
      const dateObj = new Date(date + 'T00:00:00');
      const dayOfWeek = format(dateObj, 'EEEE');

      // Call update appointment API
      const response = await appointmentsApi.updateAppointment(
        user?.id || '',
        user?.full_name || '',
        user?.role || 'staff',
        businessInfo?.id || '',
        businessInfo?.business_name || '',
        appointment?.client_id || '',
        clientName,
        appointment?.id || '',
        date,
        time,
        duration,
        status,
        notes,
        dayOfWeek
      );

      if (response.success) {
        toast.success(t('appointment_updated') || 'Cita actualizada exitosamente');
        onSuccess?.();
        onOpenChange(false);
      } else {
        toast.error(response.error || t('error_updating_appointment') || 'Error al actualizar la cita');
      }
    } catch (error) {
      toast.error(t('error_updating_appointment') || 'Error al actualizar la cita');
      console.error('Error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    setOpenDatePicker(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md p-8">
        <DialogHeader>
          <DialogTitle>{t('edit_appointment')}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Client Name */}
          <div className="space-y-2">
            <Label>{t('client')}</Label>
            <Input 
              value={clientName} 
              disabled 
              readOnly
              className="bg-muted opacity-60"
            />
          </div>

          {/* Date */}
          <div className="space-y-2">
            <Label>{t('date')}</Label>
            <Popover open={openDatePicker} onOpenChange={setOpenDatePicker}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className="w-full justify-start text-left font-normal"
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {date ? format(new Date(date + 'T00:00:00'), 'MMM dd, yyyy') : t('select_date')}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={date ? new Date(date + 'T00:00:00') : undefined}
                  onSelect={handleDateSelect}
                  disabled={false}
                />
              </PopoverContent>
            </Popover>
          </div>

          {/* Duration */}
          <div className="space-y-2">
            <Label>{t('duration')}</Label>
            <Select value={duration} onValueChange={setDuration}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(businessInfo?.additional_appt_durations || [30]).map((d) => (
                  <SelectItem key={d} value={d.toString()}>
                    {d} {t('minutes')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Time */}
          <div className="space-y-2">
            <Label>{t('time')}</Label>
            <Input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>

          {/* Status */}
          <div className="space-y-2">
            <Label>{t('status')}</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="scheduled">{t('scheduled')}</SelectItem>
                <SelectItem value="confirmed">{t('confirmed')}</SelectItem>
                <SelectItem value="completed">{t('completed')}</SelectItem>
                <SelectItem value="cancelled">{t('cancelled')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label>{t('notes')}</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('enter_notes') || 'Notas opcionales...'}
            />
          </div>

          {/* Submit Button */}
          <Button type="submit" className="w-full" disabled={isLoading}>
            {isLoading ? t('saving') || 'Guardando...' : t('save') || 'Guardar'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
