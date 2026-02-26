import { useState, useMemo, useEffect } from 'react';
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
import { Badge } from '@/components/ui/badge';
import { formatPhoneNumber } from '@/lib/utils';
import { Search, Plus, Calendar as CalendarIcon, List } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { ClientModal } from '@/components/clients/ClientModal';
import { format, isBefore, startOfDay } from 'date-fns';
import { es, enUS, fr } from 'date-fns/locale';

interface Client {
  id: string;
  client_name: string;
  client_phone_number: string;
  client_email: string;
  client_state: 'Active' | 'Inactive';
}

interface Appointment {
  id: string;
  client_id: string;
  client_name: string;
  client_phone: string;
  start_appt_iso_date: string;
  end_appt_iso_date: string;
  appt_date: string;
  appt_hour: string;
  appt_day_week: string;
  status: 'Scheduled' | 'Confirmed' | 'Completed' | 'Cancelled';
  notes: string;
  event_id_gcal: string;
  appt_duration?: number;
}

interface AppointmentDetailModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointment: Appointment | null;
  onSuccess?: () => void;
}

export function AppointmentDetailModal({ open, onOpenChange, appointment, onSuccess }: AppointmentDetailModalProps) {
  const t = useTranslation();
  const { user, businessInfo, language } = useApp();
  const [isLoading, setIsLoading] = useState(false);
  const [clients, setClients] = useState<Client[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [showClientDropdown, setShowClientDropdown] = useState(false);
  const [showClientModal, setShowClientModal] = useState(false);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [duration, setDuration] = useState('30');
  const [notes, setNotes] = useState('');
  const [timeMode, setTimeMode] = useState<'slots' | 'manual'>('manual');
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);
  const [status, setStatus] = useState<string>('scheduled');
  const [showScheduleWarning, setShowScheduleWarning] = useState(false);
  const [scheduleWarningMessage, setScheduleWarningMessage] = useState<string>('');
  const [openDatePicker, setOpenDatePicker] = useState(false);

  // Get the appropriate locale for date-fns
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

  // Check if a slot overlaps with any existing appointment
  const slotOverlapsWithAppointment = (slot: any, dateString: string, dayAppointments: any[]): boolean => {
    if (dayAppointments.length === 0) return false;
    
    // Parse slot times: slot.start is like "08:00"
    const slotStart = new Date(dateString + 'T' + slot.start + ':00');
    const slotEnd = new Date(dateString + 'T' + slot.end + ':00');
    
    return dayAppointments.some((appt: any) => {
      try {
        const apptStart = new Date(appt.start_appt_iso_date);
        const apptEnd = new Date(appt.end_appt_iso_date);
        
        // Check if slot overlaps with appointment
        // Overlap occurs if: slotStart < apptEnd AND slotEnd > apptStart
        return slotStart < apptEnd && slotEnd > apptStart;
      } catch {
        return false;
      }
    });
  };

  // Compute available slots for currently selected date from businessInfo.appt_slots
  const getAvailableSlotsForDate = (dateString: string) => {
    if (!dateString || !businessInfo?.appt_slots) return [];
    const selectedDate = new Date(dateString + 'T00:00:00');
    const dayNames = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
    const dayName = dayNames[selectedDate.getDay()];
    const slotsForDay = (businessInfo.appt_slots as any)[dayName];
    if (!slotsForDay) return [];
    
    const allSlots = [...(slotsForDay.morning || []), ...(slotsForDay.afternoon || []), ...(slotsForDay.night || [])];
    
    // Filter out slots that overlap with existing appointments (excluding current appointment if editing)
    const dayAppointments = appointments.filter(
      (appt) => appt.appt_date === dateString && 
                (appt.status === 'Scheduled' || appt.status === 'Confirmed') &&
                appt.id !== appointment?.id
    );
    
    return allSlots.filter((slot) => !slotOverlapsWithAppointment(slot, dateString, dayAppointments));
  };

  // In edit mode, always use manual time mode
  useEffect(() => {
    setTimeMode('manual');
  }, []);

  // Check if business is closed on the selected day
  const isBusinessClosedOnDay = (dateString: string): boolean => {
    if (!businessInfo?.schedules) return false;
    
    const selectedDate = new Date(dateString + 'T00:00:00');
    const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const dayName = dayNames[selectedDate.getDay()];
    
    const daySchedule = (businessInfo.schedules as any)[dayName];
    return daySchedule?.closed === true;
  };

  // Check if date is blocked (from blocked_day array)
  const getBlockedDayInfo = (dateString: string): { isBlocked: boolean; reason: string } => {
    if (!businessInfo?.blocked_day || !Array.isArray(businessInfo.blocked_day)) {
      return { isBlocked: false, reason: '' };
    }

    const selectedDate = new Date(dateString + 'T00:00:00');
    const monthDay = format(selectedDate, 'MM-dd');

    const blockedDay = (businessInfo.blocked_day as any[]).find((block: any) => {
      if (block.isRecurring) {
        return block.month_day === monthDay;
      } else {
        return block.date === dateString;
      }
    });

    if (blockedDay) {
      return { isBlocked: true, reason: blockedDay.reason || '' };
    }

    return { isBlocked: false, reason: '' };
  };

  // Check if day is available for slot selection (not blocked and not closed)
  const isDayAvailable = (dateString: string): boolean => {
    if (!dateString) return false;
    const blockedInfo = getBlockedDayInfo(dateString);
    const isClosed = isBusinessClosedOnDay(dateString);
    return !blockedInfo.isBlocked && !isClosed;
  };

  // When date changes, update timeMode based on day availability and duration match
  useEffect(() => {
    if (date) {
      const businessApptDur = businessInfo?.appt_duration?.toString();
      const durationMatches = businessApptDur && duration === businessApptDur;
      const dayAvailable = isDayAvailable(date);
      
      if (dayAvailable && durationMatches) {
        setTimeMode('slots');
        setTime('');
      } else {
        setTimeMode('manual');
        setTime('');
      }
    }
  }, [date, duration, businessInfo]);

  // When timeMode changes, reset time
  useEffect(() => {
    setTime('');
  }, [timeMode]);

  // Fetch appointments for conflict detection
  const fetchAppointments = async () => {
    try {
      const { data, error } = await supabase
        .from('appointments')
        .select('*')
        .order('start_appt_iso_date', { ascending: true });
      
      if (!error && data) {
        setAppointments(data);
      }
    } catch (err) {
      console.error('Error fetching appointments:', err);
    }
  };

  // Fetch clients (only active)
  const fetchClients = async () => {
    try {
      const { data, error } = await supabase
        .from('client')
        .select('*')
        .order('client_name', { ascending: true });

      if (!error && data) {
        const activeClients = data
          .filter((item: any) => item.client_state && item.client_state.toLowerCase() === 'active')
          .map((item: any) => ({
            id: item.id,
            client_name: item.client_name || 'No Name',
            client_phone_number: item.client_phone_number || '',
            client_email: item.client_email || '',
            client_state: 'Active' as const
          }));

        setClients(activeClients);
      }
    } catch (err) {
      console.error('Error fetching clients:', err);
      toast.error('Error al cargar clientes');
    }
  };

  // Load appointment data when modal opens
  useEffect(() => {
    try {
      if (open && appointment) {
        // Initialize state with appointment data immediately
        const appointmentClient = appointment;
        setSelectedClient({
          id: appointmentClient.client_id,
          client_name: appointmentClient.client_name,
          client_phone_number: appointmentClient.client_phone,
          client_email: '',
          client_state: 'Active'
        });

        setDate(appointmentClient.appt_date);
        setTime(appointmentClient.appt_hour);
        setDuration((appointmentClient.appt_duration || 30).toString());
        setNotes(appointmentClient.notes || '');
        setStatus(appointmentClient.status.toLowerCase());
        setClientSearch('');
        setShowClientDropdown(false);
        setOpenDatePicker(false);

        // Fetch data in the background
        const loadData = async () => {
          try {
            // Fetch clients
            const clientsRes = await supabase
              .from('client')
              .select('*')
              .order('client_name', { ascending: true });

            if (!clientsRes.error && clientsRes.data) {
              const activeClients = clientsRes.data
                .filter((item: any) => item.client_state && item.client_state.toLowerCase() === 'active')
                .map((item: any) => ({
                  id: item.id,
                  client_name: item.client_name || 'No Name',
                  client_phone_number: item.client_phone_number || '',
                  client_email: item.client_email || '',
                  client_state: 'Active' as const
                }));
              setClients(activeClients);
            }

            // Fetch appointments
            const apptsRes = await supabase
              .from('appointments')
              .select('*')
              .order('start_appt_iso_date', { ascending: true });

            if (!apptsRes.error && apptsRes.data) {
              setAppointments(apptsRes.data);
            }
          } catch (err) {
            console.error('Error loading data:', err);
          }
        };

        loadData();
      }
    } catch (err) {
      console.error('Error in modal setup:', err);
    }
  }, [open, appointment]);

  // Filter clients based on search
  const filteredClients = useMemo(() => {
    if (!clientSearch) return [];
    
    const searchLower = clientSearch.toLowerCase();
    return clients.filter(client => {
      const nameParts = client.client_name.toLowerCase().split(' ');
      const matchesName = nameParts.some(part => part.startsWith(searchLower));
      const matchesPhone = client.client_phone_number.includes(clientSearch);
      return matchesName || matchesPhone;
    });
  }, [clients, clientSearch]);

  // Helper function to parse time string (HH:mm) into Date object for comparison
  const parseTime = (timeString: string): Date => {
    const [hours, minutes] = timeString.split(':').map(Number);
    const d = new Date();
    d.setHours(hours, minutes, 0, 0);
    return d;
  };

  // Validate if a time is within business hours and doesn't overlap with breaks
  const validateTimeAgainstSchedule = (dateString: string, timeString: string, durationMinutes: number): { valid: boolean; message: string } => {
    // If day is closed or blocked, skip validation (user already knows)
    const isClosed = isBusinessClosedOnDay(dateString);
    const blockedInfo = getBlockedDayInfo(dateString);
    if (isClosed || blockedInfo.isBlocked) {
      return { valid: true, message: '' };
    }

    if (!businessInfo?.schedules || !dateString || !timeString) {
      return { valid: true, message: '' };
    }

    const selectedDate = new Date(dateString + 'T00:00:00');
    const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const dayName = dayNames[selectedDate.getDay()];
    const daySchedule = (businessInfo.schedules as any)[dayName];

    if (!daySchedule) {
      return { valid: true, message: '' };
    }

    // Parse opening and closing times
    const openTime = daySchedule.open ? parseTime(daySchedule.open) : null;
    const closeTime = daySchedule.close ? parseTime(daySchedule.close) : null;

    if (!openTime || !closeTime) {
      return { valid: true, message: '' };
    }

    // Parse selected time
    const selectedTime = parseTime(timeString);
    const endTime = new Date(selectedTime.getTime() + durationMinutes * 60000);

    // Check if start time is before opening
    if (selectedTime < openTime) {
      return { valid: false, message: t('time_before_opening') || `La cita comienza antes de la hora de apertura (${daySchedule.open})` };
    }

    // Check if end time is after closing
    if (endTime > closeTime) {
      return { valid: false, message: t('time_after_closing') || `La cita termina después de la hora de cierre (${daySchedule.close})` };
    }

    // Check for break overlap
    const breaks = daySchedule.breaks || [];
    for (const breakPeriod of breaks) {
      const breakStart = parseTime(breakPeriod.start);
      const breakEnd = parseTime(breakPeriod.end);

      // Check if appointment overlaps with break
      if (selectedTime < breakEnd && endTime > breakStart) {
        return { valid: false, message: t('time_overlaps_break') || `La cita se solapa con una pausa laboral (${breakPeriod.start} - ${breakPeriod.end})` };
      }
    }

    return { valid: true, message: '' };
  };

  const handleSelectClient = (client: Client) => {
    setSelectedClient(client);
    setClientSearch('');
    setShowClientDropdown(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !date || !time) {
      toast.error('Completa todos los campos requeridos');
      return;
    }
    setIsLoading(true);
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));
      toast.success('Cita actualizada exitosamente');
      onSuccess?.();
      onOpenChange(false);
    } catch (error) {
      toast.error(t('error'));
    } finally {
      setIsLoading(false);
    }
  };

  if (!appointment) return null;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('edit_appointment')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>{t('select_client')}</Label>
              {selectedClient ? (
                <div className="px-3 py-2 border rounded-md bg-muted/50 flex justify-between items-center">
                  <p className="text-sm">{selectedClient.client_name}</p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6"
                    onClick={() => {
                      setSelectedClient(null);
                      setClientSearch('');
                    }}
                  >
                    ✕
                  </Button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground z-10" />
                  <Input
                    placeholder="Buscar por nombre o teléfono..."
                    value={clientSearch}
                    onChange={(e) => {
                      const v = e.target.value;
                      setClientSearch(v);
                      setShowClientDropdown(v.length > 0);
                    }}
                    className="pl-10"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute right-3 top-1/2 -translate-y-1/2 z-10"
                    onClick={() => setShowClientModal(true)}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                  {showClientDropdown && (
                    <>
                      <div 
                        className="fixed inset-0 z-40"
                        onClick={() => setShowClientDropdown(false)}
                      />
                      <div className="absolute top-full left-0 right-0 z-50 mt-1 border rounded-md bg-white dark:bg-slate-950 shadow-md max-h-[300px] overflow-y-auto">
                        {filteredClients.length > 0 ? (
                          filteredClients.map(client => (
                            <button
                              key={client.id}
                              type="button"
                              onClick={() => handleSelectClient(client)}
                              className="w-full text-left px-4 py-2 hover:bg-muted border-b last:border-b-0 transition-colors"
                            >
                              <p className="font-medium text-sm">{client.client_name}</p>
                              <p className="text-xs text-muted-foreground">{formatPhoneNumber(client.client_phone_number)}</p>
                            </button>
                          ))
                        ) : clientSearch ? (
                          <div className="p-4 text-sm text-muted-foreground text-center">
                            No se encontraron clientes
                          </div>
                        ) : (
                          <div className="p-4 text-sm text-muted-foreground text-center">
                            Comienza a escribir para buscar
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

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
                    onSelect={(selectedDate) => {
                      if (selectedDate) {
                        setDate(format(selectedDate, 'yyyy-MM-dd'));
                      }
                      setOpenDatePicker(false);
                    }}
                    disabled={false}
                    classNames={{
                      day_disabled: "text-muted-foreground opacity-30",
                      day: "h-9 w-9 p-0 font-normal aria-selected:opacity-100 [&:has([aria-selected])]:bg-accent relative",
                    }}
                  />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-2">
              <Label>{t('duration')}</Label>
              <Select value={duration} onValueChange={setDuration}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(businessInfo?.additional_appt_durations || [30]).map((d) => (
                    <SelectItem key={d} value={d.toString()}>{d} {t('minutes')}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>{t('time')}</Label>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const businessApptDur = businessInfo?.appt_duration?.toString();
                    if (businessApptDur && duration === businessApptDur) {
                      setTimeMode(prev => {
                        const next = prev === 'manual' ? 'slots' : 'manual';
                        if (next === 'slots') {
                          const slots = getAvailableSlotsForDate(date);
                          if (slots.length > 0) setTime(slots[0].start);
                        }
                        return next;
                      });
                    }
                  }}
                  className="h-8 w-8 p-0"
                  aria-label="Toggle time mode"
                disabled={!(businessInfo?.appt_duration && duration === businessInfo.appt_duration.toString()) || !isDayAvailable(date)}
                >
                  <List className="h-4 w-4" />
                </Button>

                <div className="flex-1">
                  {timeMode === 'slots' ? (
                    <Select value={time} onValueChange={(v) => setTime(v)}>
                      <SelectTrigger><SelectValue placeholder={t('select_time') || 'Seleccionar hora'} /></SelectTrigger>
                      <SelectContent>
                        {getAvailableSlotsForDate(date).length === 0 ? (
                          <div className="p-2 text-sm text-muted-foreground">No hay slots disponibles</div>
                        ) : (
                          getAvailableSlotsForDate(date).map((s: any, idx: number) => (
                            <SelectItem key={idx} value={s.start}>{`${s.start} - ${s.end}`}</SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} onBlur={(e) => {
                      const newTime = e.target.value;
                      if (date && newTime && duration) {
                        const validation = validateTimeAgainstSchedule(date, newTime, parseInt(duration));
                        if (!validation.valid) {
                          setScheduleWarningMessage(validation.message);
                          setShowScheduleWarning(true);
                        }
                      }
                    }} required />
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t('status')}</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger>
                  <div className="flex items-center">
                    <Badge className={
                      status === 'confirmed' ? 'bg-green-100 text-green-800 border border-green-400 shadow-md dark:bg-green-900/40 dark:text-green-300 dark:border-green-700'
                      : status === 'scheduled' ? 'bg-blue-100 text-blue-800 border border-blue-400 shadow-md dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700'
                      : status === 'completed' ? 'bg-slate-200 text-slate-700 border border-slate-400 shadow-md dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-600'
                      : status === 'cancelled' ? 'bg-red-100 text-red-800 border border-red-400 shadow-md dark:bg-red-900/40 dark:text-red-300 dark:border-red-700'
                      : 'bg-blue-100 text-blue-800 border border-blue-400 shadow-md dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700'
                    }>
                      {t(status) || status}
                    </Badge>
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="scheduled">{t('scheduled') || 'Programada'}</SelectItem>
                  <SelectItem value="confirmed">{t('confirmed') || 'Confirmada'}</SelectItem>
                  <SelectItem value="completed">{t('completed') || 'Completada'}</SelectItem>
                  <SelectItem value="cancelled">{t('cancelled') || 'Cancelada'}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>{t('notes')}</Label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
            </div>

            <div className="flex gap-2 justify-end">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
              <Button type="submit" disabled={isLoading}>{isLoading ? t('loading') : t('save')}</Button>
            </div>
          </form>
          <ClientModal
            open={showClientModal}
            onOpenChange={setShowClientModal}
            noOverlay
            onSuccess={() => {
              fetchClients();
              setShowClientModal(false);
            }}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog open={showScheduleWarning} onOpenChange={setShowScheduleWarning}>
        <AlertDialogContent>
          <AlertDialogTitle>{t('warning') || 'Advertencia'}</AlertDialogTitle>
          <AlertDialogDescription>
            {scheduleWarningMessage}
          </AlertDialogDescription>
          <div className="flex gap-2 justify-end">
            <AlertDialogCancel onClick={() => {
              setTime('');
              setShowScheduleWarning(false);
            }}>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              setShowScheduleWarning(false);
            }}>{t('confirm') || 'Aceptar'}</AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
