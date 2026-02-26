import { useState, useEffect, useMemo, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Filter, Download, Edit2, Trash2, Calendar as CalendarIcon, MoreHorizontal, RotateCcw, Clock, CheckCircle, Check, FileText, X } from 'lucide-react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { format, isSameDay } from 'date-fns';
import { es, enUS, fr } from 'date-fns/locale';
import { DateRange } from "react-day-picker";
import { cn, formatPhoneNumber, getAvatarColorClasses, APPOINTMENTS_GRID_COLUMNS } from "@/lib/utils";
import { useApp, useTranslation } from '@/contexts/AppContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Calendar } from "@/components/ui/calendar";
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent } from '@/components/ui/card';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { appointmentsApi } from '@/lib/api';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { CreateAppointmentModal } from '@/components/appointments/CreateAppointmentModal';
import { AppointmentDetailModal } from '@/components/appointments/AppointmentDetailModal';
import { DeleteAppointmentModal } from '@/components/appointments/DeleteAppointmentModal';
import { ExportModal } from '@/components/shared/ExportModal';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';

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

const STATUS_OPTIONS = ['Scheduled', 'Confirmed', 'Completed', 'Cancelled'];

export default function AppointmentsPage() {
  const { user, businessInfo, language, theme } = useApp();
  const t = useTranslation();
  const [isLoading, setIsLoading] = useState(true);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [goToPage, setGoToPage] = useState('');

  const handleGoToPage = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const pageNum = parseInt(goToPage);
      if (!isNaN(pageNum) && pageNum >= 1 && pageNum <= totalPages) {
        setCurrentPage(pageNum);
        setGoToPage('');
      }
    }
  };

  const getPaginationItems = () => {
    const items: (number | string)[] = [];
    const maxVisible = 7;

    if (totalPages <= maxVisible) {
      for (let i = 1; i <= totalPages; i++) items.push(i);
    } else {
      items.push(1);
      if (currentPage > 3) items.push('...');
      const start = Math.max(2, currentPage - 1);
      const end = Math.min(totalPages - 1, currentPage + 1);
      for (let i = start; i <= end; i++) {
        if (i > 1 && i < totalPages) items.push(i);
      }
      if (currentPage < totalPages - 2) items.push('...');
      items.push(totalPages);
    }
    return Array.from(new Set(items));
  };
  const [statusFilters, setStatusFilters] = useState<string[]>(['Scheduled', 'Confirmed']);
  const [date, setDate] = useState<DateRange | undefined>(undefined);
  
  const [now, setNow] = useState<Date>(new Date());
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 40;
  // Responsive grid columns: reduce notes column min to 20px when viewport <= 815px
  const [gridCols, setGridCols] = useState<string>(APPOINTMENTS_GRID_COLUMNS);

  useEffect(() => {
    const smallVariant = APPOINTMENTS_GRID_COLUMNS.replace('minmax(60px, 1fr)', 'minmax(20px, 1fr)');
    function updateGrid() {
      setGridCols(window.innerWidth <= 815 ? smallVariant : APPOINTMENTS_GRID_COLUMNS);
    }
    updateGrid();
    window.addEventListener('resize', updateGrid);
    return () => window.removeEventListener('resize', updateGrid);
  }, []);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState<Appointment | null>(null);
  const [appointmentToDelete, setAppointmentToDelete] = useState<Appointment | null>(null);
  const [showStatusChangeModal, setShowStatusChangeModal] = useState(false);
  const [appointmentToChangeStatus, setAppointmentToChangeStatus] = useState<{ appointment: Appointment, newStatus: string } | null>(null);


  const dateLocale = language === 'es' ? es : language === 'fr' ? fr : enUS;

  // Measure date selector trigger width to decide compact formatting
  const dateButtonRef = useRef<HTMLButtonElement | null>(null);
  const [dateBtnWidth, setDateBtnWidth] = useState<number | null>(null);

  useEffect(() => {
    const measure = () => {
      const w = dateButtonRef.current?.clientWidth ?? 0;
      setDateBtnWidth(w || null);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  useEffect(() => {
    fetchAppointments();
  }, []);

  // keep "now" updated to allow "Ahora" indicator to follow current time
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  const fetchAppointments = async () => {
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('appointments')
        .select('*')
        .order('start_appt_iso_date', { ascending: false });

      if (error) {
        console.error('Supabase appointments error:', error);
        toast.error(t('error'));
        return;
      }

      const rows: any[] = data || [];

      // Fetch client details for rows that lack client_name or client_phone
      const clientIds = Array.from(new Set(rows.map(r => r.client_id).filter(Boolean)));
      let clientsById: Record<string, any> = {};
      if (clientIds.length > 0) {
        const { data: clientsData } = await supabase
          .from('client')
          .select('id, client_name, client_phone_number, client_email')
          .in('id', clientIds as any[]);
        (clientsData || []).forEach((c: any) => {
          clientsById[c.id] = c;
        });
      }

      const mapped = rows.map((r) => ({
        id: r.id,
        client_id: r.client_id,
        client_name: r.client_name || clientsById[r.client_id]?.client_name || '',
        client_phone: r.client_phone || clientsById[r.client_id]?.client_phone_number || '',
        start_appt_iso_date: r.start_appt_iso_date,
        end_appt_iso_date: r.end_appt_iso_date,
        appt_date: r.appt_date,
        appt_hour: r.appt_hour,
        appt_day_week: r.appt_day_week,
        status: r.status,
        notes: r.notes || '',
        event_id_gcal: r.event_id_gcal,
        appt_duration: r.appt_duration || 30,
      }));

      setAppointments(mapped as any);
    } catch (error) {
      console.error('Error fetching appointments:', error);
      toast.error(t('error'));
    } finally {
      setIsLoading(false);
    }
  };

  const filteredAppointments = useMemo(() => {
    return appointments.filter((appt) => {
      // Search filter - match by first name or last name initials only
      const searchLower = searchQuery.toLowerCase();
      const nameParts = appt.client_name.toLowerCase().split(' ');
      const matchesSearch =
        nameParts.some((part) => part.startsWith(searchLower)) ||
        appt.client_phone.includes(searchQuery);

      // Status filter
      const matchesStatus = statusFilters.length === 0 || statusFilters.includes(appt.status);

      // Date filter
      let matchesDate = true;
      if (date?.from || date?.to) {
        const apptDate = new Date(appt.appt_date);
        apptDate.setHours(0, 0, 0, 0);
        if (date.from) {
          const fromDate = new Date(date.from);
          fromDate.setHours(0, 0, 0, 0);
          matchesDate = apptDate >= fromDate;
        }
        if (date.to && matchesDate) {
          const toDate = new Date(date.to);
          toDate.setHours(23, 59, 59, 999);
          matchesDate = apptDate <= toDate;
        }
      }

      return matchesSearch && matchesStatus && matchesDate;
    });
  }, [appointments, searchQuery, statusFilters, date]);

  // Counts per status for filter buttons
  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    STATUS_OPTIONS.forEach((s) => {
      counts[s] = appointments.filter((a) => a.status === s).length;
    });
    return counts;
  }, [appointments]);

  // Next upcoming appointment today
  const nextAppointmentId = useMemo(() => {
    const upcoming = appointments
      .map((a) => ({ ...a, _start: new Date(a.start_appt_iso_date) }))
      .filter((a) => a._start > now && isSameDay(a._start, now))
      .sort((a, b) => a._start.getTime() - b._start.getTime());
    return upcoming.length > 0 ? upcoming[0].id : null;
  }, [appointments, now]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, statusFilters, date]);

  

  const totalPages = Math.max(1, Math.ceil(filteredAppointments.length / itemsPerPage));
  const paginatedAppointments = filteredAppointments.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const hasActiveFilters = searchQuery || statusFilters.length !== 2 || date;

  const queryClient = useQueryClient();

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilters(['Scheduled', 'Confirmed']);
    setDate(undefined);
  };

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

  const handleStatusChange = (appointment: Appointment, newStatus: string) => {
    setAppointmentToChangeStatus({ appointment, newStatus });
    setShowStatusChangeModal(true);
  };

  const executeStatusChange = async () => {
    if (!appointmentToChangeStatus) return;

    const { appointment, newStatus } = appointmentToChangeStatus;

    try {
      // Get day of week
      const selectedDate = new Date(appointment.appt_date + 'T00:00:00');
      const dayName = format(selectedDate, 'EEEE', { locale: language === 'es' ? es : language === 'fr' ? fr : enUS });

      const response = await appointmentsApi.updateAppointment(
        user?.id || 'uuid',
        user?.full_name || 'Juan Pérez',
        user?.role || 'admin',
        businessInfo?.id || '...',
        businessInfo?.business_name || '...',
        appointment.client_id,
        appointment.client_name,
        appointment.id,
        appointment.appt_date,
        appointment.appt_hour,
        appointment.appt_duration?.toString() || '30',
        newStatus.toLowerCase(),
        appointment.notes || '',
        dayName
      );

      if (response.success && response.data?.action === 'completed' && response.data?.success === true) {
        // Update local state
        setAppointments((prev) =>
          prev.map((a) => (a.id === appointment.id ? { ...a, status: newStatus as any } : a))
        );
        
        const successMessage = language === 'es' 
          ? `Estado cambiado a ${t(newStatus.toLowerCase())}`
          : language === 'fr'
          ? `Statut changé à ${t(newStatus.toLowerCase())}`
          : `Status changed to ${t(newStatus.toLowerCase())}`;
        
        toast.success(successMessage, {
          duration: 3000,
          // Green checkmark icon as requested
          icon: <CheckCircle className="h-5 w-5 text-green-600" />,
        });
        
        setShowStatusChangeModal(false);
        setAppointmentToChangeStatus(null);
        try {
          queryClient.invalidateQueries({ queryKey: ['appointments'] });
          queryClient.invalidateQueries({ queryKey: ['recentClients'] });
        } catch (e) {
          console.debug('QueryClient invalidate error', e);
        }
      } else {
        toast.error(response.error || 'Error updating appointment status: Invalid response');
      }
    } catch (error) {
      console.error('Error changing status:', error);
      toast.error(t('error'));
    }
  };

  const handleDelete = async (appointment: Appointment) => {
    if (user?.role !== 'admin') return;
    setAppointmentToDelete(appointment);
    setShowDeleteModal(true);
  };

  const confirmDeleteAppointment = async () => {
    const appointment = appointmentToDelete;
    if (!appointment) return;

    try {
      const response = await appointmentsApi.deleteAppointment(
        user?.id || 'uuid',
        user?.full_name || 'Juan Pérez',
        user?.role || 'admin',
        businessInfo?.id || '...',
        businessInfo?.business_name || '...',
        appointment.client_id,
        appointment.client_name,
        appointment.id
      );

      if (response.success && response.data?.action === 'completed' && response.data?.success === true) {
        setAppointments((prev) => prev.filter((a) => a.id !== appointment.id));
        toast.success(
          <div className="flex items-center gap-2">
            <CheckCircle className="h-5 w-5 text-green-600" />
            <span>{t('appointment_deleted') || 'Cita eliminada exitosamente'}</span>
          </div>
        );
        setAppointmentToDelete(null);
        setShowDeleteModal(false);
        try {
          queryClient.invalidateQueries({ queryKey: ['appointments'] });
          queryClient.invalidateQueries({ queryKey: ['recentClients'] });
        } catch (e) {
          console.debug('QueryClient invalidate error', e);
        }
      } else {
        toast.error(response.error || 'Error deleting appointment: Invalid response');
      }
    } catch (error) {
      console.error('Error deleting appointment:', error);
      toast.error(t('error'));
      fetchAppointments();
    }
  };

  const getExportData = () => {
    const formatDateByLanguage = (dateStr: string) => {
      try {
        if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
          const [year, month, day] = dateStr.split('-').map(Number);

          if (language === 'es') {
            return `${day.toString().padStart(2, '0')} /${month.toString().padStart(2, '0')}/${year} `;
          } else if (language === 'en') {
            return `${month.toString().padStart(2, '0')} /${day.toString().padStart(2, '0')}/${year} `;
          } else if (language === 'fr') {
            return `${day.toString().padStart(2, '0')} /${month.toString().padStart(2, '0')}/${year} `;
          }
        }
        return dateStr;
      } catch {
        return dateStr;
      }
    };

    const getTranslatedLabels = () => {
      const translations = {
        es: {
          client: 'Cliente',
          phone: 'Teléfono',
          date: 'Fecha',
          start_time: 'Hora Inicio',
          end_time: 'Hora Fin',
          status: 'Estado',
          notes: 'Notas'
        },
        en: {
          client: 'Client',
          phone: 'Phone',
          date: 'Date',
          start_time: 'Start Time',
          end_time: 'End Time',
          status: 'Status',
          notes: 'Notes'
        },
        fr: {
          client: 'Client',
          phone: 'Téléphone',
          date: 'Date',
          start_time: 'Heure Début',
          end_time: 'Heure Fin',
          status: 'Statut',
          notes: 'Notes'
        }
      };
      return translations[language];
    };

    const labels = getTranslatedLabels();

    const exportColumns = [
      { key: 'client_name', label: labels.client },
      { key: 'client_phone', label: labels.phone },
      { key: 'appt_date', label: labels.date },
      { key: 'start_time', label: labels.start_time },
      { key: 'end_time', label: labels.end_time },
      { key: 'status', label: labels.status },
      { key: 'notes', label: labels.notes }
    ];

    const statusTranslations = {
      es: { Scheduled: 'Programada', Confirmed: 'Confirmada', Completed: 'Completada', Cancelled: 'Cancelada' },
      en: { Scheduled: 'Scheduled', Confirmed: 'Confirmed', Completed: 'Completed', Cancelled: 'Cancelled' },
      fr: { Scheduled: 'Planifiée', Confirmed: 'Confirmée', Completed: 'Réalisée', Cancelled: 'Annulée' }
    };

    const exportData = filteredAppointments.map(appt => ({
      client_name: appt.client_name,
      client_phone: formatPhoneNumber(appt.client_phone) || '—',
      appt_date: formatDateByLanguage(appt.appt_date),
      start_time: appt.appt_hour || '—',
      end_time: (() => {
        try {
          if (appt.end_appt_iso_date) {
            const endDate = new Date(appt.end_appt_iso_date);
            return format(endDate, 'HH:mm');
          }
          return '—';
        } catch {
          return '—';
        }
      })(),
      status: statusTranslations[language][appt.status as keyof typeof statusTranslations['es']] || appt.status,
      notes: appt.notes || '-'
    }));

    return { data: exportData, columns: exportColumns };
  };

  const handleAppointmentClick = (appointment: Appointment) => {
    setSelectedAppointment(appointment);
    setShowCreateModal(true);
  };

  const formatAppointmentDate = (dateStr: string) => {
    try {
      // If dateStr is in YYYY-MM-DD format, parse it as local date to avoid timezone issues
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        const [year, month, day] = dateStr.split('-').map(Number);
        const date = new Date(year, month - 1, day); // Constructor: year, month (0-11), day
        return format(date, 'PP', { locale: dateLocale });
      }
      return format(new Date(dateStr), 'PP', { locale: dateLocale });
    } catch {
      return dateStr;
    }
  };

  const formatTimeRange = (startIso?: string, endIso?: string, fallbackHour?: string) => {
    try {
      if (startIso && endIso) {
        const s = format(new Date(startIso), 'HH:mm');
        const e = format(new Date(endIso), 'HH:mm');
        return `${s}–${e} `;
      }
      if (startIso) return format(new Date(startIso), 'HH:mm');
      if (fallbackHour) return fallbackHour.slice(0, 5);
      return '';
    } catch {
      return fallbackHour ? fallbackHour.slice(0, 5) : '';
    }
  };

  const getRelativeDate = (dateStr: string) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      const [year, month, day] = dateStr.split('-').map(Number);
      const date = new Date(year, month - 1, day);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);

      if (date.getTime() === today.getTime()) return 'Hoy';
      if (date.getTime() === yesterday.getTime()) return 'Ayer';
      if (date.getTime() === tomorrow.getTime()) return 'Mañana';
    }
    return null;
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <AppLayout showSearch={false} mainClassName="p-0" pageTitle={t('appointments')} pageDescription={t('appointments_description')}>
      {/* Sticky Header Container */}
      <div className="sticky top-0 z-20 bg-background px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14 pt-0 sm:pt-4 pb-2 flex flex-col gap-3">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-center sm:items-center justify-center sm:justify-between gap-2">
          <div className="hidden sm:block">
            <h1 className="text-2xl md:text-3xl font-bold">{t('appointments')}</h1>
            <p className="text-muted-foreground mt-1">{t('appointments_description')}</p>
          </div>
          <div className="flex gap-2 items-center">
            <div className="hidden sm:flex">
              <Button variant="outline" onClick={() => setShowExportModal(true)}>
                <Download className="mr-2 h-4 w-4" />
                {t('export')}
              </Button>
            </div>
            <div className="hidden sm:flex">
              <Button
                onClick={() => {
                  setSelectedAppointment(null);
                  setShowCreateModal(true);
                }}
                className="gradient-primary text-primary-foreground w-full sm:w-auto justify-center"
              >
                <Plus className="h-4 w-4 flex-shrink-0" />
                <span className="ml-2">{t('create_appointment')}</span>
              </Button>
            </div>
          </div>
        </div>

        {/* Filters - Grouped visually */}
        <div className="relative bg-muted/50 rounded-lg border border-border/50 px-3 py-2 space-y-2 max-[395px]:px-2 max-[395px]:py-1">
          <div className="flex flex-row flex-nowrap gap-1 items-start md:items-center overflow-x-auto max-[425px]:gap-2 max-[395px]:gap-1 max-[375px]:gap-1 max-[320px]:gap-0.5 max-[395px]:flex-wrap">
            <div className="relative flex-1 md:flex-1 md:min-w-[210px] md:max-w-[300px] max-w-full min-w-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={t('search_appointments')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 truncate w-full min-w-0 text-sm md:text-sm focus:outline-none focus:ring-0 focus-visible:ring-0"
                />
              </div>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  id="date"
                  variant="outline"
                  ref={dateButtonRef}
                  className={cn("flex-1 md:flex-1 md:min-w-[158px] md:max-w-[300px] min-w-0 overflow-hidden justify-start text-left font-normal text-sm max-[425px]:min-w-[140px] max-[395px]:min-w-[120px] max-[375px]:min-w-[110px] max-[320px]:min-w-[90px]", !date && "text-muted-foreground")}
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {date?.from ? (
                    date.to ? (
                      <span className="truncate">
                        {dateBtnWidth && dateBtnWidth <= 200
                          ? `${format(date.from, 'dd/MM/yy')} - ${format(date.to, 'dd/MM/yy')}`
                          : `${format(date.from, "LLL dd, y")} - ${format(date.to, "LLL dd, y")} `}
                      </span>
                    ) : (
                      <span className="truncate">{dateBtnWidth && dateBtnWidth <= 200 ? format(date.from, 'dd/MM/yy') : format(date.from, "LLL dd, y")}</span>
                    )
                  ) : (
                    <span className="truncate">{t('select_date_range')}</span>
                  )}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  initialFocus
                  mode="range"
                  defaultMonth={date?.from}
                  selected={date}
                  onSelect={setDate}
                  numberOfMonths={2}
                  locale={dateLocale}
                />
              </PopoverContent>
            </Popover>
            {/* Desktop status buttons (shown at widths >= 1079px) */}
            <div className="hidden min-[1079px]:flex flex-wrap gap-1">
              {STATUS_OPTIONS.map((status) => {
                const active = statusFilters.includes(status);
                return (
                  <Button
                    key={status}
                    variant={active ? 'default' : 'outline'}
                    size="default"
                    onClick={() => {
                      setStatusFilters((prev) =>
                        prev.includes(status)
                          ? prev.filter((s) => s !== status)
                          : [...prev, status]
                      );
                    }}
                    className={cn(
                      'transition-all font-semibold',
                      active && 'shadow-md rounded-md',
                      active && getStatusColor(status)
                    )}
                  >
                    {t(status.toLowerCase())} ({statusCounts[status] ?? 0})
                  </Button>
                );
              })}
            </div>

            {/* Mobile filter icon that opens dropdown (shown at widths <= 1078px) */}
            <div className="block min-[1079px]:hidden relative flex-shrink-0">
              <Popover>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <PopoverTrigger asChild>
                      <Button size="icon" variant="outline" aria-label={t('filters') || 'Filtros'}>
                        <Filter className="h-4 w-4" />
                      </Button>
                    </PopoverTrigger>
                  </TooltipTrigger>
                  <TooltipContent>{t('filters') || 'Filtros'}</TooltipContent>
                </Tooltip>

                <PopoverContent className="p-0" align="start">
                  <div className="w-48 bg-background border border-border rounded-md shadow-md max-[908px]:right-2 max-[908px]:left-auto max-[908px]:origin-top-right max-[425px]:w-44 max-[395px]:w-42 max-[375px]:w-40 max-[320px]:w-36">
                    {STATUS_OPTIONS.map((status) => {
                      const active = statusFilters.includes(status);
                      return (
                        <button
                          key={status}
                          onClick={() => {
                            setStatusFilters((prev) =>
                              prev.includes(status)
                                ? prev.filter((s) => s !== status)
                                : [...prev, status]
                            );
                          }}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 hover:bg-muted/30 text-sm max-[425px]:px-2 max-[395px]:px-2 max-[320px]:px-1 max-[320px]:text-xs"
                        >
                          <div className="flex justify-start w-full">
                            <Badge className={cn('capitalize', getStatusColor(status))}>
                              {t(status.toLowerCase())}
                            </Badge>
                          </div>
                          {active && <Check className="h-4 w-4 text-green-500" />}
                        </button>
                      );
                    })}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            {hasActiveFilters && (
            <div className="flex-shrink-0">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="ghost" size="icon" onClick={clearFilters} className="flex-shrink-0">
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t('clear_filters')}</TooltipContent>
              </Tooltip>
            </div>
            )}
          </div>
        </div>

        {/* Desktop header for appointments (hidden at <=795px) */}
        <div className="max-[795px]:hidden block">
            <div className="rounded-lg border border-border bg-card mb-0 shadow-md">
                <div className="grid items-center text-sm font-medium text-muted-foreground px-4 py-2 gap-1" style={{ gridTemplateColumns: gridCols }}>
              <div className="min-w-[90.59px] max-[908px]:min-w-[90.59px]">{t('date')}</div>
              <div className="min-w-[105.69px] max-[908px]:min-w-[105.69px]">{t('time')}</div>
              <div className="min-w-[135.89px] max-[908px]:min-w-[135.89px]">{t('client_name')}</div>
              <div>{t('contact')}</div>
              <div className="max-[908px]:invisible max-[815px]:min-w-[20px]">{t('notes')}</div>
              <div className="text-center -translate-x-2 min-w-[79px] max-[908px]:min-w-[79px]">{t('status')}</div>
                <div className="text-center -translate-x-1 min-w-[38px] max-[908px]:min-w-[38px]"><span className="invisible">{t('actions')}</span></div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="space-y-2 pb-8 mt-1 px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14">
        {/* Appointments List */}
        <div className="space-y-2 md:mt-0">
          {isLoading ? (
            [...Array(8)].map((_, i) => (
              <Card key={i}>
                <CardContent className="p-1 md:p-1">
                  <Skeleton className="h-10 w-full" />
                </CardContent>
              </Card>
            ))
          ) : filteredAppointments.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center">
                <div className="flex flex-col items-center justify-center pt-4 pb-4 sm:pt-6 sm:pb-6 text-center">
                  <div className="mt-2 mb-2 sm:mt-4 sm:mb-4 mx-auto max-w-[140px] sm:max-w-[180px] md:max-w-[220px] lg:max-w-[260px]">
                    <img src={theme === 'dark' ? '/assets/no-appt-dark.svg' : '/assets/no-appt.svg'} alt={t('no_appointments_found') || 'No appointments'} className="h-[150px] sm:h-[179px] w-auto object-top" />
                  </div>
                  <div className="text-sm md:text-base font-medium mt-1 sm:mt-3">{t('appointments.empty.title') || 'No appointments registered yet.'}</div>
                  <p className="text-xs md:text-sm text-muted-foreground mt-1 sm:mt-2 max-w-xs md:max-w-md md:whitespace-nowrap">{t('appointments.empty.description') || 'New appointments will appear here automatically for management.'}</p>
                  <Button variant="link" className="mt-1 sm:mt-3" onClick={() => {
                    setSelectedAppointment(null);
                    setShowCreateModal(true);
                  }}>
                    {t('create_appointment')}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            paginatedAppointments.map((appointment, index) => {
              const apptStart = new Date(appointment.start_appt_iso_date);
              const canEditMenu = appointment.status !== 'Cancelled' && !(appointment.status === 'Completed' && apptStart.getTime() < now.getTime());
              return (
              <Card
                key={appointment.id}
                className={cn('card-hover cursor-pointer group animate-slide-up', appointment.id === nextAppointmentId && 'ring-2 ring-primary/20', (now.getTime() >= new Date(appointment.start_appt_iso_date).getTime() && now.getTime() <= ((appointment.end_appt_iso_date ? new Date(appointment.end_appt_iso_date).getTime() : new Date(appointment.start_appt_iso_date).getTime() + 30 * 60000)) && isSameDay(new Date(appointment.start_appt_iso_date), now)) && 'ring-2 ring-blue-400/40')}
                style={{ animationDelay: `${index * 50} ms` }}
                onClick={(e) => {
                  const apptStart = new Date(appointment.start_appt_iso_date);
                  if (appointment.status === 'Cancelled') return;
                  if (appointment.status === 'Completed' && apptStart.getTime() < now.getTime()) return;
                  handleAppointmentClick(appointment);
                }}
              >
                <CardContent className="p-1 md:p-1">
                  {/* DESKTOP LAYOUT (md+) */}
                  <div className="max-[795px]:hidden grid items-center text-sm px-4 py-1 gap-1" style={{ gridTemplateColumns: gridCols }}>
                    {/* FECHA */}
                    <div className="min-w-[90.59px] max-[908px]:min-w-[90.59px]">
                      {getRelativeDate(appointment.appt_date) && (
                        <div className="text-xs font-semibold text-foreground mb-0">{getRelativeDate(appointment.appt_date)}</div>
                      )}
                      <div className="text-xs text-secondary-foreground leading-tight">{formatAppointmentDate(appointment.appt_date)}</div>
                    </div>

                    {/* HORA */}
                    <div className="min-w-[105.69px] max-[908px]:min-w-[105.69px]">
                      <div className="text-base font-bold leading-tight text-foreground">{formatTimeRange(appointment.start_appt_iso_date, appointment.end_appt_iso_date, appointment.appt_hour)}</div>
                      <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">⏱ {appointment.appt_duration || 30} min</div>
                    </div>

                    {/* CLIENTE con avatar */}
                      <div className="flex items-center gap-2 min-w-[135.89px] max-[908px]:min-w-[135.89px]">
                        <Avatar className="w-8 h-8 max-[375px]:w-7 max-[375px]:h-7 flex-shrink-0">
                          <AvatarFallback className={cn(getAvatarColorClasses(appointment.client_name), 'text-xs font-semibold')}>{getInitials(appointment.client_name)}</AvatarFallback>
                        </Avatar>
                        <div className="font-semibold truncate text-sm max-[375px]:text-xs">{appointment.client_name}</div>
                      </div>

                    {/* CONTACTO */}
                    <div>
                      <div className="text-muted-foreground whitespace-nowrap min-w-max overflow-x-auto">{formatPhoneNumber(appointment.client_phone) || '-'}</div>
                      <div className="text-muted-foreground mt-0.5"></div>
                    </div>

                    {/* NOTAS - keep column space; show full text on desktop, icon on small widths (<=880px) */}
                    <div className="truncate text-muted-foreground min-w-0 max-[815px]:min-w-[20px]">
                      <div className="max-[908px]:hidden">
                          {appointment.notes ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <div className="truncate cursor-help">{appointment.notes}</div>
                              </TooltipTrigger>
                              <TooltipContent side="left">
                                <p className="max-w-xs break-words">{appointment.notes}</p>
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            '-'
                          )}
                      </div>

                      {/* Small icon shown when notes text is hidden (<=908px) - only when notes exist */}
                      {appointment.notes && (
                        <div className="hidden max-[908px]:flex items-center justify-center pl-1 max-[908px]:w-[28px] max-[908px]:min-w-[28px] max-[815px]:w-[36px] max-[815px]:min-w-[36px] max-[815px]:pl-2 flex-shrink-0">
                          <Popover>
                              <PopoverTrigger asChild>
                              <button title={t('notes')} onClick={(e) => { e.stopPropagation(); }} aria-label={t('notes') || 'Notas'} className="p-0 flex items-center justify-center h-4 w-4">
                                <FileText className="h-4 w-4 text-muted-foreground" />
                              </button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-2 relative pr-8" align="start">
                              <PopoverPrimitive.Close asChild>
                                <button onClick={(e) => { e.stopPropagation(); }} className="absolute top-3 right-3 p-1 rounded-full bg-transparent hover:bg-muted/40 transition-colors">
                                  <X className="h-3 w-3 text-muted-foreground" />
                                </button>
                              </PopoverPrimitive.Close>
                              <div className="text-sm max-w-xs break-words">{appointment.notes}</div>
                            </PopoverContent>
                           </Popover>
                        </div>
                      )}

                      {/* Blank at <=908px so column becomes the flexible shrink spring */}
                    </div>

                    {/* ESTADO */}
                    <div className="flex justify-center items-center flex-shrink-0 min-w-[79px] max-[908px]:min-w-[79px]">
                      {(appointment.status === 'Scheduled' || appointment.status === 'Confirmed') ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-1">
                              <Badge className={cn(getStatusColor(appointment.status), 'cursor-pointer')}>
                                {t(appointment.status.toLowerCase())}
                              </Badge>
                              
                            </div>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent>
                            {STATUS_OPTIONS.filter((s) => s !== appointment.status).map((status) => (
                              <DropdownMenuItem
                                key={status}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleStatusChange(appointment, status);
                                }}
                              >
                                <Badge className={cn('mr-2', getStatusColor(status))}>
                                    {t(status.toLowerCase())}
                                  </Badge>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : (
                          <div className="flex items-center gap-1">
                          <Badge className={cn(getStatusColor(appointment.status), 'cursor-pointer')}>
                            {t(appointment.status.toLowerCase())}
                          </Badge>

                        </div>
                      )}
                    </div>

                    {/* ACCIONES - hide for staff when appointment is Cancelled */}
                    {!(user?.role === 'staff' && (appointment.status === 'Cancelled' || (appointment.status === 'Completed' && apptStart.getTime() < now.getTime()))) && (
                      <div className="flex items-center justify-end gap-2 md:gap-3 pr-2 ml-3 flex-shrink-0 min-w-[38px] max-[908px]:min-w-[38px] opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={(e) => e.stopPropagation()}>
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {canEditMenu && (
                              <DropdownMenuItem onClick={(e) => { e.stopPropagation(); setSelectedAppointment(appointment); setShowCreateModal(true); }}>
                                <Edit2 className="mr-2 h-4 w-4" />
                                {t('edit')}
                              </DropdownMenuItem>
                            )}
                            {user?.role === 'admin' && (
                              <DropdownMenuItem className="text-destructive" onClick={(e) => { e.stopPropagation(); handleDelete(appointment); }}>
                                <Trash2 className="mr-2 h-4 w-4" />
                                {t('delete')}
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    )}
                  </div>

                  {/* MOBILE LAYOUT (<=795px) */}
                  <div className="hidden max-[795px]:flex items-center gap-1">
                    {/* Time */}
                    <div className="text-center w-40 flex-none border-r border-border pr-3 max-[375px]:w-32 max-[320px]:w-28 max-[320px]:pr-2">
                      <div className="text-base font-bold leading-tight">
                        {formatTimeRange(appointment.start_appt_iso_date, appointment.end_appt_iso_date, appointment.appt_hour)}
                      </div>
                      <div className="text-[12px] text-secondary-foreground leading-tight whitespace-nowrap truncate">
                        {formatAppointmentDate(appointment.appt_date)}
                      </div>
                      <div className="text-[11px] text-muted-foreground leading-tight mt-0.5">
                        30 min
                      </div>
                    </div>

                    {/* Client Info + Status (status shown below contact on mobile) */}
                    <div className="flex-1 min-w-0 ml-3 flex flex-col">
                      <div className="flex items-center gap-2">
                        <div>
                          <div className="font-semibold truncate text-sm leading-tight">{appointment.client_name}</div>
                          <div className="text-[12px] text-secondary-foreground leading-tight whitespace-nowrap overflow-x-auto min-w-max mt-0.5">{formatPhoneNumber(appointment.client_phone)}</div>
                        </div>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        {(appointment.status === 'Scheduled' || appointment.status === 'Confirmed') ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                              <div className="flex items-center gap-1">
                                <Badge className={cn(getStatusColor(appointment.status), 'cursor-pointer text-xs px-2 py-0.5')}>
                                  {t(appointment.status.toLowerCase())}
                                </Badge>
                              </div>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent>
                              {STATUS_OPTIONS.filter((s) => s !== appointment.status).map((status) => (
                                <DropdownMenuItem
                                  key={status}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStatusChange(appointment, status);
                                  }}
                                >
                                  <Badge className={cn('mr-2', getStatusColor(status))}>
                                    {t(status.toLowerCase())}
                                  </Badge>
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : (
                          <Badge className={`text-xs px-2 py-0.5 ${getStatusColor(appointment.status)}`}>
                            {t(appointment.status.toLowerCase())}
                          </Badge>
                        )}
                      </div>
                    </div>

                    {/* notes icon (mobile) and mobile menu */}
                    <div className="flex items-center gap-2 ml-auto">
                      {/* Notes icon shown in mobile to the left of status chips */}
                      {appointment.notes && (
                        <div className="hidden max-[795px]:flex items-center justify-center">
                          <Popover>
                              <PopoverTrigger asChild>
                              <button title={t('notes')} onClick={(e) => { e.stopPropagation(); }} aria-label={t('notes') || 'Notas'} className="p-0 flex items-center justify-center h-6 w-6">
                                <FileText className="h-4 w-4 text-muted-foreground" />
                              </button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-2 relative pr-8" align="start">
                              <PopoverPrimitive.Close asChild>
                                <button onClick={(e) => { e.stopPropagation(); }} className="absolute top-3 right-3 p-1 rounded-full bg-transparent hover:bg-muted/40 transition-colors">
                                  <X className="h-3 w-3 text-muted-foreground" />
                                </button>
                              </PopoverPrimitive.Close>
                              <div className="text-sm max-w-xs break-words">{appointment.notes}</div>
                            </PopoverContent>
                          </Popover>
                        </div>
                      )}
                      {/* status moved below contact info */}
                      {/* Mobile menu - hide for staff when appointment is Cancelled */}
                      {!(user?.role === 'staff' && (appointment.status === 'Cancelled' || (appointment.status === 'Completed' && apptStart.getTime() < now.getTime()))) && (
                        <div onClick={(e) => e.stopPropagation()}>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {canEditMenu && (
                                  <DropdownMenuItem onClick={() => {
                                    setSelectedAppointment(appointment);
                                    setShowCreateModal(true);
                                  }}>
                                    <Edit2 className="mr-2 h-4 w-4" />
                                    Editar
                                  </DropdownMenuItem>
                                )}
                              {user?.role === 'admin' && (
                                <DropdownMenuItem
                                  className="text-destructive"
                                  onClick={() => handleDelete(appointment)}
                                >
                                  <Trash2 className="mr-2 h-4 w-4" />
                                  Eliminar
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })
          )}
        </div>


        {/* Pagination */}
        {filteredAppointments.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14 py-4 mt-6 border-t border-border/10">
            <div className="text-sm text-muted-foreground order-2 sm:order-1">
              {t('showing')} {((currentPage - 1) * itemsPerPage) + 1}–{Math.min(currentPage * itemsPerPage, filteredAppointments.length)} {t('of')} {filteredAppointments.length} {t('appointments')}
            </div>
            {totalPages > 1 && (
              <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6 order-1 sm:order-2">
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="h-9 w-9 p-0"
                  >
                    ←
                  </Button>
                  {getPaginationItems().map((item, index) => (
                    typeof item === 'number' ? (
                      <Button
                        key={index}
                        variant={currentPage === item ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setCurrentPage(item)}
                        className="h-9 w-9 p-0 hidden sm:inline-flex"
                      >
                        {item}
                      </Button>
                    ) : (
                      <span key={index} className="h-9 w-9 flex items-center justify-center text-muted-foreground select-none hidden sm:flex">
                        ...
                      </span>
                    )
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="h-9 w-9 p-0"
                  >
                    →
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground whitespace-nowrap">
                    {language === 'es' ? 'Ir a la página:' : language === 'fr' ? 'Aller à la page:' : 'Go to page:'}
                  </span>
                  <Input
                    type="number"
                    min={1}
                    max={totalPages}
                    value={goToPage}
                    onChange={(e) => setGoToPage(e.target.value)}
                    onKeyDown={handleGoToPage}
                    className="h-8 w-16"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      <CreateAppointmentModal
        open={showCreateModal}
        onOpenChange={setShowCreateModal}
        editingAppointment={selectedAppointment}
        onSuccess={() => {
          setShowCreateModal(false);
          fetchAppointments();
          try {
            queryClient.invalidateQueries({ queryKey: ['appointments'] });
            queryClient.invalidateQueries({ queryKey: ['recentClients'] });
          } catch (e) {
            console.debug('QueryClient invalidate error', e);
          }
          try { window.dispatchEvent(new CustomEvent('neat:dataChanged')); } catch (e) { console.debug('dispatch error', e); }
        }}
      />
      <AppointmentDetailModal
        open={showDetailModal}
        onOpenChange={setShowDetailModal}
        appointment={selectedAppointment}
        onSuccess={() => {
          setShowDetailModal(false);
          fetchAppointments();
          try {
            queryClient.invalidateQueries({ queryKey: ['appointments'] });
            queryClient.invalidateQueries({ queryKey: ['recentClients'] });
          } catch (e) {
            console.debug('QueryClient invalidate error', e);
          }
          try { window.dispatchEvent(new CustomEvent('neat:dataChanged')); } catch (e) { console.debug('dispatch error', e); }
        }}
      />
      <DeleteAppointmentModal
        open={showDeleteModal}
        onOpenChange={setShowDeleteModal}
        appointment={appointmentToDelete}
        onConfirm={confirmDeleteAppointment}
      />
      <ExportModal
        open={showExportModal}
        onOpenChange={setShowExportModal}
        type="appointments"
        data={getExportData().data}
        columns={getExportData().columns}
        language={language}
      />
      <AlertDialog open={showStatusChangeModal} onOpenChange={setShowStatusChangeModal}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('confirm_status_change') || 'Confirmar cambio de estado'}</AlertDialogTitle>
            <AlertDialogDescription>
              {appointmentToChangeStatus && (
                language === 'es' ? 
                  `¿Estás seguro de que quieres cambiar el estado de esta cita de ${t(appointmentToChangeStatus.appointment.status.toLowerCase())} a ${t(appointmentToChangeStatus.newStatus.toLowerCase())}?` :
                language === 'fr' ?
                  `Êtes-vous sûr de vouloir changer le statut de ce rendez-vous de ${t(appointmentToChangeStatus.appointment.status.toLowerCase())} à ${t(appointmentToChangeStatus.newStatus.toLowerCase())} ?` :
                  `Are you sure you want to change the status of this appointment from ${t(appointmentToChangeStatus.appointment.status.toLowerCase())} to ${t(appointmentToChangeStatus.newStatus.toLowerCase())}?`
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setAppointmentToChangeStatus(null)}>{t('cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={executeStatusChange}>{t('confirm')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
      <div className="sm:hidden fixed bottom-4 right-20 z-50">
        <Button
          aria-label={t('export')}
          onClick={() => setShowExportModal(true)}
          className="w-10 h-10 p-0 rounded-full flex items-center justify-center shadow-sm bg-card text-muted-foreground border border-border"
        >
          <Download className="h-4 w-4" />
        </Button>
      </div>
    </AppLayout >
  );
}
