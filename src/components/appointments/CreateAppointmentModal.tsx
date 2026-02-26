import { useState, useMemo, useEffect } from 'react';
import { useApp, useTranslation } from '@/contexts/AppContext';
import { Button } from '@/components/ui/button';
import { appointmentsApi } from '@/lib/api';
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
import { Badge } from '@/components/ui/badge';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { formatPhoneNumber } from '@/lib/utils';
import { Search, Plus, Calendar as CalendarIcon, List, Clock, AlertTriangle, CheckCircle } from 'lucide-react';
import { toast } from '@/components/ui/sonner';
import { useQueryClient } from '@tanstack/react-query';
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

interface CreateAppointmentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  initialDate?: Date;
  initialTime?: string;
  initialDuration?: string;
  openedFromCalendar?: boolean;
  initialClient?: Client | null;
  editingAppointment?: any;
}

export function CreateAppointmentModal({ open, onOpenChange, onSuccess, initialDate, initialTime, initialDuration, openedFromCalendar, initialClient, editingAppointment }: CreateAppointmentModalProps) {
  const t = useTranslation();
  const { user, businessInfo, language } = useApp();
  const [isLoading, setIsLoading] = useState(false);
  const [clients, setClients] = useState<Client[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [clientSearch, setClientSearch] = useState('');
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [showClientDropdown, setShowClientDropdown] = useState(false);
  const [showClientModal, setShowClientModal] = useState(false);
  const [hideParent, setHideParent] = useState(false);
  const [date, setDate] = useState(initialDate ? initialDate.toISOString().split('T')[0] : '');
  const [time, setTime] = useState(initialTime || '');
  const [duration, setDuration] = useState('30');
  const [notes, setNotes] = useState('');
  const [timeMode, setTimeMode] = useState<'slots' | 'manual'>('manual');
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);
  const [showClosedDialog, setShowClosedDialog] = useState(false);
  const [pendingDate, setPendingDate] = useState<string | null>(null);
  const [closedDayName, setClosedDayName] = useState<string>('');
  const [showBlockedDialog, setShowBlockedDialog] = useState(false);
  const [blockedReason, setBlockedReason] = useState<string>('');
  const [status, setStatus] = useState<string>('scheduled');
  const [showScheduleWarning, setShowScheduleWarning] = useState(false);
  const [scheduleWarningMessage, setScheduleWarningMessage] = useState<string>('');
  const [openDatePicker, setOpenDatePicker] = useState(false);
  const [showConflictDialog, setShowConflictDialog] = useState(false);
  const [conflictingAppointment, setConflictingAppointment] = useState<any>(null);
  const [lockedInitial, setLockedInitial] = useState(false);
  const [originalDate, setOriginalDate] = useState<string | null>(null);
  const [didResetAfterDateChange, setDidResetAfterDateChange] = useState(false);


  // Update state when initialTime or initialDate changes
  useEffect(() => {
    if (initialTime) {
      setTime(initialTime);
    }
    if (initialDate) {
      setDate(initialDate.toISOString().split('T')[0]);
    }
  }, [initialTime, initialDate, open]);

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
    const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const dayName = dayNames[selectedDate.getDay()];
    const slotsForDay = (businessInfo.appt_slots as any)[dayName];
    if (!slotsForDay) return [];

    const allSlots = [...(slotsForDay.morning || []), ...(slotsForDay.afternoon || []), ...(slotsForDay.night || [])];

    // Filter out slots that overlap with existing appointments
    const dayAppointments = appointments.filter(
      (appt) => appt.appt_date === dateString &&
        (appt.status === 'Scheduled' || appt.status === 'Confirmed')
    );

    let availableSlots = allSlots.filter((slot) => !slotOverlapsWithAppointment(slot, dateString, dayAppointments));

    // If the selected date is today, filter out slots that have already passed
    const today = format(new Date(), 'yyyy-MM-dd');
    if (dateString === today) {
      const now = new Date();
      const currentTime = format(now, 'HH:mm');
      availableSlots = availableSlots.filter((slot) => slot.start > currentTime);
    }

    return availableSlots;
  };

  // When duration or businessInfo changes, update timeMode default
  // BUT NOT when editing an appointment (user should control timeMode)
  useEffect(() => {
    // Skip auto-switching timeMode when editing or opened from calendar
    if (editingAppointment || openedFromCalendar) return;

    const businessApptDur = businessInfo?.appt_duration?.toString();
    if (businessApptDur && duration === businessApptDur) {
      setTimeMode('slots');
    } else {
      setTimeMode('manual');
    }
  }, [duration, businessInfo, editingAppointment]);

  // Check if day is available for slot selection (not blocked and not closed)
  const isDayAvailable = (dateString: string): boolean => {
    if (!dateString) return false;
    const blockedInfo = getBlockedDayInfo(dateString);
    const isClosed = isBusinessClosedOnDay(dateString);
    return !blockedInfo.isBlocked && !isClosed;
  };

  // When date changes, update timeMode based on day availability and duration match
  // BUT NOT when editing an appointment (user should control timeMode)
  useEffect(() => {
    // Skip auto-switching timeMode when editing or opened from calendar
    if (editingAppointment || openedFromCalendar) return;

    if (date) {
      const businessApptDur = businessInfo?.appt_duration?.toString();
      const durationMatches = businessApptDur && duration === businessApptDur;
      const dayAvailable = isDayAvailable(date);

      const isInitialDate = initialDate && date === initialDate.toISOString().split('T')[0];
      const shouldPreserveTime = isInitialDate && initialTime;

      if (dayAvailable && durationMatches) {
        setTimeMode('slots');
        if (!shouldPreserveTime) setTime('');
        else setTime(initialTime);
      } else {
        setTimeMode('manual');
        if (!shouldPreserveTime) setTime('');
        else setTime(initialTime);
      }
    }
  }, [date, duration, businessInfo, initialDate, initialTime, editingAppointment, openedFromCalendar]);

  // When timeMode changes, reset time (unless we have an initialTime being set)
  // BUT NOT when editing an appointment (preserve the appointment time)
  useEffect(() => {
    // Skip resetting time when editing or opened from calendar
    if (editingAppointment || openedFromCalendar) return;

    const isInitialDate = initialDate && date === initialDate.toISOString().split('T')[0];
    if (!initialTime || !isInitialDate) {
      setTime('');
    }
  }, [timeMode, editingAppointment]);

  // When editing and date changes from original, reset time and switch mode if needed
  useEffect(() => {
    // Only apply when editing an appointment
    if (!editingAppointment || !originalDate) return;

    // Check if date has changed from original
    if (date && date !== originalDate) {
      // Reset time only once when the date is first changed from original.
      if (!didResetAfterDateChange) {
        setTime('');
        setDidResetAfterDateChange(true);
      }

      // If the selected day is not available (closed or blocked) force manual mode.
      const dayAvailable = isDayAvailable(date);
      if (!dayAvailable) {
        setTimeMode('manual');
      } else {
        // Otherwise decide based on duration vs business default
        const businessApptDur = businessInfo?.appt_duration?.toString();
        if (businessApptDur && duration === businessApptDur) {
          setTimeMode('slots');
        } else {
          setTimeMode('manual');
        }
      }
    }
  }, [date, originalDate, editingAppointment, duration, businessInfo]);

  // Fetch appointments for conflict detection
  const fetchAppointments = async () => {
    try {
      const { data, error } = await supabase
        .from('appointments')
        .select(`
          *,
          client:client_id (client_name)
        `)
        .order('start_appt_iso_date', { ascending: true });

      if (!error && data) {
        // Flatten the client relationship to get client_name at root level
        const flattenedData = data.map((appt: any) => ({
          ...appt,
          client_name: appt.client?.client_name || appt.client_name || 'Unknown'
        }));
        setAppointments(flattenedData);
      }
    } catch (err) {
      console.error('Error fetching appointments:', err);
    }
  };

  // Fetch clients (only active) - extracted so it can be reused after creating a client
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

  // Fetch clients and reset form when modal opens
  // NOTE: depend only on `open` to avoid running this reset when the parent
  // re-creates the `editingAppointment` object (Calendar passes a new object
  // each render) which would clear conflict dialogs unexpectedly.
  useEffect(() => {
    if (open) {
      // Clear any leftover original date from previous opens so pre-fill runs
      setOriginalDate(null);
      setDidResetAfterDateChange(false);
      fetchClients();
      fetchAppointments();

      // Reset form state
      setSelectedSlotId(null);
      setShowClosedDialog(false);
      setPendingDate(null);
      setClosedDayName('');
      setShowBlockedDialog(false);
      setBlockedReason('');
      setShowScheduleWarning(false);
      setScheduleWarningMessage('');
      setShowConflictDialog(false);
      setConflictingAppointment(null);

      // If opening for a new appointment (not editing) and no initialClient provided,
      // ensure the client select is empty when the modal opens. If `initialClient` is
      // provided (e.g. opened from calendar with a preselected client) keep it.
      if (!editingAppointment && !initialClient) {
        setSelectedClient(null);
      }
    }
  }, [open]);

  // Ensure the conflict dialog remains open while there is a conflicting appointment.
  // Some focus/blur interactions (nested dialogs) can make Radix close the alert;
  // force it open again when we have a conflict so the user must explicitly Cancel/Confirm.
  useEffect(() => {
    if (conflictingAppointment) {
      setShowConflictDialog(true);
    }
  }, [conflictingAppointment]);

  // Separate effect to handle client selection after clients are loaded
  // Do not overwrite `selectedClient` if it was manually set (e.g. after creating a client)
  useEffect(() => {
    if (open && clients.length > 0) {
      // If editing an appointment, pre-fill the form with appointment data
      if (editingAppointment) {
        const originalApptDate = editingAppointment.appt_date || '';

        // If we've already prefille d from this editing appointment, do not overwrite again.
        if (originalDate === originalApptDate) return;

        // Find the client in the clients list
        const clientToSelect = clients.find(c => c.id === editingAppointment.client_id);
        setSelectedClient(clientToSelect || null);
        setClientSearch('');
        setShowClientDropdown(false);

        // Store original date for comparison and set form date
        setOriginalDate(originalApptDate);
        setDate(originalApptDate);

        // Extract time from start_appt_iso_date or appt_hour
        let timeToSet = '';
        if (editingAppointment.start_appt_iso_date) {
          const match = editingAppointment.start_appt_iso_date.match(/T(\d{2}):(\d{2})/);
          if (match) {
            timeToSet = `${match[1]}:${match[2]}`;
          }
        }
        if (!timeToSet && editingAppointment.appt_hour) {
          const match = editingAppointment.appt_hour.match(/^(\d{2}):(\d{2})/);
          if (match) {
            timeToSet = `${match[1]}:${match[2]}`;
          } else {
            timeToSet = editingAppointment.appt_hour;
          }
        }
        setTime(timeToSet);

        setDuration(editingAppointment.appt_duration?.toString() || businessInfo?.appt_duration || '30');
        setNotes(editingAppointment.notes || '');
        setStatus(editingAppointment.status?.toLowerCase() || 'scheduled');
        setLockedInitial(false);
        setTimeMode('manual');
      } else {
        // Creating a new appointment
        setOriginalDate(null);
        // Only set the initial client if there's not already a selected client
        setSelectedClient((prev) => prev ?? (initialClient || null));
        setClientSearch('');
        setShowClientDropdown(false);
        setDate(initialDate ? initialDate.toISOString().split('T')[0] : '');
        setTime(initialTime || '');
        setDuration(initialDuration || businessInfo?.appt_duration || '30');
        const openedFromCal = Boolean(openedFromCalendar && initialTime);
        setLockedInitial(openedFromCal);
        if (openedFromCal) setTimeMode('manual');
        setNotes('');
        if (!openedFromCal) setTimeMode('manual');
        setStatus('scheduled');
      }
    }
  }, [open, clients, editingAppointment]);

  // Filter clients based on search.
  // - If the query contains any digit, treat it as a phone search (keep include behavior).
  // - Otherwise, only match name parts that START with the query (prefix-only on first/last name).
  const filteredClients = useMemo(() => {
    const q = clientSearch.trim();
    if (!q) return [];

    const searchLower = q.toLowerCase();
    const isNumericSearch = /\d/.test(q);

    return clients.filter(client => {
      if (isNumericSearch) {
        // Compare only digits for phone matching
        const queryDigits = q.replace(/\D/g, '');
        const phoneDigits = (client.client_phone_number || '').replace(/\D/g, '');
        return phoneDigits.includes(queryDigits);
      }

      const nameParts = (client.client_name || '').toLowerCase().split(/\s+/).filter(Boolean);
      return nameParts.some(part => part.startsWith(searchLower));
    });
  }, [clients, clientSearch]);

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

  // Get day name for display (in correct plural form for Spanish)
  const getDayName = (dateString: string): string => {
    const selectedDate = new Date(dateString + 'T00:00:00');
    const dayName = format(selectedDate, 'EEEE', { locale: getDateLocale() });

    // In Spanish, we need to use plural form with article "los"
    if (language === 'es') {
      const dayLowercase = dayName.toLowerCase();
      // Pluralize: days ending in 'o' get 's' added, others stay the same
      const pluralDay = dayLowercase.endsWith('o') ? `${dayLowercase}s` : dayLowercase;
      return `los ${pluralDay}`;
    }

    return dayName;
  };

  // Handle date selection with validation
  const handleDateSelect = (selectedDate: Date | undefined) => {
    if (!selectedDate) return;

    const dateString = format(selectedDate, 'yyyy-MM-dd');

    // First check if date is blocked
    const blockedInfo = getBlockedDayInfo(dateString);
    if (blockedInfo.isBlocked) {
      setPendingDate(dateString);
      setBlockedReason(blockedInfo.reason);
      setShowBlockedDialog(true);
      return;
    }

    // Then check if business is closed that day
    if (isBusinessClosedOnDay(dateString)) {
      setPendingDate(dateString);
      setClosedDayName(getDayName(dateString));
      setShowClosedDialog(true);
    } else {
      setDate(dateString);
      setLockedInitial(false);
    }
  };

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

  // Check if manual time selection conflicts with existing appointments
  const checkTimeConflict = (dateString: string, timeString: string, durationMinutes: number): any | null => {
    if (!dateString || !timeString) return null;

    try {
      // Parse the selected time
      const [hours, minutes] = timeString.split(':').map(Number);
      const startTime = new Date(dateString + 'T' + String(hours).padStart(2, '0') + ':' + String(minutes).padStart(2, '0') + ':00');
      const endTime = new Date(startTime.getTime() + durationMinutes * 60000);

      // Get all appointments for this day that are Scheduled or Confirmed
      const dayAppointments = appointments.filter(
        (appt) => appt.appt_date === dateString &&
          (appt.status === 'Scheduled' || appt.status === 'Confirmed')
      );

      // Check for overlap with each appointment (ignore the appointment being edited)
      for (const appt of dayAppointments) {
        if (editingAppointment && appt.id === editingAppointment.id) continue;
        try {
          const apptStart = new Date(appt.start_appt_iso_date);
          const apptEnd = new Date(appt.end_appt_iso_date);

          // Overlap occurs if: startTime < apptEnd AND endTime > apptStart
          if (startTime < apptEnd && endTime > apptStart) {
            return appt; // Return the conflicting appointment
          }
        } catch (err) {
          console.error('Error parsing appointment dates:', err);
        }
      }

      return null; // No conflict
    } catch (err) {
      console.error('Error checking time conflict:', err);
      return null;
    }
  };

  const handleSelectClient = (client: Client) => {
    setSelectedClient(client);
    setClientSearch('');
    setShowClientDropdown(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validación de campos requeridos: mostrar un solo toast con la lista de campos faltantes
    const missing: string[] = [];
    if (!selectedClient) missing.push(t('select_client_required') || 'Por favor selecciona un cliente');
    if (!date) missing.push(t('select_date_required') || 'Por favor selecciona una fecha');
    if (!time) missing.push(t('select_time_required') || 'Por favor selecciona una hora');

    if (missing.length > 0) {
      toast.warning(
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-orange-500 mt-1" />
          <div className="flex flex-col">
            <strong>{t('required_fields') || 'Faltan campos'}</strong>
            <div className="mt-1 text-sm">
              {missing.map((m, i) => (
                <div key={i}>• {m}</div>
              ))}
            </div>
          </div>
        </div>,
        { position: 'bottom-right' }
      );
      return;
    }

    setIsLoading(true);

    try {
      // Ensure we have a canonical client id before creating/updating appointment.
      // If the selected client was created via n8n and the frontend received
      // a fallback without `id`, try to resolve it from Supabase (polling).
      const resolveClientId = async (client: Client | null): Promise<string | null> => {
        if (!client) return null;
        if (client.id) return client.id;
        const phone = client.client_phone_number || '';
        const email = client.client_email || '';
        if (!phone && !email) return null;

        const maxAttempts = 6;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            let fetched: any = null;
            let fetchErr: any = null;
                // Log session to help diagnose 400s caused by missing auth / RLS
                try {
                  const { data: { session } } = await supabase.auth.getSession();
                  console.debug('resolveClientId - supabase session', session);
                } catch (sErr) {
                  console.debug('resolveClientId - could not read supabase session', sErr);
                }

                if (phone) {
                  // use match to avoid potential issues with eq/url-encoding in some clients
                  const resp = await supabase
                    .from('client')
                    .select('id')
                    .match({ client_phone_number: phone })
                    .order('registration_date', { ascending: false })
                    .limit(1);
              fetched = resp.data;
              fetchErr = resp.error;
            }

            if ((!fetched || fetched.length === 0) && email) {
              const resp2 = await supabase
                .from('client')
                .select('id')
                .eq('client_email', email)
                .order('registration_date', { ascending: false })
                .limit(1);
              fetched = resp2.data;
              fetchErr = resp2.error;
            }

            if (!fetchErr && fetched && fetched.length > 0) {
              return fetched[0].id;
            }
          } catch (err) {
            console.debug('resolveClientId attempt failed', err);
          }
          await new Promise((res) => setTimeout(res, 400 * attempt));
        }
        return null;
      };

      // Get day of week in Spanish (or current language)
      const selectedDate = new Date(date + 'T00:00:00');
      const dayName = format(selectedDate, 'EEEE', { locale: getDateLocale() });

      if (editingAppointment) {
        // UPDATE existing appointment
        // Ensure client id resolved
        const clientId = await resolveClientId(selectedClient);
        if (!clientId) {
          toast.error('No se pudo resolver el ID del cliente. Espera un momento e inténtalo de nuevo.');
          setIsLoading(false);
          return;
        }

        const response = await appointmentsApi.updateAppointment(
          user?.id || 'uuid',
          user?.full_name || 'Juan Pérez',
          user?.role || 'admin',
          businessInfo?.id || '...',
          businessInfo?.business_name || '...',
          clientId,
          selectedClient.client_name,
          editingAppointment.id,
          date,
          time,
          duration,
          status,
          notes,
          dayName // appt_day_week
        );

        if (response.success) {
          toast.success(
            <div className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-green-600" />
              <span>{t('appointment_updated') || 'Cita actualizada exitosamente'}</span>
            </div>
          );
          setSelectedClient(null);
          setClientSearch('');
          setDate('');
          setTime('');
          setNotes('');
          try {
            queryClient.invalidateQueries({ queryKey: ['recentClients', businessInfo?.id] });
            queryClient.invalidateQueries({ queryKey: ['appointments', businessInfo?.id] });
          } catch (e) {
            console.debug('QueryClient invalidate error', e);
          }
          onSuccess?.();
        } else {
          toast.error(response.error || 'Error updating appointment: Invalid response');
        }
      } else {
        // CREATE new appointment
        // Ensure client id resolved before creating appointment
        const clientId = await resolveClientId(selectedClient);
        if (!clientId) {
          toast.error('No se pudo resolver el ID del cliente. Espera un momento e inténtalo de nuevo.');
          setIsLoading(false);
          return;
        }

        const response = await appointmentsApi.createAppointment(
          user?.id || 'uuid',
          user?.full_name || 'Juan Pérez',
          user?.role || 'admin',
          businessInfo?.id || '...',
          businessInfo?.business_name || '...',
          clientId,
          selectedClient.client_name,
          date,
          time,
          duration,
          status,
          notes,
          dayName // appt_day_week
        );

        if (response.success) {
          toast.success(
            <div className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-green-600" />
              <span>{t('appointment_created')}</span>
            </div>
          );
          setSelectedClient(null);
          setClientSearch('');
          setDate('');
          setTime('');
          setNotes('');
          try {
            queryClient.invalidateQueries({ queryKey: ['recentClients', businessInfo?.id] });
            queryClient.invalidateQueries({ queryKey: ['appointments', businessInfo?.id] });
          } catch (e) {
            console.debug('QueryClient invalidate error', e);
          }
          onSuccess?.();
        } else {
          toast.error(response.error || 'Error creating appointment: Invalid response');
        }
      }
    } catch (error) {
      console.error('Error saving appointment:', error);
      toast.error(t('error'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className={`max-w-lg rounded-lg overflow-hidden ${hideParent ? 'opacity-0 pointer-events-none select-none' : ''}`}>
          <DialogHeader>
            <DialogTitle>{editingAppointment ? t('edit_appointment') : t('create_appointment')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label>{t('select_client')}</Label>
              {selectedClient ? (
                <div className={`px-3 py-2 border rounded-md flex justify-between items-center ${editingAppointment ? 'bg-muted/30 cursor-not-allowed' : 'bg-muted/50'}`}>
                  <p className="text-sm">{selectedClient.client_name}</p>
                  {!editingAppointment && (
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
                  )}
                </div>
              ) : (
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground z-10" />
                  <Input
                    placeholder={t('search_client')}
                    value={clientSearch}
                    onChange={(e) => {
                      const v = e.target.value;
                      setClientSearch(v);
                      // open dropdown only when user typed something
                      setShowClientDropdown(v.length > 0);
                    }}
                    className="pl-10 text-sm"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute right-3 top-1/2 -translate-y-1/2 z-10"
                    onClick={() => {
                      setShowClientModal(true);
                      setHideParent(true);
                    }}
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
                    {date ? format(new Date(date + 'T00:00:00'), 'PPP', { locale: getDateLocale() }) : t('select_date')}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={date ? new Date(date + 'T00:00:00') : undefined}
                    onSelect={(selectedDate) => {
                      if (selectedDate) {
                        handleDateSelect(selectedDate);
                      }
                      setOpenDatePicker(false);
                    }}
                    disabled={(date) => isBefore(startOfDay(date), startOfDay(new Date()))}
                    locale={getDateLocale()}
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
              <Select value={duration} onValueChange={(v) => {
                setDuration(v);
                // Only unlock if NOT opened from calendar
                if (!openedFromCalendar) {
                  setLockedInitial(false);
                }
                // If we have date and time, check for conflicts with new duration
                if (date && time) {
                  // Check for conflicts with other appointments
                  const conflict = checkTimeConflict(date, time, parseInt(v));
                  if (conflict) {
                    setConflictingAppointment(conflict);
                    setShowConflictDialog(true);
                  } else {
                    // Check for conflicts with breaks and working hours
                    const scheduleValidation = validateTimeAgainstSchedule(date, time, parseInt(v));
                    if (!scheduleValidation.valid) {
                      // Show the same conflict dialog with a special message for schedule conflicts
                      setConflictingAppointment({ isScheduleConflict: true, message: scheduleValidation.message });
                      setShowConflictDialog(true);
                    }
                  }
                }
              }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(() => {
                    const base = (businessInfo?.additional_appt_durations || [30]).map((d: any) => d.toString());
                    const list = [...base];
                    if (initialDuration && !list.includes(initialDuration)) list.unshift(initialDuration);
                    if (editingAppointment?.appt_duration && !list.includes(editingAppointment.appt_duration.toString())) {
                      list.unshift(editingAppointment.appt_duration.toString());
                    }
                    return list.map((d: string) => (
                      <SelectItem key={d} value={d}>{d} {t('minutes')}</SelectItem>
                    ));
                  })()}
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
                    setLockedInitial(false);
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
                  disabled={!(businessInfo?.appt_duration && duration === businessInfo.appt_duration) || !isDayAvailable(date)}
                >
                  {timeMode === 'slots' ? <Clock className="h-4 w-4" /> : <List className="h-4 w-4" />}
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
                    <Input type="time" value={time} onChange={(e) => { setTime(e.target.value); setLockedInitial(false); }} onBlur={(e) => {
                      const newTime = e.target.value;
                      if (date && newTime && duration) {
                        // Check if selected time is in the past for today's date
                        const today = format(new Date(), 'yyyy-MM-dd');
                        if (date === today) {
                          const currentTime = format(new Date(), 'HH:mm');
                          if (newTime <= currentTime) {
                            toast.warning(
                              <div className="flex items-center gap-2">
                                <AlertTriangle className="h-5 w-5 text-orange-500" />
                                <span>{t('past_time_error') || 'No puedes seleccionar una hora que ya ha pasado'}</span>
                              </div>,
                              { position: 'bottom-right' }
                            );
                            setTime('');
                            return;
                          }
                        }

                        // First check for schedule conflicts (business hours, breaks)
                        const scheduleValidation = validateTimeAgainstSchedule(date, newTime, parseInt(duration));
                        if (!scheduleValidation.valid) {
                          // Show the conflict dialog with the schedule conflict message
                          setConflictingAppointment({ isScheduleConflict: true, message: scheduleValidation.message });
                          setShowConflictDialog(true);
                          return;
                        }

                        // Then check for appointment conflicts
                        const conflict = checkTimeConflict(date, newTime, parseInt(duration));
                        if (conflict) {
                          setConflictingAppointment(conflict);
                          setShowConflictDialog(true);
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
                      status === 'confirmed'
                        ? 'bg-green-100 text-green-800 border border-green-400 shadow-md dark:bg-green-900/40 dark:text-green-300 dark:border-green-700'
                        : status === 'completed'
                          ? 'bg-slate-200 text-slate-700 border border-slate-400 shadow-md dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-600'
                          : status === 'cancelled'
                            ? 'bg-red-100 text-red-800 border border-red-400 shadow-md dark:bg-red-900/40 dark:text-red-300 dark:border-red-700'
                            : 'bg-blue-100 text-blue-800 border border-blue-400 shadow-md dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700'
                    }>
                      {t(status) || status}
                    </Badge>
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="scheduled">
                    <div className="flex items-center gap-2">
                      <Badge className="bg-blue-100 text-blue-800 border border-blue-400 shadow-md hover:bg-blue-400 hover:text-white dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700 dark:hover:bg-blue-600 dark:hover:text-white transition-colors duration-200 cursor-pointer">
                        {t('scheduled') || 'Programada'}
                      </Badge>
                    </div>
                  </SelectItem>
                  <SelectItem value="confirmed">
                    <div className="flex items-center gap-2">
                      <Badge className="bg-green-100 text-green-800 border border-green-400 shadow-md hover:bg-green-500 hover:text-white dark:bg-green-900/40 dark:text-green-300 dark:border-green-700 dark:hover:bg-green-600 dark:hover:text-white transition-colors duration-200 cursor-pointer">
                        {t('confirmed') || 'Confirmada'}
                      </Badge>
                    </div>
                  </SelectItem>
                  {editingAppointment && (
                    <>
                      <SelectItem value="completed">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-slate-200 text-slate-700 border border-slate-400 shadow-md hover:bg-slate-500 hover:text-white dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-600 dark:hover:bg-slate-600 dark:hover:text-white transition-colors duration-200 cursor-pointer">
                            {t('completed') || 'Completada'}
                          </Badge>
                        </div>
                      </SelectItem>
                      <SelectItem value="cancelled">
                        <div className="flex items-center gap-2">
                          <Badge className="bg-red-100 text-red-800 border border-red-400 shadow-md hover:bg-red-500 hover:text-white dark:bg-red-900/40 dark:text-red-300 dark:border-red-700 dark:hover:bg-red-600 dark:hover:text-white transition-colors duration-200 cursor-pointer">
                            {t('cancelled') || 'Cancelada'}
                          </Badge>
                        </div>
                      </SelectItem>
                    </>
                  )}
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
        </DialogContent>
        <ClientModal
          open={showClientModal}
          onOpenChange={(v) => {
            setShowClientModal(v);
            if (!v) {
              // when client modal closed (cancel), unhide parent and refresh clients
              setHideParent(false);
              fetchClients();
            }
          }}
          noOverlay
          onSuccess={(newClient) => {
            // After successful save, refresh clients, close client modal and unhide parent
            fetchClients();
            setShowClientModal(false);
            setHideParent(false);

            // If we received the created client record, select it immediately in the appointment form
            if (newClient) {
              try {
                // Normalize different possible response shapes
                let payload: any = newClient;
                if (payload && payload.data) payload = payload.data;
                // If backend returned nested object like {data: {...}} or array
                if (Array.isArray(payload) && payload.length > 0) payload = payload[0];

                const mapped: Client = {
                  id: payload?.id || payload?.client_id || payload?._id || String(payload?.id || payload?.client_id || ''),
                  client_name: payload?.client_name || payload?.name || payload?.client?.client_name || payload?.full_name || '',
                  client_phone_number: payload?.client_phone_number || payload?.phone_number || payload?.phone || payload?.client?.client_phone_number || '',
                  client_email: payload?.client_email || payload?.email || payload?.client?.client_email || '',
                  client_state: payload?.client_state || (payload?.state ? (payload.state === 'active' ? 'Active' : 'Inactive') : 'Active')
                };

                // Debugging toast to inspect returned payload when name missing
                if (!mapped.client_name || mapped.client_name.trim() === '') {
                  toast(
                    <div className="text-sm">
                      <strong>Cliente creado, pero sin nombre mapeado:</strong>
                      <pre className="mt-2 max-h-32 overflow-auto text-xs">{JSON.stringify(payload)}</pre>
                    </div>,
                    { duration: 6000 }
                  );
                  console.debug('Client payload after create:', payload);
                }

                setSelectedClient(mapped);
                setClientSearch('');
              } catch (e) {
                console.error('Error mapping created client:', e, newClient);
              }
            }

            // Notify global listeners so dashboard/recentClients counters update
            try { window.dispatchEvent(new CustomEvent('neat:dataChanged')); } catch (e) { console.debug('dispatch neat:dataChanged failed', e); }
          }}
        />
      </Dialog>

      <AlertDialog open={showBlockedDialog} onOpenChange={setShowBlockedDialog}>
        <AlertDialogContent>
          <AlertDialogTitle>{t('blocked_day_title')}</AlertDialogTitle>
          <AlertDialogDescription>
            {blockedReason
              ? t('blocked_day_desc_with_reason').replace('{reason}', blockedReason)
              : t('blocked_day_desc')}
          </AlertDialogDescription>
          <div className="flex gap-2 justify-end">
            <AlertDialogCancel onClick={() => {
              setPendingDate(null);
              setShowBlockedDialog(false);
            }}>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              if (pendingDate) {
                setDate(pendingDate);
                setPendingDate(null);
              }
              setShowBlockedDialog(false);
            }}>{t('confirm')}</AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showClosedDialog} onOpenChange={setShowClosedDialog}>
        <AlertDialogContent>
          <AlertDialogTitle>{t('business_closed_title')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('business_closed_desc').replace('{day}', closedDayName)}
          </AlertDialogDescription>
          <div className="flex gap-2 justify-end">
            <AlertDialogCancel onClick={() => {
              setPendingDate(null);
              setShowClosedDialog(false);
            }}>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              if (pendingDate) {
                setDate(pendingDate);
                setPendingDate(null);
              }
              setShowClosedDialog(false);
            }}>{t('confirm')}</AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showScheduleWarning} onOpenChange={setShowScheduleWarning}>
        <AlertDialogContent>
          <AlertDialogTitle>{t('appointment_conflict_title')}</AlertDialogTitle>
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

      {/* Appointment Conflict Dialog */}
      <AlertDialog open={showConflictDialog} onOpenChange={setShowConflictDialog}>
        <AlertDialogContent>
          <AlertDialogTitle>{t('appointment_conflict_title') || 'Conflicto de Cita'}</AlertDialogTitle>
          <AlertDialogDescription>
            {conflictingAppointment && (
              <div className="space-y-2">
                {conflictingAppointment.isScheduleConflict ? (
                  <>
                    <p>{conflictingAppointment.message}</p>
                  </>
                ) : (
                  <>
                    <p>{t('appointment_conflict_message') || 'La cita seleccionada se superpone con otra cita ya programada:'}</p>
                    <div className="bg-muted p-3 rounded-md text-sm">
                      <p><strong>{t('client')}:</strong> {conflictingAppointment.client_name}</p>
                      <p>
                        <strong>{t('time')}:</strong> {
                          (() => {
                            try {
                              const startDate = new Date(conflictingAppointment.start_appt_iso_date);
                              const endDate = new Date(conflictingAppointment.end_appt_iso_date);
                              const startTime = startDate.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false });
                              const endTime = endDate.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false });
                              return `${startTime} - ${endTime}`;
                            } catch {
                              return conflictingAppointment.appt_hour;
                            }
                          })()
                        }
                      </p>
                    </div>
                  </>
                )}
              </div>
            )}
          </AlertDialogDescription>
          <div className="flex gap-2 justify-end">
            <AlertDialogCancel onClick={() => {
              setTime('');
              setShowConflictDialog(false);
              setConflictingAppointment(null);
            }}>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              setShowConflictDialog(false);
              setConflictingAppointment(null);
            }}>{t('confirm')}</AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
