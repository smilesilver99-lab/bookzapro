import { useState, useEffect, useCallback, useMemo } from 'react';
import { Plus, Clock, Users, XCircle, UserPlus, TrendingUp, CheckCircle } from 'lucide-react';
import { format } from 'date-fns';
import { es, enUS, fr } from 'date-fns/locale';
import { useApp, useTranslation } from '@/contexts/AppContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
// Use Clients-style avatar markup for exact visual parity
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { getAvatarColorClasses, formatPhoneNumber, cn } from '@/lib/utils';
import { appointmentsApi } from '@/lib/api';
import { toast } from '@/components/ui/sonner';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { format as dfFormat, isSameDay } from 'date-fns';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useLocation } from 'react-router-dom';
// dashboardApi removed to avoid noisy backend webhook calls
import { supabase } from '@/lib/supabase';
import { CreateAppointmentModal } from '@/components/appointments/CreateAppointmentModal';
import { ClientModal } from '@/components/clients/ClientModal';
import { DeleteAppointmentModal } from '@/components/appointments/DeleteAppointmentModal';
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from '@/components/ui/select';
import { Phone, Mail, Calendar as CalendarIcon, FileText, X, Edit2, Trash2 } from 'lucide-react';

interface DashboardStats {
  today: { total: number; confirmed: number; cancelled: number };
  next_7_days: number;
  new_clients_last_7_days: number;
}

interface AgendaAppointment {
  id: string;
  start: string;
  end: string;
  client_name: string;
  client_phone: string;
  status: string;
  notes?: string;
  // Optional fields used elsewhere in the code
  start_appt_iso_date?: string;
  end_appt_iso_date?: string;
  appt_date?: string;
  client_id?: string;
  start_time?: string;
  end_time?: string;
}

interface AgendaData {
  date: string;
  occupancy_percent: number;
  appointments: AgendaAppointment[];
  free_slots: { start: string; end: string }[];
  quick_slots: string[];
}

export default function DashboardPage() {
  const { user, businessInfo, language, theme } = useApp();
  const t = useTranslation();
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [agenda, setAgenda] = useState<AgendaData | null>(null);
  const [nextAvailable, setNextAvailable] = useState<{ date: string; slots: string[] } | null>(null);
  const [next7Confirmed, setNext7Confirmed] = useState<number | null>(null);
  const [next7Total, setNext7Total] = useState<number | null>(null);
  // recent clients fetched with React Query (polling + focus refetch controlled globally)
  const { data: recentClients = [], isLoading: recentLoading } = useQuery({
    queryKey: ['recentClients', businessInfo?.id],
    queryFn: async () => {
      // Mirror the Clients page query: select all, order by registration_date desc,
      // filter by business_id and then map to the exact fields used by the UI.
      let q = supabase.from('client').select('*').order('registration_date', { ascending: false }).limit(5);
      if (businessInfo?.id) q = q.eq('business_id', businessInfo.id);
      // Only include active clients in recent list (accept common variants)
      try {
        q = q.in('client_state', ['Active', 'active']);
      } catch (e) {
        // Fallback to equality if `in` is not supported in this client version
        q = q.eq('client_state', 'Active');
      }

      const { data, error } = await q;
      if (error) throw error;

      // Map to the same field names used elsewhere to ensure parity with Clients page
      const mapped = (data || []).map((item: any) => ({
        id: item.id,
        client_name: item.client_name || 'No Name',
        client_phone_number: item.client_phone_number || item.client_phone || '',
        client_email: item.client_email || '',
        registration_date: item.registration_date || null,
      }));

      return mapped;
    },
    enabled: !!businessInfo?.id,
    staleTime: 30_000,
    refetchInterval: 45_000,
    refetchOnWindowFocus: true,
  });

  // Count new clients in the last 7 days
  const { data: newClientsLast7 = 0, isLoading: newClientsLast7Loading } = useQuery({
    queryKey: ['newClientsLast7', businessInfo?.id],
    queryFn: async () => {
      if (!businessInfo?.id) return 0;
      const d = new Date();
      d.setDate(d.getDate() - 7);
      const date7 = format(d, 'yyyy-MM-dd');

      // Build query and restrict to active clients (accept common casing variants)
      let q = supabase
        .from('client')
        .select('id', { count: 'exact', head: true })
        .gte('registration_date', date7)
        .eq('business_id', businessInfo.id);

      try {
        q = q.in('client_state', ['Active', 'active']);
      } catch (e) {
        q = q.eq('client_state', 'Active');
      }

      const { count, error } = await q;
      if (error) throw error;
      return count || 0;
    },
    enabled: !!businessInfo?.id,
    staleTime: 60_000,
  });

  const dateLocale = language === 'es' ? es : language === 'fr' ? fr : enUS;

  // Utility: determine if today's business hours are over or the day is blocked/closed
  const isTodayBusinessOver = () => {
    try {
      if (!businessInfo) return false;
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      const selectedDate = new Date(todayStr + 'T00:00:00');
      const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
      const dayName = dayNames[selectedDate.getDay()];

      // Check schedules
      const daySchedule = (businessInfo.schedules as any)?.[dayName];
      if (daySchedule && daySchedule.closed === true) return true;

      // Check blocked days (exact date or recurring month_day or ranges)
      if (businessInfo.blocked_day && Array.isArray(businessInfo.blocked_day)) {
        const monthDay = format(selectedDate, 'MM-dd');
        const blocked = (businessInfo.blocked_day as any[]).some((block: any) => {
          if (block.isRecurring) return block.month_day === monthDay || block.start_date === monthDay;
          if (block.end_date) {
            try {
              return block.start_date <= todayStr && block.end_date >= todayStr;
            } catch {
              return block.date === todayStr || block.start_date === todayStr;
            }
          }
          return block.date === todayStr || block.start_date === todayStr;
        });
        if (blocked) return true;
      }

      // If we have a closing time, check if current time is after closing
      const close = daySchedule?.close;
      if (close) {
        const now = new Date();
        const closeDate = new Date(todayStr + 'T' + close + ':00');
        if (now.getTime() > closeDate.getTime()) return true;
      }

      return false;
    } catch (e) {
      return false;
    }
  };

  const getInitials = (name?: string) => {
    if (!name) return '?';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  const fetchDashboardData = useCallback(async () => {
    // Only show full loading state on the very first load to avoid UI "blink" on background refreshes
    const initialLoad = !stats && !agenda;
    if (initialLoad) setIsLoading(true);
    try {
      if (!user?.id || !businessInfo?.id) {
        // nothing to fetch yet
        setIsLoading(false);
        return;
      }

      // Do not call external dashboard API (n8n) here — compute/fetch stats locally instead
      let fetchedStats: DashboardStats | null = null;

      // For today's agenda we can read directly from Supabase to avoid depending on n8n
      let fetchedAgenda: AgendaData | null = null;
      try {
        const todayStr = format(new Date(), 'yyyy-MM-dd');
        // Load appointments for today with client info
        const { data: apptsData, error: apptsError } = await supabase
          .from('appointments')
          .select(`*, client:client_id (client_name, client_phone_number, client_email)`)
          .eq('business_id', businessInfo.id)
          .eq('appt_date', todayStr)
          .order('start_appt_iso_date', { ascending: true });

        if (apptsError) throw apptsError;

        const appointments: AgendaAppointment[] = (apptsData || []).map((r: any) => {
          const startIso = r.start_appt_iso_date || (r.appt_date ? `${r.appt_date}T${r.appt_hour || '00:00'}:00` : undefined);
          const endIso = r.end_appt_iso_date || undefined;
          const start = startIso ? new Date(startIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : (r.appt_hour || '');
          const end = endIso ? new Date(endIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
          return {
            id: r.id,
            client_id: r.client_id,
            appt_date: r.appt_date,
            appt_hour: r.appt_hour,
            appt_duration: r.appt_duration,
            start,
            end,
            client_name: r.client?.client_name || r.client_name || 'Sin nombre',
            client_phone: r.client?.client_phone_number || r.client_phone || r.client_phone_number || '',
            status: r.status || r.appt_status || 'Scheduled',
            notes: r.notes || '',
            start_appt_iso_date: startIso,
            end_appt_iso_date: endIso,
          } as AgendaAppointment;
        });

        // Compute slots for the day from businessInfo.appt_slots if available
        const selectedDate = new Date(todayStr + 'T00:00:00');
        const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const dayName = dayNames[selectedDate.getDay()];
        const slotsForDay = (businessInfo.appt_slots as any)?.[dayName] || null;

        const allSlots: { start: string; end: string }[] = [];
        if (slotsForDay) {
          const lists = [...(slotsForDay.morning || []), ...(slotsForDay.afternoon || []), ...(slotsForDay.night || [])];
          for (const s of lists) {
            allSlots.push({ start: s.start, end: s.end });
          }
        }

        // Helper: check overlap between slot and appointments (by ISO dates when available)
        const slotOverlaps = (slot: { start: string; end: string }) => {
          try {
            const slotStart = new Date(todayStr + 'T' + slot.start + ':00');
            const slotEnd = new Date(todayStr + 'T' + slot.end + ':00');
            return appointments.some((appt) => {
              // Ignore cancelled appointments so their slots become available
              if ((appt.status || '').toString().toLowerCase() === 'cancelled') return false;
              if (!appt.start_appt_iso_date || !appt.end_appt_iso_date) return false;
              const apptStart = new Date(appt.start_appt_iso_date as string);
              const apptEnd = new Date(appt.end_appt_iso_date as string);
              return slotStart < apptEnd && slotEnd > apptStart;
            });
          } catch {
            return false;
          }
        };

        const free_slots = allSlots.filter((s) => !slotOverlaps(s));
        // Only include quick slots that start after current time
        const nowTime = new Date();
        const upcoming_free_slots = free_slots.filter((s) => {
          try {
            const slotStart = new Date(todayStr + 'T' + s.start + ':00');
            return slotStart.getTime() > nowTime.getTime();
          } catch {
            return false;
          }
        });
        const quick_slots = upcoming_free_slots.slice(0, 4).map((s) => s.start);

        const totalSlots = allSlots.length || 0;
        const nonCancelledAppointments = appointments.filter((a) => (a.status || '').toString().toLowerCase() !== 'cancelled');
        const occupancy_percent = totalSlots > 0 ? Math.round((nonCancelledAppointments.length / totalSlots) * 100) : 0;

        fetchedAgenda = {
          date: todayStr,
          occupancy_percent,
          appointments,
          // Only expose free slots that are in the future (relative to now)
          free_slots: upcoming_free_slots,
          quick_slots,
        } as AgendaData;

        // If no quick slots today, search next days for available slots (up to 14 days)
        if ((!quick_slots || quick_slots.length === 0) && businessInfo.appt_slots) {
          let found: { date: string; slots: string[] } | null = null;
              for (let d = 1; d <= 14; d++) {
            try {
              const candidate = new Date();
              candidate.setDate(candidate.getDate() + d);
              const candidateStr = format(candidate, 'yyyy-MM-dd');
              const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
              const dayName = dayNames[candidate.getDay()];
              const slotsForDay = (businessInfo.appt_slots as any)?.[dayName] || null;
              // Skip if business is closed that day according to schedules
              if (businessInfo?.schedules) {
                const daySchedule = (businessInfo.schedules as any)?.[dayName];
                if (daySchedule?.closed === true) continue;
              }
              // Skip if the day is blocked (either exact date or recurring month_day)
              if (businessInfo?.blocked_day && Array.isArray(businessInfo.blocked_day)) {
                const monthDay = format(candidate, 'MM-dd');
                const isBlocked = (businessInfo.blocked_day as any[]).some((block: any) => {
                  if (block.isRecurring) {
                    // recurring entries might store the MM-DD as `month_day` or `start_date`
                    return block.month_day === monthDay || block.start_date === monthDay;
                  }
                  // non-recurring entries might store full date in `date` or `start_date`.
                  if (block.end_date) {
                    // range: check inclusive
                    try {
                      return block.start_date <= candidateStr && block.end_date >= candidateStr;
                    } catch {
                      return block.date === candidateStr || block.start_date === candidateStr;
                    }
                  }
                  return block.date === candidateStr || block.start_date === candidateStr;
                });
                if (isBlocked) continue;
              }
              if (!slotsForDay) continue;

              // fetch appointments for candidate date
              const { data: apptsForDay = [] } = await supabase
                .from('appointments')
                .select(`*, client:client_id (client_name, client_phone_number, client_email)`)
                .eq('business_id', businessInfo.id)
                .eq('appt_date', candidateStr)
                .order('start_appt_iso_date', { ascending: true });

              const apptsList: AgendaAppointment[] = (apptsForDay || []).map((r: any) => {
                const startIso = r.start_appt_iso_date || (r.appt_date ? `${r.appt_date}T${r.appt_hour || '00:00'}:00` : undefined);
                const endIso = r.end_appt_iso_date || undefined;
                return {
                  id: r.id,
                  start_appt_iso_date: startIso,
                  end_appt_iso_date: endIso,
                  status: r.status || r.appt_status || 'Scheduled',
                } as AgendaAppointment;
              });

              // build allSlots for candidate
              const lists = [...(slotsForDay.morning || []), ...(slotsForDay.afternoon || []), ...(slotsForDay.night || [])];
              const allSlotsCand: { start: string; end: string }[] = [];
              for (const s of lists) allSlotsCand.push({ start: s.start, end: s.end });

              const slotOverlapsCand = (slot: { start: string; end: string }) => {
                try {
                  const slotStart = new Date(candidateStr + 'T' + slot.start + ':00');
                  const slotEnd = new Date(candidateStr + 'T' + slot.end + ':00');
                  return apptsList.some((appt) => {
                    if ((appt.status || '').toString().toLowerCase() === 'cancelled') return false;
                    if (!appt.start_appt_iso_date || !appt.end_appt_iso_date) return false;
                    const apptStart = new Date(appt.start_appt_iso_date as string);
                    const apptEnd = new Date(appt.end_appt_iso_date as string);
                    return slotStart < apptEnd && slotEnd > apptStart;
                  });
                } catch {
                  return false;
                }
              };

              const free_slots_cand = allSlotsCand.filter((s) => !slotOverlapsCand(s));
              if (free_slots_cand && free_slots_cand.length > 0) {
                const slots = free_slots_cand.slice(0, 4).map((s) => s.start);
                found = { date: candidateStr, slots };
                break;
              }
            } catch (e) {
              continue;
            }
          }
          setNextAvailable(found);
        } else {
          setNextAvailable(null);
        }

        // Update agenda only if it changed to avoid unnecessary re-renders (no UI blink)
        try {
          const prev = JSON.stringify(agenda);
          const next = JSON.stringify(fetchedAgenda);
          if (prev !== next) setAgenda(fetchedAgenda);
        } catch {
          setAgenda(fetchedAgenda);
        }
      } catch (err) {
        console.warn('Failed to load todays agenda from Supabase', err);
      }

      // Ensure `today` metrics exist: derive from agenda if backend didn't provide them
      if (!fetchedStats) fetchedStats = { today: { total: 0, confirmed: 0, cancelled: 0 }, next_7_days: 0, new_clients_last_7_days: 0 };

      if (!fetchedStats.today || typeof fetchedStats.today.total === 'undefined') {
        const appointments = fetchedAgenda?.appointments || [];
        const total = appointments.length;
        const confirmed = appointments.filter((a) => (a.status || '').toString().toLowerCase() === 'confirmed').length;
        const cancelled = appointments.filter((a) => (a.status || '').toString().toLowerCase() === 'cancelled').length;
        fetchedStats.today = { total, confirmed, cancelled };
      }

      // Update stats only if there are changes
      try {
        const prevStats = JSON.stringify(stats);
        const nextStats = JSON.stringify(fetchedStats);
        if (prevStats !== nextStats) setStats(fetchedStats);
      } catch {
        setStats(fetchedStats);
      }
      // compute next 7 days counts (confirmed and total excluding cancelled)
      try {
        if (businessInfo?.id) {
          const start = format(new Date(), 'yyyy-MM-dd');
          const d7 = new Date();
          d7.setDate(d7.getDate() + 6);
          const end = format(d7, 'yyyy-MM-dd');

          // total (exclude cancelled)
          let qTotal: any = supabase.from('appointments').select('id', { count: 'exact', head: true }).gte('appt_date', start).lte('appt_date', end).eq('business_id', businessInfo.id);
          try { qTotal = qTotal.in('status', ['Scheduled', 'Confirmed', 'Completed']); } catch (e) { /* fallback */ }
          const { count: totalCount, error: totalErr } = await qTotal;
          if (totalErr) throw totalErr;

          // confirmed only
          const { count: confirmedCount, error: confErr } = await supabase.from('appointments').select('id', { count: 'exact', head: true }).gte('appt_date', start).lte('appt_date', end).eq('business_id', businessInfo.id).eq('status', 'Confirmed');
          if (confErr) throw confErr;

          if ((next7Total !== (totalCount || 0))) setNext7Total(totalCount || 0);
          if ((next7Confirmed !== (confirmedCount || 0))) setNext7Confirmed(confirmedCount || 0);
        }
      } catch (err) {
        console.debug('Failed to compute next7 counts', err);
        setNext7Total(null);
        setNext7Confirmed(null);
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      if (initialLoad) setIsLoading(false);
    }
  }, [user?.id, businessInfo?.id, stats, agenda, next7Total, next7Confirmed]);

  const queryClient = useQueryClient();
  const location = useLocation();

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // When user navigates to the Dashboard route from the sidebar or elsewhere,
  // ensure the dashboard data (including New Clients) is freshly fetched.
  useEffect(() => {
    try {
      const path = location?.pathname || '';
      if (path === '/' || path.includes('dashboard')) {
        fetchDashboardData();
        queryClient.invalidateQueries({ queryKey: ['newClientsLast7', businessInfo?.id] });
        queryClient.invalidateQueries({ queryKey: ['recentClients', businessInfo?.id] });
      }
    } catch (e) {
      console.debug('route-change refresh failed', e);
    }
  }, [location?.pathname, fetchDashboardData, queryClient, businessInfo?.id]);

  // Listen for global data changes (created/updated clients or appointments)
  useEffect(() => {
    const handler = () => {
      try {
        fetchDashboardData();
        queryClient.invalidateQueries({ predicate: (q) => Array.isArray(q.queryKey) && ['recentClients','appointments','clients','newClientsLast7'].includes(q.queryKey[0]) });
      } catch (e) {
        console.debug('neat:dataChanged handler error', e);
      }
    };
    window.addEventListener('neat:dataChanged', handler as EventListener);
    return () => window.removeEventListener('neat:dataChanged', handler as EventListener);
  }, [fetchDashboardData, queryClient]);

  // recent clients are loaded via useQuery above

  // Auto-refresh every 90 seconds when visible
  useEffect(() => {
    let interval: NodeJS.Timeout;

    const startInterval = () => {
      interval = setInterval(() => {
        fetchDashboardData();
      }, 45000);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchDashboardData();
        startInterval();
      } else {
        if (interval) clearInterval(interval);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    startInterval();

    return () => {
      if (interval) clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [fetchDashboardData]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Confirmed':
        return 'bg-green-100 text-green-800 border border-green-400 shadow-md hover:bg-green-500 hover:text-white dark:bg-green-900/40 dark:text-green-300 dark:border-green-700 dark:hover:bg-green-600 dark:hover:text-white transition-colors duration-200';
      case 'Scheduled':
        return 'bg-blue-100 text-blue-800 border border-blue-400 shadow-md hover:bg-blue-400 hover:text-white dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700 dark:hover:bg-blue-600 dark:hover:text-white transition-colors duration-200';
      case 'Completed':
        return 'bg-slate-200 text-slate-700 border border-slate-400 shadow-md hover:bg-slate-500 hover:text-white dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-600 dark:hover:bg-slate-600 dark:hover:text-white transition-colors duration-200';
      case 'Cancelled':
        return 'bg-red-100 text-red-800 border border-red-400 shadow-md hover:bg-red-500 hover:text-white dark:bg-red-900/40 dark:text-red-300 dark:border-red-700 dark:hover:bg-red-600 dark:hover:text-white transition-colors duration-200';
      default:
        return '';
    }
  };

  const handleAppointmentCreated = () => {
    setShowCreateModal(false);
    fetchDashboardData();
    try {
      queryClient.invalidateQueries({ queryKey: ['recentClients', businessInfo?.id] });
      queryClient.invalidateQueries({ queryKey: ['appointments', businessInfo?.id] });
    } catch (e) {
      console.debug('QueryClient invalidate error', e);
    }
  };

  const now = new Date();
  const navigate = useNavigate();

  const STATUS_OPTIONS = ['Scheduled', 'Confirmed', 'Completed', 'Cancelled'];

  // Compute today's totals from the agenda if available, excluding cancelled appointments.
  // Fallback to stats (total - cancelled) when agenda is not present.
  const totalToday = agenda?.appointments
    ? agenda.appointments.filter((a) => ((a.status || '').toString().toLowerCase() !== 'cancelled')).length
    : Math.max(0, (stats?.today?.total ?? 0) - (stats?.today?.cancelled ?? 0));
  const confirmedToday = agenda?.appointments
    ? agenda.appointments.filter((a) => (a.status || '').toString().toLowerCase() === 'confirmed').length
    : (stats?.today?.confirmed ?? 0);
  const cancelledToday = agenda?.appointments
    ? agenda.appointments.filter((a) => (a.status || '').toString().toLowerCase() === 'cancelled').length
    : (stats?.today?.cancelled ?? 0);

  const [showStatusChangeModal, setShowStatusChangeModal] = useState(false);
  const [appointmentToChangeStatus, setAppointmentToChangeStatus] = useState<null | { appointment: any; newStatus: string }>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState<AgendaAppointment | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [appointmentToDelete, setAppointmentToDelete] = useState<AgendaAppointment | null>(null);
  const [editingAppointment, setEditingAppointment] = useState<any | null>(null);
  const [showClientModal, setShowClientModal] = useState(false);
  const [quickInitialDate, setQuickInitialDate] = useState<Date | undefined>(undefined);
  const [quickInitialTime, setQuickInitialTime] = useState<string | undefined>(undefined);

  // Merge appointments and free slots into a single chronological list
  const todayItems = useMemo(() => {
    if (!agenda) return [] as any[];
    const datePrefix = (agenda.date || '') + 'T';
    const appts = (agenda.appointments || [])
      .filter((a) => (a.status || '').toString().toLowerCase() !== 'cancelled')
      .map((a) => ({ type: 'appt' as const, start: a.start, end: a.end, raw: a }));
    const slots = (agenda.free_slots || []).map((s) => ({ type: 'slot' as const, start: s.start, end: s.end, raw: s }));
    const parseTime = (t: string) => {
      try {
        return new Date(datePrefix + t + ':00').getTime();
      } catch {
        return 0;
      }
    };
    return [...appts, ...slots].sort((x, y) => parseTime(x.start) - parseTime(y.start));
  }, [agenda]);

  const handleStatusChange = (appointment: any, newStatus: string) => {
    setAppointmentToChangeStatus({ appointment, newStatus });
    setShowStatusChangeModal(true);
  };

  const executeStatusChange = async () => {
    if (!appointmentToChangeStatus) return;
    const { appointment, newStatus } = appointmentToChangeStatus;
    try {
      const selectedDate = new Date((appointment.appt_date as string) + 'T00:00:00');
      const dayName = dfFormat(selectedDate, 'EEEE', { locale: language === 'es' ? es : language === 'fr' ? fr : enUS });

      const response = await appointmentsApi.updateAppointment(
        user?.id || 'uuid',
        user?.full_name || 'Juan Pérez',
        user?.role || 'admin',
        businessInfo?.id || '...',
        businessInfo?.business_name || '...',
        appointment.client_id || appointment.client_id,
        appointment.client_name,
        appointment.id,
        appointment.appt_date || appointment.date,
        appointment.appt_hour || (appointment.start || ''),
        (appointment.appt_duration ? appointment.appt_duration.toString() : '30'),
        newStatus.toLowerCase(),
        appointment.notes || '',
        dayName
      );

      if (response.success) {
        // update local agenda list
        setAgenda((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            appointments: prev.appointments.map((a) => (a.id === appointment.id ? { ...a, status: newStatus } : a)),
          };
        });

        const successMessage = language === 'es'
          ? `Estado cambiado a ${t(newStatus.toLowerCase())}`
          : language === 'fr'
            ? `Statut changé à ${t(newStatus.toLowerCase())}`
            : `Status changed to ${t(newStatus.toLowerCase())}`;

        toast.success(
          <div className="flex items-center gap-2">
            <CheckCircle className="h-5 w-5 text-green-600" />
            <span>{successMessage}</span>
          </div>
        );

        setShowStatusChangeModal(false);
        setAppointmentToChangeStatus(null);
        try {
          queryClient.invalidateQueries({ queryKey: ['appointments', businessInfo?.id] });
          queryClient.invalidateQueries({ queryKey: ['recentClients', businessInfo?.id] });
        } catch (e) {
          console.debug('QueryClient invalidate error', e);
        }
      } else {
        toast.error(response.error || 'Error updating appointment');
      }
    } catch (err) {
      console.error('Error changing status:', err);
      toast.error(t('error'));
    }
  };

  return (
    <AppLayout
      searchPlaceholder={t('search_clients')}
      mainClassName="p-0"
      pageTitle={t('dashboard')}
      pageDescription={format(new Date(), "EEEE, d 'de' MMMM yyyy", { locale: dateLocale })}
    >
      <div className="hidden sm:flex sticky top-0 z-20 bg-background px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14 pt-4 pb-2 flex-col gap-3">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="hidden sm:block">
            <h1 className="text-2xl md:text-3xl font-bold">{t('dashboard')}</h1>
            <p className="text-muted-foreground mt-1">
              {format(new Date(), "EEEE, d 'de' MMMM yyyy", { locale: dateLocale })}
            </p>
          </div>
          <div className="hidden sm:flex items-center">
            <Button
              onClick={() => setShowCreateModal(true)}
              className="gradient-primary text-primary-foreground w-full sm:w-auto justify-center"
            >
              <Plus className="h-4 w-4 flex-shrink-0" />
              <span className="ml-2">{t('create_appointment')}</span>
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-2 md:mt-6 space-y-4 sm:space-y-6 px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14 pb-8">
        {/* KPI Cards - Bento Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-4">
          {/* Today's Appointments */}
          <Card className="card-hover shadow-md sm:shadow-none">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {t('today_appointments')}
              </CardTitle>
              <div className="p-2 rounded-lg bg-primary/10">
                <Clock className="h-4 w-4 text-primary" />
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-8 w-20" />
              ) : (
                <>
                  <div className="text-2xl font-bold">{confirmedToday}/{totalToday}</div>
                  <p className="text-xs text-muted-foreground">{t('confirmed_over_total') || `${t('confirmed')} / ${t('total')}`}</p>
                </>
              )}
            </CardContent>
          </Card>

          {/* Next 7 Days */}
          <Card className="card-hover shadow-md sm:shadow-none">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {t('next_7_days')}
              </CardTitle>
              <div className="p-2 rounded-lg bg-info/10">
                <TrendingUp className="h-4 w-4 text-info" />
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-8 w-16" />
              ) : (
                <>
                  <div className="text-2xl font-bold">{(next7Confirmed !== null && next7Total !== null) ? `${next7Confirmed}/${next7Total}` : stats?.next_7_days}</div>
                  <p className="text-xs text-muted-foreground">{t('confirmed_over_total') || `${t('confirmed')} / ${t('total')}`}</p>
                </>
              )}
            </CardContent>
          </Card>

          {/* Cancellations */}
          <Card className="card-hover shadow-md sm:shadow-none">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {t('cancellations_today')}
              </CardTitle>
              <div className="p-2 rounded-lg bg-destructive/10">
                <XCircle className="h-4 w-4 text-destructive" />
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-8 w-8" />
              ) : (
                <>
                  <div className="text-2xl font-bold">{cancelledToday}</div>
                  <p className="text-xs text-muted-foreground">{t('today')}</p>
                </>
              )}
            </CardContent>
          </Card>

          {/* New Clients */}
          <Card className="card-hover shadow-md sm:shadow-none">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {t('new_clients')}
              </CardTitle>
              <div className="p-2 rounded-lg bg-success/10">
                <UserPlus className="h-4 w-4 text-success" />
              </div>
            </CardHeader>
            <CardContent>
              {(isLoading || newClientsLast7Loading) ? (
                <Skeleton className="h-8 w-8" />
              ) : (
                <>
                  <div className="text-2xl font-bold">{typeof newClientsLast7 !== 'undefined' && newClientsLast7 !== null ? newClientsLast7 : stats?.new_clients_last_7_days}</div>
                  <p className="text-xs text-muted-foreground">{t('last_7_days')}</p>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Main Content Grid */}
        <div className="grid lg:grid-cols-3 gap-4">
          {/* Timeline / Agenda */}
          <Card className="lg:col-span-2 shadow-md sm:shadow-none">
            <CardHeader className="flex flex-row items-center justify-between pb-2 sm:pb-6">
              <CardTitle className="text-lg sm:text-2xl">{t('today_appointments')}</CardTitle>
              {!isLoading && agenda && (
                <div className="flex items-center gap-2">
                  {/* Desktop / tablet: keep existing inline layout */}
                  <div className="hidden sm:flex items-center gap-2">
                    <div className="text-sm text-muted-foreground">{t('day_occupancy')}</div>
                    <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full gradient-primary rounded-full transition-all duration-500"
                        style={{ width: `${agenda.occupancy_percent}%` }}
                      />
                    </div>
                    <span className="text-sm font-medium">{agenda.occupancy_percent}%</span>
                  </div>

                  {/* Mobile: show label above the bar, smaller text */}
                  <div className="flex flex-col sm:hidden w-full">
                    <div className="text-xs text-muted-foreground mb-1">{t('day_occupancy')}</div>
                    <div className="flex items-center gap-2">
                      <div className="w-full max-w-[160px] h-2 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full gradient-primary rounded-full transition-all duration-500"
                          style={{ width: `${agenda.occupancy_percent}%` }}
                        />
                      </div>
                      <span className="text-sm font-medium">{agenda.occupancy_percent}%</span>
                    </div>
                  </div>
                </div>
              )}
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="space-y-3">
                  {[...Array(5)].map((_, i) => (
                    <Skeleton key={i} className="h-16 w-full" />
                  ))}
                </div>
              ) : isTodayBusinessOver() ? (
                <div className="flex flex-col items-center justify-center py-4 sm:py-8 text-center">
                  <div className="mt-1 mb-1 sm:mt-4 sm:mb-4 mx-auto max-w-[140px] sm:max-w-[160px] md:max-w-[200px] lg:max-w-[260px]">
                    <img src={theme === 'dark' ? '/assets/no-appt-today-dark.svg' : '/assets/no-appt-today.svg'} alt={t('no_appointments_today') || 'No appointments today'} className="h-[150px] sm:h-[185px] w-auto object-top" />
                  </div>
                  <h3 className="text-lg font-medium mt-1 sm:mt-3">{t('no_appointments_today')}</h3>
                  <p className="text-sm text-muted-foreground mt-0.5 sm:mt-2 max-w-xs">
                    {t('dashboard.today.empty.description') || 'New bookings will appear here automatically.'}
                  </p>
                </div>
              ) : agenda?.appointments.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-4 sm:py-8 text-center">
                  <div className="mt-1 mb-1 sm:mt-4 sm:mb-4 mx-auto max-w-[140px] sm:max-w-[160px] md:max-w-[200px] lg:max-w-[260px]">
                    <img src={theme === 'dark' ? '/assets/no-appt-today-dark.svg' : '/assets/no-appt-today.svg'} alt={t('no_appointments_today') || 'No appointments today'} className="h-[150px] sm:h-[185px] w-auto object-top" />
                  </div>
                  <h3 className="text-lg font-medium mt-1 sm:mt-3">{t('no_appointments_today')}</h3>
                  <p className="text-sm text-muted-foreground mt-0.5 sm:mt-2 max-w-xs">
                    {t('dashboard.today.empty.description') || 'New bookings will appear here automatically.'}
                  </p>
                  <Button variant="link" className="mt-1 sm:mt-3" onClick={() => { setSelectedAppointment(null); setShowCreateModal(true); }}>
                    {t('create_appointment')}
                  </Button>
                </div>
              ) : (
                <div className="space-y-2">
                  {todayItems.map((item, index) => (
                    item.type === 'appt' ? (
                      <div
                        key={item.raw.id || `appt-${index}`}
                        className="flex items-center gap-3 py-2 px-3 rounded-lg border border-border hover:bg-muted/50 transition-colors animate-slide-up cursor-pointer"
                        style={{ animationDelay: `${index * 50}ms` }}
                        onClick={() => { setSelectedAppointment(item.raw as any); setShowDetailModal(true); }}
                      >
                        <div className="text-center min-w-[52px]">
                          <div className="text-sm font-medium">{item.raw.start}</div>
                          <div className="text-xs text-muted-foreground">{item.raw.end}</div>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate">{item.raw.client_name}</div>
                          <div className="text-sm text-muted-foreground truncate">{item.raw.client_phone}</div>
                        </div>
                        {(item.raw.status === 'Scheduled' || item.raw.status === 'Confirmed') ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center gap-1">
                                {item.raw.start_appt_iso_date && item.raw.end_appt_iso_date && now.getTime() >= new Date(item.raw.start_appt_iso_date).getTime() && now.getTime() <= (new Date(item.raw.end_appt_iso_date).getTime()) && isSameDay(new Date(item.raw.start_appt_iso_date), now) && (
                                  <Badge className="bg-destructive text-destructive-foreground text-xs hover:bg-destructive hover:text-destructive-foreground cursor-default">{t('now')}</Badge>
                                )}
                                <Badge className={cn('capitalize', getStatusColor(item.raw.status), 'cursor-pointer')}>{t(item.raw.status.toLowerCase())}</Badge>
                              </div>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent>
                              {STATUS_OPTIONS.filter((s) => s !== item.raw.status).map((status) => (
                                <DropdownMenuItem key={status} onClick={(e) => { e.stopPropagation(); handleStatusChange(item.raw, status); }}>
                                  <Badge className={`mr-2 ${getStatusColor(status)} `}>{t(status.toLowerCase())}</Badge>
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : (
                          <div className="flex items-center gap-1">
                            <Badge className={cn(getStatusColor(item.raw.status), 'cursor-pointer')}>{t(item.raw.status.toLowerCase())}</Badge>
                          </div>
                        )}
                      </div>
                    ) : (
                      <button
                        key={`slot-${index}`}
                        onClick={() => {
                          try {
                            setQuickInitialDate(new Date((agenda?.date || '') + 'T00:00:00'));
                            setQuickInitialTime(item.raw.start);
                          } catch (e) {
                            setQuickInitialDate(new Date());
                            setQuickInitialTime(item.raw.start);
                          }
                          setShowCreateModal(true);
                        }}
                        className="w-full flex items-center gap-3 py-2 px-3 rounded-lg border-2 border-dashed border-primary/30 hover:border-primary/60 hover:bg-primary/5 transition-all group"
                      >
                        <div className="text-center min-w-[52px]">
                          <div className="text-sm font-medium text-primary">{item.raw.start}</div>
                          <div className="text-xs text-muted-foreground">{item.raw.end}</div>
                        </div>
                        <div className="flex-1 text-left">
                          <div className="text-sm font-medium text-primary group-hover:text-primary/80">+ {t('available_space')}</div>
                        </div>
                      </button>
                    )
                  ))}
                  {/* Details modal (mobile / small screens behavior) */}
                  {selectedAppointment && (
                    <AlertDialog open={showDetailModal} onOpenChange={setShowDetailModal}>
                      <AlertDialogContent className="max-w-md rounded-lg overflow-hidden">
                        <div>
                          <AlertDialogHeader>
                            <div className="flex items-start justify-end w-full">
                              <button onClick={() => setShowDetailModal(false)} className="text-muted-foreground hover:text-foreground ml-4" aria-label={t('close') || 'Cerrar'}>
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          </AlertDialogHeader>
                          <div className="space-y-4 py-2 px-2">
                            <div className="text-xl font-semibold">{selectedAppointment.client_name}</div>
                            {selectedAppointment.client_phone && (
                              <div className="flex items-center gap-2">
                                <Phone className="h-4 w-4 text-muted-foreground" />
                                <span className="text-sm">{selectedAppointment.client_phone}</span>
                              </div>
                            )}
                            <div className="flex items-center gap-2">
                              <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                              <span className="text-sm">{format(new Date(selectedAppointment.appt_date + 'T00:00:00'), 'd MMM yyyy', { locale: dateLocale })}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Clock className="h-4 w-4 text-muted-foreground" />
                              <span className="text-sm">{selectedAppointment.start} - {selectedAppointment.end}</span>
                            </div>
                            {selectedAppointment.notes && (
                              <div className="flex items-start gap-2">
                                <FileText className="h-4 w-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                                <span className="text-sm">{selectedAppointment.notes}</span>
                              </div>
                            )}
                            <div>
                              <p className="text-sm text-muted-foreground mb-2">{t('status') || 'Estado'}</p>
                              {(() => {
                                const apptDateTime = new Date(selectedAppointment.appt_date + 'T' + (selectedAppointment.start || '00:00') + ':00');
                                const isPastCompleted = selectedAppointment.status === 'Completed' && apptDateTime < now;
                                const showBadge = selectedAppointment.status === 'Cancelled' || isPastCompleted;
                                if (showBadge) {
                                  return (
                                    <div>
                                      <Badge className={cn('capitalize', getStatusColor(selectedAppointment.status))}>
                                        {t((selectedAppointment.status || '').toLowerCase())}
                                      </Badge>
                                    </div>
                                  );
                                }

                                return (
                                  <Select value={selectedAppointment.status} onValueChange={(newStatus) => {
                                    if (newStatus !== selectedAppointment.status) {
                                      handleStatusChange(selectedAppointment as any, newStatus);
                                    }
                                  }}>
                                    <SelectTrigger>
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {STATUS_OPTIONS.map((status) => (
                                        <SelectItem key={status} value={status} className="flex justify-start cursor-pointer">
                                          <div className="flex justify-start">
                                            <Badge className={cn('capitalize', getStatusColor(status))}>
                                              {t(status.toLowerCase())}
                                            </Badge>
                                          </div>
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                );
                              })()}
                            </div>
                          </div>
                          <AlertDialogFooter className="mt-3 sm:mt-0 flex-col sm:flex-row gap-2 px-2 pb-3">
                            {(() => {
                              const apptDateTime = new Date(selectedAppointment.appt_date + 'T' + (selectedAppointment.start || '00:00') + ':00');
                              const canEdit = selectedAppointment.status !== 'Cancelled' && !(selectedAppointment.status === 'Completed' && apptDateTime < now);
                              return canEdit ? (
                                <Button variant="outline" onClick={() => {
                                  setShowDetailModal(false);
                                  setEditingAppointment(selectedAppointment as any);
                                  setShowCreateModal(true);
                                }} className="w-full sm:w-auto">
                                  <Edit2 className="mr-2 h-4 w-4" />
                                  {t('edit') || 'Editar'}
                                </Button>
                              ) : null;
                            })()}
                            {user?.role === 'admin' && (
                              <Button variant="destructive" onClick={() => { setAppointmentToDelete(selectedAppointment); setShowDeleteModal(true); }} className="w-full sm:w-auto">
                                <Trash2 className="mr-2 h-4 w-4" />
                                {t('delete') || 'Eliminar'}
                              </Button>
                            )}
                          </AlertDialogFooter>
                        </div>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                  <DeleteAppointmentModal
                    open={showDeleteModal}
                    onOpenChange={(open) => { setShowDeleteModal(open); if (!open) setAppointmentToDelete(null); }}
                    appointment={appointmentToDelete as any}
                    onConfirm={async () => {
                      if (!appointmentToDelete) return;
                      try {
                        const response = await appointmentsApi.deleteAppointment(
                          user?.id || 'uuid',
                          user?.full_name || '',
                          user?.role || 'admin',
                          businessInfo?.id || '',
                          businessInfo?.business_name || '',
                          appointmentToDelete.client_id,
                          appointmentToDelete.client_name,
                          appointmentToDelete.id
                        );
                        if (response.success) {
                          toast.success(t('appointment_deleted') || 'Cita eliminada');
                          setAppointmentToDelete(null);
                          setShowDeleteModal(false);
                          setShowDetailModal(false);
                          fetchDashboardData();
                        } else {
                          toast.error(response.error || t('error'));
                        }
                      } catch (err) {
                        console.error(err);
                        toast.error(t('error'));
                      }
                    }}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Quick Slots & Quick Actions */}
          <div className="space-y-4 sm:space-y-6">
            {/* Quick Slots */}
            <Card className="shadow-md sm:shadow-none">
              <CardHeader className="pb-1 sm:pb-2">
                <CardTitle className="text-lg">{t('quick_slots')}</CardTitle>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <div className="space-y-2">
                    {[...Array(3)].map((_, i) => (
                      <Skeleton key={i} className="h-10 w-full" />
                    ))}
                  </div>
                ) : (() => {
                  const displaySlots = (agenda?.quick_slots && agenda.quick_slots.length > 0) ? agenda!.quick_slots : (nextAvailable?.slots || []);
                  const displayDate = (agenda?.quick_slots && agenda.quick_slots.length > 0) ? agenda?.date : nextAvailable?.date;
                  if (!displaySlots || displaySlots.length === 0) {
                    return (
                      <div className="flex flex-col items-center justify-center py-2 text-center">
                        <div className="mb-2 mx-auto">
                          <img src={theme === 'dark' ? '/assets/no-quick-slots-dark.svg' : '/assets/no-quick-slots.svg'} alt={t('next_available.empty.title') || 'No upcoming availability'} className="mx-auto h-[84px] sm:h-[100px] md:h-[129px] w-auto object-contain" />
                        </div>
                        <div className="text-sm font-medium">{t('next_available.empty.title') || 'No upcoming availability'}</div>
                        <p className="text-xs text-muted-foreground mt-1 max-w-xs">{t('next_available.empty.description') || 'Your next available time slots will appear here automatically.'}</p>
                      </div>
                    );
                  }

                  // Format label for the day: if date is tomorrow, use 'Tomorrow' else format day
                  let dayLabel = '';
                  try {
                    const today = new Date();
                    const d = new Date((displayDate || '') + 'T00:00:00');
                    const diff = Math.round((d.getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / (24 * 3600 * 1000));
                    if (diff === 0) {
                      dayLabel = format(d, "EEEE, d MMM", { locale: dateLocale });
                    } else if (diff === 1) {
                      dayLabel = `${t('tomorrow') || 'Tomorrow'}, ${format(d, "EEEE, d MMM", { locale: dateLocale })}`;
                    } else {
                      dayLabel = format(d, "EEEE, d MMM", { locale: dateLocale });
                    }
                  } catch {
                    dayLabel = '';
                  }

                  return (
                    <div className="space-y-1">
                      {dayLabel && <div className="text-sm text-muted-foreground">{dayLabel}</div>}
                      {displaySlots.slice(0,4).map((slot) => (
                        <Button
                          key={slot}
                          variant="outline"
                          className="w-full justify-start"
                          onClick={() => {
                            try {
                              setQuickInitialDate(new Date((displayDate || '') + 'T00:00:00'));
                              setQuickInitialTime(slot);
                            } catch (e) {
                              setQuickInitialDate(new Date());
                              setQuickInitialTime(slot);
                            }
                            setShowCreateModal(true);
                          }}
                        >
                          <Clock className="mr-2 h-4 w-4" />
                          {slot}
                        </Button>
                      ))}
                    </div>
                  );
                })()}
              </CardContent>
            </Card>

            {/* Recent Clients (last 5) */}
            <Card className="space-y-1 shadow-md sm:shadow-none">
              <CardHeader className="pb-1">
                <CardTitle className="text-lg">{t('recent_clients') || 'Recent Clients'}</CardTitle>
              </CardHeader>
              <CardContent>
                {recentLoading && recentClients.length === 0 ? (
                  <div className="space-y-2">
                    {[...Array(3)].map((_, i) => (
                      <Skeleton key={i} className="h-10 w-full" />
                    ))}
                  </div>
                ) : recentClients.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-2 text-center">
                    <div className="mb-2 mx-auto max-w-[120px] sm:max-w-[140px] md:max-w-[160px] lg:max-w-[200px]">
                      <img src={theme === 'dark' ? '/assets/no-clients-dark.svg' : '/assets/no-clients.svg'} alt={t('no_recent_clients') || 'No clients'} className="w-full h-auto object-contain" />
                    </div>
                    <div className="text-sm font-medium">{t('recent_clients.empty.title') || 'No clients registered yet.'}</div>
                    <p className="text-xs text-muted-foreground mt-1 max-w-xs">{t('recent_clients.empty.description') || 'New clients will appear here automatically.'}</p>
                    <div className="mt-2">
                      <Button variant="link" size="sm" onClick={() => setShowClientModal(true)}>{t('create_clients') || 'Crear Clientes'}</Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {recentClients.map((c) => (
                      <div key={c.id} className="flex items-center gap-3 p-2 rounded hover:bg-muted/30 cursor-pointer" onClick={() => navigate(`/clients?selected=${c.id}`)}>
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${getAvatarColorClasses(c.client_name)}`}>
                          <span className="text-xs font-bold">{getInitials(c.client_name)}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate">{c.client_name}</div>
                          <div className="text-xs text-muted-foreground truncate">
                            {c.client_phone_number ? formatPhoneNumber(c.client_phone_number) : null}
                          </div>
                          {c.client_email ? (
                            <div className="text-xs text-muted-foreground truncate">{c.client_email}</div>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Create Appointment Modal */}
      <AlertDialog open={showStatusChangeModal} onOpenChange={setShowStatusChangeModal}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('confirm_status_change') || 'Confirmar cambio de estado'}</AlertDialogTitle>
            <AlertDialogDescription>
              {appointmentToChangeStatus && (
                language === 'es' ?
                  `¿Estás seguro de que quieres cambiar el estado de esta cita de ${t((appointmentToChangeStatus.appointment.status || '').toLowerCase())} a ${t(appointmentToChangeStatus.newStatus.toLowerCase())}?` :
                language === 'fr' ?
                  `Êtes-vous sûr de vouloir changer le statut de ce rendez-vous de ${t((appointmentToChangeStatus.appointment.status || '').toLowerCase())} à ${t(appointmentToChangeStatus.newStatus.toLowerCase())} ?` :
                  `Are you sure you want to change the status of this appointment from ${t((appointmentToChangeStatus.appointment.status || '').toLowerCase())} to ${t(appointmentToChangeStatus.newStatus.toLowerCase())}?`
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { setAppointmentToChangeStatus(null); }}>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={executeStatusChange}>{t('confirm')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CreateAppointmentModal
        open={showCreateModal}
        onOpenChange={(open) => {
          setShowCreateModal(open);
          if (!open) {
            setEditingAppointment(null);
            setQuickInitialDate(undefined);
            setQuickInitialTime(undefined);
          }
        }}
        onSuccess={() => { handleAppointmentCreated(); setEditingAppointment(null); setQuickInitialDate(undefined); setQuickInitialTime(undefined); }}
        initialDate={quickInitialDate}
        initialTime={quickInitialTime}
        editingAppointment={editingAppointment}
      />
      <ClientModal
        open={showClientModal}
        onOpenChange={(open) => setShowClientModal(open)}
        onSuccess={(created) => {
          setShowClientModal(false);
          try {
            if (created) {
              queryClient.setQueryData(['recentClients', businessInfo?.id], (old: any[] | undefined) => {
                const existing = Array.isArray(old) ? old : [];
                const newItem = {
                  id: created.id ?? created.client_id ?? null,
                  client_name: created.client_name ?? created.client_name ?? created.name ?? created.clientName ?? '',
                  client_phone_number: created.client_phone_number ?? created.client_phone ?? created.phone_number ?? '',
                  client_email: created.client_email ?? created.email ?? '' ,
                  registration_date: created.registration_date ?? new Date().toISOString(),
                } as any;

                const exists = existing.some((x: any) => (newItem.id && x.id === newItem.id) || (newItem.client_phone_number && x.client_phone_number === newItem.client_phone_number) || (newItem.client_email && x.client_email === newItem.client_email));
                if (exists) {
                  // ensure latest canonical data is fetched
                  queryClient.invalidateQueries({ queryKey: ['recentClients', businessInfo?.id] });
                  queryClient.invalidateQueries({ queryKey: ['clients', businessInfo?.id] });
                  queryClient.invalidateQueries({ queryKey: ['newClientsLast7', businessInfo?.id] });
                  return existing;
                }

                return [newItem, ...existing].slice(0, 5);
              });
            } else {
              queryClient.invalidateQueries({ queryKey: ['recentClients', businessInfo?.id] });
              queryClient.invalidateQueries({ queryKey: ['newClientsLast7', businessInfo?.id] });
            }

            queryClient.invalidateQueries({ queryKey: ['clients', businessInfo?.id] });
            queryClient.invalidateQueries({ queryKey: ['newClientsLast7', businessInfo?.id] });
          } catch (e) {
            console.debug('QueryClient invalidate error', e);
          }
        }}
      />
      {/* Floating action button for mobile: create appointment */}
      <div className="sm:hidden fixed bottom-4 right-4 z-50">
        <Button
          aria-label={t('create_appointment')}
          onClick={() => setShowCreateModal(true)}
          className="w-14 h-14 p-0 rounded-full flex items-center justify-center shadow-lg gradient-primary text-primary-foreground"
        >
          <Plus className="h-6 w-6" />
        </Button>
      </div>
    </AppLayout>
  );
}
