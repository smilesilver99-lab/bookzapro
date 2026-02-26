import { useState, useRef } from 'react';
import { Plus, ChevronLeft, ChevronRight, X, Clock, Coffee, Phone, Mail, Calendar as CalendarIcon, FileText, Edit2, Trash2, ChevronDown, Check, CheckCircle, Filter } from 'lucide-react';
import { format, startOfWeek, endOfWeek, eachDayOfInterval, startOfMonth, endOfMonth, eachMonthOfInterval } from 'date-fns';
import { es, enUS, fr } from 'date-fns/locale';
import { cn, formatPhoneNumber } from '@/lib/utils';
import { useQueryClient } from '@tanstack/react-query';
import { useApp, useTranslation } from '@/contexts/AppContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import {
    ToggleGroup,
    ToggleGroupItem,
} from '@/components/ui/toggle-group';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { CreateAppointmentModal } from '@/components/appointments/CreateAppointmentModal';
import { DeleteAppointmentModal } from '@/components/appointments/DeleteAppointmentModal';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover';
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
import { appointmentsApi } from '@/lib/api';

interface CalendarAppointment {
    id: string;
    client_id: string;
    client_name: string;
    client_phone_number?: string;
    client_email?: string;
    notes?: string;
    start_time: string;
    end_time: string;
    status: 'Scheduled' | 'Confirmed' | 'Completed' | 'Cancelled';
    appt_date: string;
    duration: number;
}

export default function CalendarPage() {
    const { user, businessInfo, language } = useApp();
    const t = useTranslation();
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [currentDate, setCurrentDate] = useState<Date>(new Date());
    const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('week');
    const [statusFilters, setStatusFilters] = useState<string[]>(['Scheduled', 'Confirmed']);
    const [selectedAppointment, setSelectedAppointment] = useState<CalendarAppointment | null>(null);
    const [miniCalendarDate, setMiniCalendarDate] = useState<Date>(new Date());
    const [appointments, setAppointments] = useState<CalendarAppointment[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [now, setNow] = useState(new Date());
    const [showStatusChangeModal, setShowStatusChangeModal] = useState(false);
    const [appointmentToChangeStatus, setAppointmentToChangeStatus] = useState<{ appointment: CalendarAppointment; newStatus: string } | null>(null);
    const [showEditModal, setShowEditModal] = useState(false);
    const [showDetailsModal, setShowDetailsModal] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [appointmentToDelete, setAppointmentToDelete] = useState<CalendarAppointment | null>(null);
    const queryClient = useQueryClient();

    // State for pre-filling Create Appointment Modal
    const [initialApptDate, setInitialApptDate] = useState<Date | undefined>(undefined);
    const [initialApptTime, setInitialApptTime] = useState<string>('');
    const [initialApptDuration, setInitialApptDuration] = useState<string>('30');
    const [openedFromCal, setOpenedFromCal] = useState(false);

    useEffect(() => {
        const interval = setInterval(() => setNow(new Date()), 1000);
        return () => clearInterval(interval);
    }, []);

    const dateLocale = language === 'es' ? es : language === 'fr' ? fr : enUS;
    const STATUS_OPTIONS = ['Scheduled', 'Confirmed', 'Completed', 'Cancelled'];

    useEffect(() => {
        fetchAppointments();
    }, [businessInfo]);

    const fetchAppointments = async () => {
        setIsLoading(true);
        try {
            // Fetch appointments with client data in a single query
            const { data, error } = await supabase
                .from('appointments')
                .select(`
                    id,
                    client_id,
                    appt_date,
                    appt_hour,
                    appt_duration,
                    status,
                    notes,
                    client:client_id (
                        client_name,
                        client_phone_number,
                        client_email
                    )
                `)
                .order('appt_date', { ascending: true });

            if (error) {
                console.error('Supabase error:', error);
                toast.error(t('error'));
                setIsLoading(false);
                return;
            }

            // Process the data without making additional queries
            if (data && data.length > 0) {
                const appointmentsWithClients = data.map((apt: any) => {
                    const clientData = apt.client;
                    
                    // Calculate end time
                    const [hours, minutes] = apt.appt_hour.split(':').map((t: string) => parseInt(t));
                    const startDate = new Date();
                    startDate.setHours(hours, minutes, 0, 0);
                    const endDate = new Date(startDate.getTime() + (apt.appt_duration || 30) * 60000);

                    const startTimeStr = format(startDate, 'HH:mm');
                    const endTimeStr = format(endDate, 'HH:mm');

                    return {
                        id: apt.id,
                        client_id: apt.client_id,
                        client_name: clientData?.client_name || 'Unknown',
                        client_phone_number: clientData?.client_phone_number,
                        client_email: clientData?.client_email,
                        notes: apt.notes,
                        start_time: startTimeStr,
                        end_time: endTimeStr,
                        status: apt.status,
                        appt_date: apt.appt_date,
                        duration: Number(apt.appt_duration || 30),
                    };
                });
                setAppointments(appointmentsWithClients);
                return appointmentsWithClients;
            }
        } catch (error) {
            console.error('Error fetching appointments:', error);
            toast.error(t('error'));
        } finally {
            setIsLoading(false);
        }
        return [];
    };

    const handleStatusChange = (appointment: CalendarAppointment, newStatus: string) => {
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
                appointment.start_time,
                appointment.duration.toString(),
                newStatus.toLowerCase(),
                '',
                dayName
            );

            if (response.success && response.data?.action === 'completed' && response.data?.success === true) {
                // Update local state
                setAppointments((prev) =>
                    prev.map((a) => (a.id === appointment.id ? { ...a, status: newStatus as any } : a))
                );
                setSelectedAppointment((prev) => 
                    prev?.id === appointment.id ? { ...prev, status: newStatus as any } : prev
                );
                toast.success(
                    <div className="flex items-center gap-2">
                            <CheckCircle className="h-5 w-5 text-green-600" />
                        <span>{`${t('status')} ${t('changed')} ${t(newStatus.toLowerCase())}`}</span>
                    </div>
                );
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

    const getTimeColor = (status: string) => {
        switch (status) {
            case 'Confirmed':
                return 'bg-green-500';
            case 'Scheduled':
                return 'bg-blue-500';
            case 'Completed':
                return 'bg-slate-500';
            case 'Cancelled':
                return 'bg-red-500';
            default:
                return 'bg-gray-500';
        }
    };

    const getAppointmentChipClasses = (status: string) => {
        switch (status) {
            case 'Confirmed':
                return 'bg-green-100 text-green-900 border border-green-200 border-l-4 border-l-green-400';
            case 'Scheduled':
                return 'bg-blue-100 text-blue-900 border border-blue-200 border-l-4 border-l-blue-400';
            case 'Completed':
                return 'bg-slate-100 text-slate-900 border border-slate-200 border-l-4 border-l-slate-400';
            case 'Cancelled':
                return 'bg-red-100 text-red-900 border border-red-200 border-l-4 border-l-red-400';
            default:
                return 'bg-gray-100 text-gray-900 border border-gray-200 border-l-4 border-l-gray-400';
        }
    };

    const handlePreviousDate = () => {
        const newDate = new Date(currentDate);
        if (viewMode === 'day') {
            newDate.setDate(newDate.getDate() - 1);
        } else if (viewMode === 'week') {
            newDate.setDate(newDate.getDate() - 7);
        } else {
            newDate.setMonth(newDate.getMonth() - 1);
        }
        setCurrentDate(newDate);
        setMiniCalendarDate(newDate);
    };

    const handleNextDate = () => {
        const newDate = new Date(currentDate);
        if (viewMode === 'day') {
            newDate.setDate(newDate.getDate() + 1);
        } else if (viewMode === 'week') {
            newDate.setDate(newDate.getDate() + 7);
        } else {
            newDate.setMonth(newDate.getMonth() + 1);
        }
        setCurrentDate(newDate);
        setMiniCalendarDate(newDate);
    };

    const handleToday = () => {
        setCurrentDate(new Date());
        setMiniCalendarDate(new Date());
    };

    const handleMiniCalendarDate = (date: Date | undefined) => {
        if (date) {
            setCurrentDate(date);
            setMiniCalendarDate(date);
        }
    };

    const formatMobileMonthLabel = (date: Date) => {
        const year = date.getFullYear();
        const nowYear = new Date().getFullYear();
        const label = year === nowYear ? format(date, 'MMMM', { locale: dateLocale }) : format(date, 'MMMM yyyy', { locale: dateLocale });
        return label.charAt(0).toUpperCase() + label.slice(1);
    };

    

    // Ref for details modal content to detect outside clicks
    const detailsModalRef = useRef<HTMLDivElement | null>(null);

    

    

    

    // Close details modal when clicking outside its content
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (!showDetailsModal) return;
            const el = detailsModalRef.current;
            if (!el) return;
            if (e.target && !el.contains(e.target as Node)) {
                setShowDetailsModal(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [showDetailsModal]);

    // Icons for view modes
    const DayIcon = ({ className = 'h-4 w-4' }: { className?: string }) => (
        <svg viewBox="0 0 24 24" fill="none" className={className} xmlns="http://www.w3.org/2000/svg">
            <rect x="4" y="3.5" width="16" height="2.5" rx="1.25" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="4" y="10" width="16" height="2.5" rx="1.25" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="4" y="16.5" width="16" height="2.5" rx="1.25" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );

    const WeekIcon = ({ className = 'h-4 w-4' }: { className?: string }) => (
        <svg viewBox="0 0 24 24" fill="none" className={className} xmlns="http://www.w3.org/2000/svg">
            <rect x="3.5" y="4" width="3.5" height="16" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="10" y="4" width="3.5" height="16" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="16.5" y="4" width="3.5" height="16" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );

    const MonthIcon = ({ className = 'h-4 w-4' }: { className?: string }) => (
        <svg viewBox="0 0 24 24" fill="none" className={className} xmlns="http://www.w3.org/2000/svg">
            <rect x="3" y="4" width="4" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="9.5" y="4" width="4" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="16" y="4" width="4" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="3" y="14" width="4" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="9.5" y="14" width="4" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="16" y="14" width="4" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );

    const getDayViewAppointments = () => {
        return appointments.filter(apt => statusFilters.includes(apt.status));
    };

    const getBusinessScheduleForDay = (date: Date) => {
        if (!businessInfo?.schedules) {
            return null;
        }

        const dayIndex = date.getDay(); // 0 = Sunday, 1 = Monday...
        const dayNamesEn = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const dayNamesEs = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
        const dayNamesEsAccents = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

        // Try multiple key formats to find the schedule
        const keysToTry = [
            dayNamesEn[dayIndex],
            dayNamesEn[dayIndex].toLowerCase(),
            dayNamesEs[dayIndex],
            dayNamesEs[dayIndex].toLowerCase(),
            dayNamesEsAccents[dayIndex],
            dayNamesEsAccents[dayIndex].toLowerCase(),
            format(date, 'EEEE').toLowerCase(),
            format(date, 'EEE').toLowerCase()
        ];

        for (const key of keysToTry) {
            if (businessInfo.schedules[key]) {
                const schedule = businessInfo.schedules[key];
                // If the schedule exists but has empty/null open/close, treating it as closed helps debug
                return schedule;
            }
        }

        return null;
    };

    const isHourClosed = (hour: number, date: Date) => {
        const schedule = getBusinessScheduleForDay(date);
        if (!schedule) {
            // If no schedule found, default to CLOSED for safety (so user sees it's missing config)
            // or OPEN? The user complained shading is NOT appearing (so it looks open).
            // Let's keep it safe: if no schedule, we can't determine, but usually that implies 'closed' or 'default'.
            // In this specific context, returning false (Open) matches previous behavior, 
            // but let's log it.
            return false;
        }

        if (schedule.closed === true) {
            return true;
        }

        // Check if open and close times exist
        if (schedule.open && schedule.close) {
            let openTime = String(schedule.open).trim();
        }
        return false;
    };

    const getOperatingHoursRange = () => {
        if (!businessInfo?.schedules) {
            return { start: 7, end: 18 };
        }

        let minStart = 24;
        let maxEnd = 0;
        let hasOpenDays = false;

        Object.values(businessInfo.schedules).forEach((schedule: any) => {
            if (schedule.closed) return;
            if (!schedule.open || !schedule.close) return;

            hasOpenDays = true;

            // Parse open time
            let openTime = String(schedule.open).trim();
            let openHour = parseInt(openTime.split(':')[0]);
            if (openTime.toLowerCase().includes('pm') && openHour < 12) openHour += 12;
            if (openTime.toLowerCase().includes('am') && openHour === 12) openHour = 0;

            // Parse close time
            let closeTime = String(schedule.close).trim();
            let closeHour = parseInt(closeTime.split(':')[0]);
            if (closeTime.toLowerCase().includes('pm') && closeHour < 12) closeHour += 12;
            if (closeTime.toLowerCase().includes('am') && closeHour === 12) closeHour = 0;

            if (openHour < minStart) minStart = openHour;
            if (closeHour > maxEnd) maxEnd = closeHour;
        });

        if (!hasOpenDays) {
            return { start: 7, end: 18 };
        }

        // Add padding if needed, or simply return the range
        // If maxEnd is e.g. 17 (5pm), we want to show until 17 or 18?
        // User example: "termina a las 8 pm" -> "mostraria hasta las 8 pm"
        // So we assume maxEnd is inclusive for the grid display.
        return { start: minStart, end: maxEnd };
    };

    const getSlotLinesForDay = (date: Date) => {
        if (!businessInfo?.appt_slots) return [];

        const dayIndex = date.getDay();
        const dayNamesEn = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const dayNamesEs = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
        const dayNamesEsAccents = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

        // Try multiple key formats
        const keysToTry = [
            dayNamesEn[dayIndex],
            dayNamesEn[dayIndex].toLowerCase(),
            dayNamesEs[dayIndex],
            dayNamesEs[dayIndex].toLowerCase(),
            dayNamesEsAccents[dayIndex],
            dayNamesEsAccents[dayIndex].toLowerCase()
        ];

        let slotsForDay = null;
        for (const key of keysToTry) {
            if (businessInfo.appt_slots[key]) {
                slotsForDay = businessInfo.appt_slots[key];
                break;
            }
            if (typeof businessInfo.appt_slots === 'string') {
                try {
                    const parsed = JSON.parse(businessInfo.appt_slots);
                    if (parsed[key]) {
                        slotsForDay = parsed[key];
                        break;
                    }
                } catch (e) {
                    // ignore parse error
                }
            }
        }

        if (!slotsForDay) return [];

        const lines = new Set<string>();

        const addTimes = (slotArray: any[]) => {
            if (!Array.isArray(slotArray)) return;
            slotArray.forEach(slot => {
                if (slot.start) lines.add(slot.start);
                if (slot.end) lines.add(slot.end);
            });
        };
        addTimes(slotsForDay.morning);
        addTimes(slotsForDay.afternoon);
        addTimes(slotsForDay.night);

        return Array.from(lines).map(timeStr => {
            const [h, m] = timeStr.split(':').map(Number);
            return { hour: h, minute: m, original: timeStr };
        });
    };

    const getSlotsForDay = (date: Date) => {
        if (!businessInfo?.appt_slots) return [];

        const dayIndex = date.getDay();
        const dayNamesEn = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const dayNamesEs = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
        const dayNamesEsAccents = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

        const keysToTry = [
            dayNamesEn[dayIndex],
            dayNamesEn[dayIndex].toLowerCase(),
            dayNamesEs[dayIndex],
            dayNamesEs[dayIndex].toLowerCase(),
            dayNamesEsAccents[dayIndex],
            dayNamesEsAccents[dayIndex].toLowerCase()
        ];

        let slotsForDay = null;
        for (const key of keysToTry) {
            if (businessInfo.appt_slots[key]) {
                slotsForDay = businessInfo.appt_slots[key];
                break;
            }
            if (typeof businessInfo.appt_slots === 'string') {
                try {
                    const parsed = JSON.parse(businessInfo.appt_slots);
                    if (parsed[key]) {
                        slotsForDay = parsed[key];
                        break;
                    }
                } catch (e) { }
            }
        }

        if (!slotsForDay) return [];

        const allSlots: { start: string, end: string, startMin: number, endMin: number }[] = [];
        const addSlots = (slotArray: any[]) => {
            if (!Array.isArray(slotArray)) return;
            slotArray.forEach(slot => {
                if (slot.start && slot.end) {
                    const startMin = parseTimeToMinutes(slot.start);
                    const endMin = parseTimeToMinutes(slot.end);
                    if (startMin !== null && endMin !== null) {
                        allSlots.push({ start: slot.start, end: slot.end, startMin, endMin });
                    }
                }
            });
        };

        addSlots(slotsForDay.morning);
        addSlots(slotsForDay.afternoon);
        addSlots(slotsForDay.night);

        // --- GAP FILLING LOGIC ---
        // Find gaps > 10 mins between the last slot of a block and (Break Start OR End of Day)
        const schedule = getBusinessScheduleForDay(date);
        if (schedule) {
            allSlots.sort((a, b) => a.startMin - b.startMin);

            // 1. Identification of "Stop Times" (Start of Breaks + Closing Time)
            const stopTimes: number[] = [];

            // Add Breaks
            const breaks = getBreaksForDay(date);
            breaks.forEach(b => stopTimes.push(b.start));

            // Add Close Time
            if (schedule.close) {
                const closeMins = parseTimeToMinutes(schedule.close);
                if (closeMins !== null) stopTimes.push(closeMins);
            }

            stopTimes.sort((a, b) => a - b);

            // 2. For each Stop Time, find the immediately preceding slot and check for gap
            stopTimes.forEach(stopTime => {
                // Find limits
                // We are looking for the slot that ends *closest* to stopTime but <= stopTime
                // And we must ensure no other slot starts in between.

                // Filter slots that end before or at stopTime
                const relevantSlots = allSlots.filter(s => s.endMin <= stopTime);
                // CRITICAL: Sort relevantSlots because new gap slots might have been appended to the end of allSlots,
                // disrupting the chronological order.
                relevantSlots.sort((a, b) => a.endMin - b.endMin);

                if (relevantSlots.length > 0) {
                    const lastSlot = relevantSlots[relevantSlots.length - 1];
                    const gap = stopTime - lastSlot.endMin;

                    if (gap >= 10) {
                        // Check if ANY slot starts inside this gap (which would mean it's not a real gap)
                        const isInterrupted = allSlots.some(s => s.startMin >= lastSlot.endMin && s.startMin < stopTime);

                        if (!isInterrupted) {
                            // Add Gap Slot
                            allSlots.push({
                                start: format(new Date().setHours(0, lastSlot.endMin), 'HH:mm'),
                                end: format(new Date().setHours(0, stopTime), 'HH:mm'),
                                startMin: lastSlot.endMin,
                                endMin: stopTime
                            });
                        }
                    }
                }
            });

            // Re-sort after adding gaps
            allSlots.sort((a, b) => a.startMin - b.startMin);
        }

        return allSlots;
    };

    const calculateAvailableSlots = (baseSlots: { start: string, end: string, startMin: number, endMin: number }[], appointments: CalendarAppointment[]) => {
        const minislots: { start: string, end: string, startMin: number, endMin: number }[] = [];

        baseSlots.forEach(slot => {
            // Start with the full slot as a single chunk
            let chunks = [{ start: slot.startMin, end: slot.endMin }];

            // Iterate through appointments to "punch holes" in the chunks
            appointments.forEach(apt => {
                const [h, m] = apt.start_time.split(':').map(Number);
                const aptStart = h * 60 + m;
                const aptEnd = aptStart + apt.duration;

                const newChunks: { start: number, end: number }[] = [];

                chunks.forEach(chunk => {
                    // Case 1: Appointment consumes the chunk entirely or covers it
                    if (aptStart <= chunk.start && aptEnd >= chunk.end) {
                        return; // Chunk removed
                    }

                    // Case 2: Appointment is completely outside
                    if (aptEnd <= chunk.start || aptStart >= chunk.end) {
                        newChunks.push(chunk);
                        return;
                    }

                    // Case 3: Appointment splits the chunk
                    if (aptStart > chunk.start && aptEnd < chunk.end) {
                        newChunks.push({ start: chunk.start, end: aptStart });
                        newChunks.push({ start: aptEnd, end: chunk.end });
                        return;
                    }

                    // Case 4: Overlap at start
                    if (aptStart <= chunk.start && aptEnd > chunk.start) {
                        newChunks.push({ start: aptEnd, end: chunk.end });
                        return;
                    }

                    // Case 5: Overlap at end
                    if (aptStart < chunk.end && aptEnd >= chunk.end) {
                        newChunks.push({ start: chunk.start, end: aptStart });
                        return;
                    }
                });
                chunks = newChunks;
            });

            // Filter out small chunks and format
            chunks.forEach(chunk => {
                if (chunk.end - chunk.start >= 10) {
                    minislots.push({
                        start: format(new Date().setHours(0, chunk.start), 'HH:mm'),
                        end: format(new Date().setHours(0, chunk.end), 'HH:mm'),
                        startMin: chunk.start,
                        endMin: chunk.end
                    });
                }
            });
        });

        return minislots;
    };

    const handleSlotClick = (date: Date, startTime: string, durationMins: number) => {
        // Check if the slot is in the past
        const slotDateTime = new Date(date);
        const [hours, minutes] = startTime.split(':').map(Number);
        slotDateTime.setHours(hours, minutes, 0, 0);

        if (slotDateTime < now) {
            toast.error('No puedes crear citas en fechas pasadas');
            return;
        }

        setInitialApptDate(date);
        setInitialApptTime(startTime);
        setInitialApptDuration(durationMins.toString());
        setOpenedFromCal(true);
        setShowCreateModal(true);
    };

    const handleCreateModalOpenChange = (open: boolean) => {
        setShowCreateModal(open);
        if (!open) {
            // Reset when closing
            setOpenedFromCal(false);
            setInitialApptTime('');
        }
    };



    // Helper to parse "HH:mm" or "HH:mm AM/PM" to minutes from midnight
    const parseTimeToMinutes = (timeStr: string): number | null => {
        if (!timeStr) return null;
        const normalized = timeStr.trim().toLowerCase();
        let [hours, minutes] = normalized.split(':').map(part => parseInt(part.replace(/[^\d]/g, '')));

        if (isNaN(hours)) return null;
        if (isNaN(minutes)) minutes = 0;

        if (normalized.includes('pm') && hours < 12) hours += 12;
        if (normalized.includes('am') && hours === 12) hours = 0;

        return hours * 60 + minutes;
    };

    const getBreaksForDay = (date: Date) => {
        const schedule = getBusinessScheduleForDay(date);
        const breaks: { start: number, end: number, label: string }[] = [];

        // Don't show breaks if the day is closed
        if (!schedule || schedule.closed) {
            return breaks;
        }

        // Don't show breaks if the day is fully blocked
        if (businessInfo?.blocked_day) {
            let blockedDays = businessInfo.blocked_day;
            if (typeof blockedDays === 'string') {
                try { blockedDays = JSON.parse(blockedDays); } catch (e) { }
            }

            if (Array.isArray(blockedDays)) {
                const dateStr = format(date, 'yyyy-MM-dd');
                const monthDayStr = format(date, 'MM-dd');

                const isFullyBlocked = blockedDays.some((block: any) => {
                    if (!block.allDay) return false;

                    if (block.isRecurring) {
                        return block.start_date === monthDayStr;
                    } else {
                        if (block.start_date === dateStr) return true;
                        if (block.start_date && block.end_date) {
                            return dateStr >= block.start_date && dateStr <= block.end_date;
                        }
                    }
                    return false;
                });

                if (isFullyBlocked) {
                    return breaks;
                }
            }
        }

        if (schedule && schedule.breaks && Array.isArray(schedule.breaks)) {
            schedule.breaks.forEach((brk: any) => {
                const bStart = parseTimeToMinutes(brk.start);
                const bEnd = parseTimeToMinutes(brk.end);

                if (bStart !== null && bEnd !== null && bStart < bEnd) {
                    breaks.push({
                        start: bStart,
                        end: bEnd,
                        label: t('break_time') || 'Pausa'
                    });
                }
            });
        }
        return breaks;
    };

    const getShadedRegions = (date: Date, hour: number) => {
        const regions: { type: 'closed' | 'break' | 'blocked', startPct: number, endPct: number, label?: string }[] = [];
        const hourStartMins = hour * 60;
        const hourEndMins = (hour + 1) * 60;

        const schedule = getBusinessScheduleForDay(date);

        // 1. Calculate Open/Close times (Closed Regions)
        if (!schedule || schedule.closed) {
            regions.push({ type: 'closed', startPct: 0, endPct: 100, label: t('closed') || 'Cerrado' });
            return regions;
        }

        let openMins = 0;
        let closeMins = 1440; // 24 hours

        if (schedule.open && schedule.close) {
            const o = parseTimeToMinutes(schedule.open);
            const c = parseTimeToMinutes(schedule.close);
            if (o !== null) openMins = o;
            if (c !== null) closeMins = c;
        }

        // Add Morning Closed Region (00:00 to OpenTime)
        if (openMins > hourStartMins) {
            const regionEnd = Math.min(openMins, hourEndMins);
            if (regionEnd > hourStartMins) {
                regions.push({
                    type: 'closed',
                    startPct: 0,
                    endPct: ((regionEnd - hourStartMins) / 60) * 100,
                    label: t('closed') || 'Cerrado'
                });
            }
        }

        // Add Evening Closed Region (CloseTime to 24:00)
        if (closeMins < hourEndMins) {
            const regionStart = Math.max(closeMins, hourStartMins);
            if (regionStart < hourEndMins) {
                regions.push({
                    type: 'closed',
                    startPct: ((regionStart - hourStartMins) / 60) * 100,
                    endPct: 100,
                    label: t('closed') || 'Cerrado'
                });
            }
        }

        // 2. Breaks - REMOVED (handled separately to allow merging across hours)


        // 3. Blocked Days
        // We reuse logic from isDateBlocked but need precise times
        if (businessInfo?.blocked_day) {
            let blockedDays = businessInfo.blocked_day;
            if (typeof blockedDays === 'string') {
                try { blockedDays = JSON.parse(blockedDays); } catch (e) { }
            }

            if (Array.isArray(blockedDays)) {
                const dateStr = format(date, 'yyyy-MM-dd');
                const monthDayStr = format(date, 'MM-dd');

                blockedDays.forEach((block: any) => {
                    let isDateMatch = false;
                    if (block.isRecurring) {
                        if (block.start_date === monthDayStr) isDateMatch = true;
                    } else {
                        if (block.start_date === dateStr) isDateMatch = true;
                        if (block.start_date && block.end_date) {
                            if (dateStr >= block.start_date && dateStr <= block.end_date) isDateMatch = true;
                        }
                    }

                    if (isDateMatch) {
                        let bStart = 0;
                        let bEnd = 1440;

                        if (!block.allDay && block.start && block.end) {
                            const s = parseTimeToMinutes(block.start);
                            const e = parseTimeToMinutes(block.end);
                            if (s !== null) bStart = s;
                            if (e !== null) bEnd = e;
                        }

                        const startInHour = Math.max(bStart, hourStartMins);
                        const endInHour = Math.min(bEnd, hourEndMins);

                        if (startInHour < endInHour) {
                            regions.push({
                                type: 'blocked',
                                startPct: ((startInHour - hourStartMins) / 60) * 100,
                                endPct: ((endInHour - hourStartMins) / 60) * 100,
                                label: t('blocked') || 'Bloqueado'
                            });
                        }
                    }
                });
            }
        }

        // Filter out overlaps properly (Closed trumps Break/Blocked)
        // Simplification: Just render them? CSS z-index?
        // Let's rely on Render logic: Closed > Blocked > Break.
        // But if we just return all regions, the renderer can layer them.
        return regions;
    };

    const getAppointmentsWithLayout = (dayAppointments: CalendarAppointment[]) => {
        const sorted = [...dayAppointments].sort((a, b) => {
            const [Ah, Am] = a.start_time.split(':').map(Number);
            const [Bh, Bm] = b.start_time.split(':').map(Number);
            const timeA = Ah * 60 + Am;
            const timeB = Bh * 60 + Bm;
            if (timeA !== timeB) return timeA - timeB;
            return b.duration - a.duration;
        });

        const results: (CalendarAppointment & { indent: number })[] = [];

        for (let i = 0; i < sorted.length; i++) {
            const apt = sorted[i];
            const [h, m] = apt.start_time.split(':').map(Number);
            const start = h * 60 + m;
            const end = start + Number(apt.duration);

            let indent = 0;
            // Check overlaps with already placed items
            for (let j = 0; j < i; j++) {
                const prev = results[j];
                const [ph, pm] = prev.start_time.split(':').map(Number);
                const pStart = ph * 60 + pm;
                const pEnd = pStart + prev.duration;

                // STRICT overlap check: Max(start, pStart) < Min(end, pEnd)
                // If start == pEnd (touching), it is NOT an overlap.
                if (Math.max(start, pStart) < Math.min(end, pEnd)) {
                    indent = Math.max(indent, prev.indent + 1);
                }
            }
            results.push({ ...apt, indent });
        }
        return results;
    };

    const renderDayView = () => {
        const appointments = getDayViewAppointments();
        const currentDateStr = format(currentDate, 'yyyy-MM-dd');

        // Filter appointments for the current day only and calculate layout
        const dayAppointmentsRaw = appointments.filter(apt => {
            if (!apt.appt_date) return false;
            return apt.appt_date === currentDateStr;
        });
        const dayAppointments = getAppointmentsWithLayout(dayAppointmentsRaw);

        const { start, end } = getOperatingHoursRange();
        const hours = Array.from({ length: end - start + 1 }, (_, i) => i + start);
        const currentSchedule = getBusinessScheduleForDay(currentDate);

        return (
            <div className="w-full bg-white dark:bg-slate-950 rounded-lg border border-border flex flex-col mt-1.5">
                    <div className="flex flex-1">
                    {/* Time labels */}
                    <div className="w-12 lg:w-16 xl:w-20 border-r border-border flex-shrink-0">
                        {hours.map((hour) => (
                            <div key={hour} className="h-16 border-b border-border text-xs text-muted-foreground p-2 font-semibold">
                                {String(hour).padStart(2, '0')}:00
                            </div>
                        ))}
                    </div>

                    {/* Calendar grid */}
                    <div className="flex-1 relative">
                        {hours.map((hour) => {
                            // Calculate shaded regions
                            const shadedRegions = getShadedRegions(currentDate, hour);
                            const slotLines = getSlotLinesForDay(currentDate).filter(line => line.hour === hour);
                            const breaks = getBreaksForDay(currentDate);

                            return (
                                <div key={hour} className="h-16 border-b border-border relative">
                                    {/* Past Time Overlay */}
                                    {(() => {
                                        const dateStr = format(currentDate, 'yyyy-MM-dd');
                                        const nowStr = format(now, 'yyyy-MM-dd');

                                        if (dateStr < nowStr) {
                                            // Full past day
                                            return <div className="absolute inset-0 bg-gray-100/60 dark:bg-gray-800/60 z-[9] pointer-events-auto" />;
                                        } else if (dateStr === nowStr) {
                                            if (hour < now.getHours()) {
                                                return <div className="absolute inset-0 bg-gray-100/60 dark:bg-gray-800/60 z-[9] pointer-events-auto" />;
                                            } else if (hour === now.getHours()) {
                                                const heightPct = ((now.getMinutes() + now.getSeconds() / 60) / 60) * 100;
                                                return <div className="absolute top-0 w-full bg-gray-100/60 dark:bg-gray-800/60 z-[9] pointer-events-auto" style={{ height: `${heightPct}%` }} />;
                                            }
                                        }
                                        return null;
                                    })()}

                                    {/* Current Time Indicator */}
                                    {format(currentDate, 'yyyy-MM-dd') === format(now, 'yyyy-MM-dd') && hour === now.getHours() && (
                                        <div
                                            className="absolute w-full z-10 pointer-events-none flex items-center"
                                            style={{
                                                top: `${((now.getMinutes() + now.getSeconds() / 60) / 60) * 100}%`,
                                                transform: 'translateY(-50%)'
                                            }}
                                        >
                                            <div className="w-2 h-2 rounded-full bg-red-500 -ml-1"></div>
                                            <div className="h-[2px] bg-red-500 w-full opacity-50"></div>
                                        </div>
                                    )}

                                    {/* Continuous Breaks */}
                                    {breaks.map((brk, idx) => {
                                        const hourStartMins = hour * 60;
                                        const hourEndMins = (hour + 1) * 60;

                                        // Only render if the break starts in this hour
                                        // OR if it started before but we want to render the whole chunk relative to this slot? 
                                        // No, the best way for "overflow: visible" absolute positioning is to render it ONLY 
                                        // where it starts, and let it spill down. 
                                        // However, if we scroll or if the parent uses overflow:hidden, it might get cut. 
                                        // But here it seems `relative overflow-hidden` is on the PARENT of the hour slots...
                                        // Wait, line 581 says: <div className="flex-1 relative overflow-hidden">
                                        // But the hour slots themselves are just `relative`. They don't have overflow-hidden.
                                        // So we can let it spill.

                                        if (brk.start >= hourStartMins && brk.start < hourEndMins) {
                                            const startPct = ((brk.start - hourStartMins) / 60) * 100;
                                            const durationMins = brk.end - brk.start;
                                            const heightPct = (durationMins / 60) * 100;
                                            const timeRange = `${format(new Date().setHours(0, brk.start), 'HH:mm')} - ${format(new Date().setHours(0, brk.end), 'HH:mm')}`;

                                            return (
                                                <TooltipProvider key={`break-${idx}`}>
                                                    <Tooltip delayDuration={0}>
                                                        <TooltipTrigger asChild>
                                                            <div
                                                                className="absolute w-full z-10 flex flex-col items-center justify-center cursor-help bg-orange-50 dark:bg-orange-950/20"
                                                                style={{
                                                                    top: `${startPct}%`,
                                                                    height: `${heightPct}%`,
                                                                    // zIndex 10 is same as appointments? Appointments use 10 + indent. 
                                                                    // Breaks should probably be behind appointments if they overlap (unlikely) 
                                                                    // or distinguishable. Let's use z-10 for now.
                                                                    zIndex: 5
                                                                }}
                                                            >
                                                                <div className="absolute top-0 w-full border-t border-orange-200 border-dashed opacity-50"></div>
                                                                <div className="absolute bottom-0 w-full border-b border-orange-200 border-dashed opacity-50"></div>

                                                                <div className="flex items-center justify-center gap-1 h-full">
                                                                    <Coffee className="h-5 w-5 text-orange-500 opacity-60" />
                                                                    {heightPct > 50 && (
                                                                        <span className="text-xs text-orange-500 opacity-60 font-medium">
                                                                            {brk.label}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </TooltipTrigger>
                                                        <TooltipContent className="text-center">
                                                            <div className="text-orange-500 opacity-60 font-medium">{brk.label}</div>
                                                            <div className="text-xs">{timeRange}</div>
                                                        </TooltipContent>
                                                    </Tooltip>
                                                </TooltipProvider>
                                            );
                                        }
                                        return null;
                                    })}

                                    {/* Available Slots Tooltips */}
                                    {calculateAvailableSlots(getSlotsForDay(currentDate), dayAppointmentsRaw).map((slot, idx) => {
                                        const startHour = Math.floor(slot.startMin / 60);

                                        if (startHour === hour) {
                                            const startMinsInHour = slot.startMin % 60;
                                            const durationMins = slot.endMin - slot.startMin;
                                            const startPct = (startMinsInHour / 60) * 100;
                                            const heightPct = (durationMins / 60) * 100;

                                            // Check if slot is in the past
                                            const slotDateTime = new Date(currentDate);
                                            const [slotHours, slotMinutes] = slot.start.split(':').map(Number);
                                            slotDateTime.setHours(slotHours, slotMinutes, 0, 0);
                                            const isPast = slotDateTime < now;

                                            if (isPast) {
                                                return null; // Don't render past slots
                                            }

                                            return (
                                                <TooltipProvider key={`slot-${idx}`}>
                                                    <Tooltip delayDuration={0}>
                                                        <TooltipTrigger asChild>
                                                            <div
                                                                className="absolute w-full z-[5] cursor-copy hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                                                                style={{
                                                                    top: `${startPct}%`,
                                                                    height: `${heightPct}%`,
                                                                }}
                                                                onClick={() => handleSlotClick(currentDate, slot.start, durationMins)}
                                                            />
                                                        </TooltipTrigger>
                                                        <TooltipContent>
                                                            <div className="font-medium text-xs">{slot.start} - {slot.end}</div>
                                                        </TooltipContent>
                                                    </Tooltip>
                                                </TooltipProvider>
                                            );
                                        }
                                        return null;
                                    })}

                                    {/* Shaded Regions */}
                                    {shadedRegions.map((region, idx) => {
                                        // Calculate exact time range for tooltip
                                        const startMin = Math.round((region.startPct / 100) * 60);
                                        const endMin = Math.round((region.endPct / 100) * 60);
                                        const regionTimeRange = `${String(hour).padStart(2, '0')}:${String(startMin).padStart(2, '0')} - ${String(hour).padStart(2, '0')}:${String(endMin).padStart(2, '0')}`;

                                        return (
                                            <TooltipProvider key={`shade-${idx}`}>
                                                <Tooltip delayDuration={0}>
                                                    <TooltipTrigger asChild>
                                                        <div
                                                            className={cn(
                                                                "absolute w-full z-0 flex items-center justify-center overflow-hidden cursor-help",
                                                                region.type === 'break' && "bg-orange-50 dark:bg-orange-950/20",
                                                                region.type === 'closed' && "bg-transparent",
                                                                region.type === 'blocked' && "bg-transparent"
                                                            )}
                                                            style={{
                                                                top: `${region.startPct}%`,
                                                                height: `${region.endPct - region.startPct}%`,
                                                            }}
                                                        >
                                                            {/* Striped pattern for closed or blocked */}
                                                            {(region.type === 'closed' || region.type === 'blocked') && (
                                                                <div className="absolute inset-0 opacity-30 pointer-events-none" style={{
                                                                    backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 4px, rgba(156,163,175,0.5) 4px, rgba(156,163,175,0.5) 8px)'
                                                                }}></div>
                                                            )}

                                                            {/* Divider Line */}
                                                            {region.startPct > 0 && (
                                                                <div className="absolute top-0 w-full border-t border-gray-400 border-dashed opacity-50"></div>
                                                            )}
                                                            {region.endPct < 100 && (
                                                                <div className="absolute bottom-0 w-full border-b border-gray-400 border-dashed opacity-50"></div>
                                                            )}

                                                            {/* Icons/Labels */}
                                                            {region.type === 'break' && (
                                                                <div className="relative z-10 flex items-center justify-center">
                                                                    <Coffee className="h-5 w-5 text-orange-500 opacity-60" />
                                                                </div>
                                                            )}
                                                        </div>
                                                    </TooltipTrigger>
                                                    <TooltipContent className="text-center">
                                                        <div className={region.type === 'break' ? 'text-orange-500 opacity-60 font-medium' : ''}>{region.label}</div>
                                                        {region.type === 'break' && <div className="text-xs">{regionTimeRange}</div>}
                                                    </TooltipContent>
                                                </Tooltip>
                                            </TooltipProvider>
                                        );
                                    })}

                                    {/* Slot Lines */}
                                    {slotLines.map((line, idx) => (
                                        <div
                                            key={`line-${idx}`}
                                            className="absolute w-full border-t border-gray-300 dark:border-gray-700 pointer-events-none z-0"
                                            style={{
                                                top: `${(line.minute / 60) * 100}%`,
                                                borderStyle: 'solid',
                                                opacity: 0
                                            }}
                                        />
                                    ))}

                                    {dayAppointments.map((apt) => {
                                        const [startH, startM] = apt.start_time.split(':').map(Number);

                                        if (startH === hour) {
                                            const topPercent = (startM / 60) * 100;
                                            const heightPercent = (apt.duration / 60) * 100;
                                            const indent = (apt as any).indent || 0;

                                            return (
                                                <div
                                                    key={apt.id}
                                                    onClick={() => {
                                                        setSelectedAppointment(apt);
                                                        if (window.innerWidth < 969) {
                                                            setShowDetailsModal(true);
                                                        }
                                                    }}
                                                    className={cn(
                                                        'absolute rounded-lg p-2 cursor-pointer text-sm font-medium transition-all duration-200 hover:scale-[1.02] hover:shadow-md overflow-hidden hover:!z-50 dark:bg-slate-900 dark:text-white',
                                                        // keep existing light-mode chip classes, dark mode uses left color bar
                                                        getAppointmentChipClasses(apt.status),
                                                        'border-l-0',
                                                        'dark:border-l-0'
                                                    )}
                                                    style={{
                                                        top: `${topPercent}%`,
                                                        height: `${heightPercent}%`,
                                                        left: `calc(0.5rem + ${indent * 15}%)`,
                                                        right: '0.5rem',
                                                        zIndex: 10 + indent
                                                    }}
                                                >
                                                    {/* Left color bar for status (dark mode friendly) */}
                                                    <div className={`${getTimeColor(apt.status)} absolute left-0 top-0 bottom-0 w-1 rounded-l`} />
                                                    <div className="relative pl-3">
                                                        {apt.duration <= 45 ? (
                                                            <div className="flex items-center gap-2 h-full">
                                                                <span className="font-semibold truncate leading-tight">{apt.client_name}</span>
                                                                <div className="flex items-center gap-1 opacity-90 text-xs flex-shrink-0">
                                                                    <Clock className="h-3 w-3" />
                                                                    <span className="truncate">{apt.start_time} - {apt.end_time}</span>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <>
                                                                <div className="font-semibold truncate leading-tight">{apt.client_name}</div>
                                                                <div className="text-xs flex items-center gap-1 truncate">
                                                                    <Clock className="h-3 w-3 flex-shrink-0" />
                                                                    <span className="truncate">{apt.start_time} - {apt.end_time}</span>
                                                                </div>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        }
                                        return null;
                                    })}
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Legend */}
                <div className="px-4 py-3 border-t border-border bg-muted/20 dark:bg-slate-900/40 dark:border-gray-700">
                    <div className="flex flex-wrap gap-4 items-center text-sm">
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded border border-blue-200 border-l-4 border-l-blue-400 bg-blue-100 dark:bg-blue-900/30 dark:border-blue-700"></div>
                            <span>{t('scheduled')}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded border border-green-200 border-l-4 border-l-green-400 bg-green-100 dark:bg-green-900/30 dark:border-green-700"></div>
                            <span>{t('confirmed')}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded border border-slate-200 border-l-4 border-l-slate-400 bg-slate-100 dark:bg-slate-800 dark:border-slate-600"></div>
                            <span>{t('completed')}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded border border-red-200 border-l-4 border-l-red-400 bg-red-100 dark:bg-red-900/30 dark:border-red-700"></div>
                            <span>{t('cancelled')}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded bg-orange-50 dark:bg-orange-900/20 flex items-center justify-center dark:border dark:border-orange-700">
                                <Coffee className="h-3 w-3 text-orange-500 opacity-60" />
                            </div>
                            <span>{t('break_time') || 'Pausa'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded border-2 border-gray-500 bg-transparent relative overflow-hidden dark:border-gray-500/60">
                                <div className="absolute inset-0 opacity-40" style={{
                                    backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 2px, rgba(156,163,175,0.6) 2px, rgba(156,163,175,0.6) 4px)'
                                }}></div>
                            </div>
                            <span>{t('outside_hours') || 'Fuera de horario'}</span>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    const renderWeekView = () => {
        const weekStart = startOfWeek(currentDate, { locale: dateLocale });
        const weekEnd = endOfWeek(currentDate, { locale: dateLocale });
        const days = eachDayOfInterval({ start: weekStart, end: weekEnd });
        const appointments = getDayViewAppointments();
        const { start, end } = getOperatingHoursRange();
        const hours = Array.from({ length: end - start + 1 }, (_, i) => i + start);

        return (
            <div className="w-full bg-white dark:bg-slate-950 rounded-lg border border-border flex flex-col mt-1.5">
                <div className="flex flex-1">
                    {/* Time labels */}
                    <div className="w-12 lg:w-16 xl:w-20 border-r border-border flex-shrink-0">
                        {hours.map((hour) => (
                            <div key={hour} className="h-12 border-b border-border text-xs text-muted-foreground p-2 font-semibold flex items-center">
                                {String(hour).padStart(2, '0')}:00
                            </div>
                        ))}
                    </div>

                    {/* Days columns */}
                    <div className="flex flex-1">
                        {days.map((day, index) => {
                            const dayStr = format(day, 'yyyy-MM-dd');
                            const dayAppointmentsRaw = appointments.filter(apt => {
                                if (!apt.appt_date) return false;
                                return apt.appt_date === dayStr;
                            });
                            const dayAppointments = getAppointmentsWithLayout(dayAppointmentsRaw);
                            const isLastDay = index === days.length - 1;

                            return (
                                <div key={day.toISOString()} className="flex-1 border-r border-r last:border-r-0">
                                    {/* Time slots */}
                                    <div className="relative">
                                        {hours.map((hour) => {
                                            const currentSchedule = getBusinessScheduleForDay(day);
                                            const shadedRegions = getShadedRegions(day, hour);
                                            const slotLines = getSlotLinesForDay(day).filter(line => line.hour === hour);
                                            const breaks = getBreaksForDay(day);

                                            return (
                                                <div key={hour} className="h-12 border-b border-border relative">
                                                    {/* Past Time Overlay */}
                                                    {(() => {
                                                        const dateStr = format(day, 'yyyy-MM-dd');
                                                        const nowStr = format(now, 'yyyy-MM-dd');

                                                        if (dateStr < nowStr) {
                                                            return <div className="absolute inset-0 bg-gray-100/60 dark:bg-gray-800/60 z-[9] pointer-events-auto" />;
                                                        } else if (dateStr === nowStr) {
                                                            if (hour < now.getHours()) {
                                                                return <div className="absolute inset-0 bg-gray-100/60 dark:bg-gray-800/60 z-[9] pointer-events-auto" />;
                                                            } else if (hour === now.getHours()) {
                                                                const heightPct = ((now.getMinutes() + now.getSeconds() / 60) / 60) * 100;
                                                                return <div className="absolute top-0 w-full bg-gray-100/60 dark:bg-gray-800/60 z-[9] pointer-events-auto" style={{ height: `${heightPct}%` }} />;
                                                            }
                                                        }
                                                        return null;
                                                    })()}

                                                    {/* Current Time Indicator */}
                                                    {format(day, 'yyyy-MM-dd') === format(now, 'yyyy-MM-dd') && hour === now.getHours() && (
                                                        <div
                                                            className="absolute w-full z-10 pointer-events-none flex items-center"
                                                            style={{
                                                                top: `${((now.getMinutes() + now.getSeconds() / 60) / 60) * 100}%`,
                                                                transform: 'translateY(-50%)'
                                                            }}
                                                        >
                                                            <div className="w-2 h-2 rounded-full bg-red-500 -ml-1"></div>
                                                            <div className="h-[2px] bg-red-500 w-full opacity-50"></div>
                                                        </div>
                                                    )}

                                                    {/* Continuous Breaks */}
                                                    {breaks.map((brk, idx) => {
                                                        const hourStartMins = hour * 60;
                                                        const hourEndMins = (hour + 1) * 60;

                                                        if (brk.start >= hourStartMins && brk.start < hourEndMins) {
                                                            const startPct = ((brk.start - hourStartMins) / 60) * 100;
                                                            const durationMins = brk.end - brk.start;
                                                            const heightPct = (durationMins / 60) * 100;
                                                            const timeRange = `${format(new Date().setHours(0, brk.start), 'HH:mm')} - ${format(new Date().setHours(0, brk.end), 'HH:mm')}`;

                                                            return (
                                                                <TooltipProvider key={`break-${idx}`}>
                                                                    <Tooltip delayDuration={0}>
                                                                        <TooltipTrigger asChild>
                                                                            <div
                                                                                className="absolute w-full z-10 flex flex-col items-center justify-center cursor-help bg-orange-50 dark:bg-orange-950/20"
                                                                                style={{
                                                                                    top: `${startPct}%`,
                                                                                    height: `${heightPct}%`,
                                                                                    zIndex: 5
                                                                                }}
                                                                            >
                                                                                <div className="absolute top-0 w-full border-t border-orange-200 border-dashed opacity-50"></div>
                                                                                <div className="absolute bottom-0 w-full border-b border-orange-200 border-dashed opacity-50"></div>

                                                                                <div className="flex items-center justify-center">
                                                                                    <Coffee className="h-4 w-4 text-orange-500 opacity-60" />
                                                                                </div>
                                                                            </div>
                                                                        </TooltipTrigger>
                                                                        <TooltipContent className="text-center">
                                                                            <div className="text-orange-500 opacity-60 font-medium">{brk.label}</div>
                                                                            <div className="text-xs">{timeRange}</div>
                                                                        </TooltipContent>
                                                                    </Tooltip>
                                                                </TooltipProvider>
                                                            );
                                                        }
                                                        return null;
                                                    })}

                                                    {/* Available Slots Tooltips */}
                                                    {calculateAvailableSlots(getSlotsForDay(day), dayAppointmentsRaw).map((slot, idx) => {
                                                        const startHour = Math.floor(slot.startMin / 60);

                                                        if (startHour === hour) {
                                                            const startMinsInHour = slot.startMin % 60;
                                                            const durationMins = slot.endMin - slot.startMin;
                                                            const startPct = (startMinsInHour / 60) * 100;
                                                            const heightPct = (durationMins / 60) * 100;

                                                            // Check if slot is in the past
                                                            const slotDateTime = new Date(day);
                                                            const [slotHours, slotMinutes] = slot.start.split(':').map(Number);
                                                            slotDateTime.setHours(slotHours, slotMinutes, 0, 0);
                                                            const isPast = slotDateTime < now;

                                                            if (isPast) {
                                                                return null; // Don't render past slots
                                                            }

                                                            return (
                                                                <TooltipProvider key={`slot-week-${idx}`}>
                                                                    <Tooltip delayDuration={0}>
                                                                        <TooltipTrigger asChild>
                                                                            <div
                                                                                className="absolute w-full z-[5] cursor-copy hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                                                                                style={{
                                                                                    top: `${startPct}%`,
                                                                                    height: `${heightPct}%`,
                                                                                }}
                                                                                onClick={() => handleSlotClick(day, slot.start, durationMins)}
                                                                            />
                                                                        </TooltipTrigger>
                                                                        <TooltipContent>
                                                                            <div className="font-medium text-xs">{slot.start} - {slot.end}</div>
                                                                        </TooltipContent>
                                                                    </Tooltip>
                                                                </TooltipProvider>
                                                            );
                                                        }
                                                        return null;
                                                    })}

                                                    {/* Shaded Regions */}
                                                    {shadedRegions.map((region, idx) => {
                                                        const startMin = Math.round((region.startPct / 100) * 60);
                                                        const endMin = Math.round((region.endPct / 100) * 60);
                                                        const regionTimeRange = `${String(hour).padStart(2, '0')}:${String(startMin).padStart(2, '0')} - ${String(hour).padStart(2, '0')}:${String(endMin).padStart(2, '0')}`;

                                                        return (
                                                            <TooltipProvider key={`shade-${idx}`}>
                                                                <Tooltip delayDuration={0}>
                                                                    <TooltipTrigger asChild>
                                                                        <div
                                                                            className={cn(
                                                                                "absolute w-full z-0 flex items-center justify-center overflow-hidden cursor-help",
                                                                                region.type === 'break' && "bg-orange-50 dark:bg-orange-950/20",
                                                                                region.type === 'closed' && "bg-transparent",
                                                                                region.type === 'blocked' && "bg-transparent"
                                                                            )}
                                                                            style={{
                                                                                top: `${region.startPct}%`,
                                                                                height: `${region.endPct - region.startPct}%`,
                                                                            }}
                                                                        >
                                                                            {(region.type === 'closed' || region.type === 'blocked') && (
                                                                                <div className="absolute inset-0 opacity-30 pointer-events-none" style={{
                                                                                    backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 4px, rgba(156,163,175,0.5) 4px, rgba(156,163,175,0.5) 8px)'
                                                                                }}></div>
                                                                            )}

                                                                            {region.startPct > 0 && (
                                                                                <div className="absolute top-0 w-full border-t border-gray-400 border-dashed opacity-50"></div>
                                                                            )}
                                                                            {region.endPct < 100 && (
                                                                                <div className="absolute bottom-0 w-full border-b border-gray-400 border-dashed opacity-50"></div>
                                                                            )}

                                                                            {/* Icons/Labels */}
                                                                            {region.type === 'break' && (
                                                                                <div className="relative z-10 flex items-center justify-center">
                                                                                    <Coffee className="h-5 w-5 text-orange-500 opacity-60" />
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent className="text-center">
                                                                        <div className={region.type === 'break' ? 'text-orange-500 opacity-60 font-medium' : ''}>{region.label}</div>
                                                                        {region.type === 'break' && <div className="text-xs">{regionTimeRange}</div>}
                                                                    </TooltipContent>
                                                                </Tooltip>
                                                            </TooltipProvider>
                                                        );
                                                    })}

                                                    {/* Slot Lines */}
                                                    {slotLines.map((line, idx) => (
                                                        <div
                                                            key={`line-${idx}`}
                                                            className="absolute w-full border-t border-gray-300 dark:border-gray-700 pointer-events-none z-0"
                                                            style={{
                                                                top: `${(line.minute / 60) * 100}%`,
                                                                opacity: 0
                                                            }}
                                                        />
                                                    ))}

                                                    {dayAppointments.map((apt) => {
                                                        const [startH, startM] = apt.start_time.split(':').map(Number);

                                                        if (startH === hour) {
                                                            const topPercent = (startM / 60) * 100;
                                                            const heightPercent = (apt.duration / 60) * 100;
                                                            const indent = (apt as any).indent || 0;

                                                            return (
                                                                <div
                                                                    key={apt.id}
                                                                    onClick={() => {
                                                                        setSelectedAppointment(apt);
                                                                        if (window.innerWidth < 969) {
                                                                            setShowDetailsModal(true);
                                                                        }
                                                                    }}
                                                                    className={cn(
                                                                        'absolute rounded p-1 cursor-pointer text-xs font-medium overflow-hidden transition-all duration-200 hover:scale-[1.05] hover:shadow-md hover:!z-50 dark:bg-slate-900 dark:text-white',
                                                                        getAppointmentChipClasses(apt.status),
                                                                        'border-l-0',
                                                                        'dark:border-l-0'
                                                                    )}
                                                                    style={{
                                                                        top: `${topPercent}%`,
                                                                        height: `${heightPercent}%`,
                                                                        left: `calc(0.25rem + ${indent * 15}%)`,
                                                                        right: '0.25rem',
                                                                        zIndex: 10 + indent
                                                                    }}
                                                                >
                                                                    <div className={`${getTimeColor(apt.status)} absolute left-0 top-0 bottom-0 w-1 rounded-l`} />
                                                                    <div className="relative pl-3">
                                                                        <div className="font-semibold truncate leading-tight">{apt.client_name}</div>
                                                                        <div className="text-xs flex items-center gap-1 truncate mt-0.5">
                                                                            <Clock className="h-2 w-2 flex-shrink-0" />
                                                                            <span>{apt.start_time} - {apt.end_time}</span>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            );
                                                        }
                                                        return null;
                                                    })}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Legend */}
                <div className="px-4 py-3 border-t border-border bg-muted/20 dark:bg-slate-900/40 dark:border-gray-700">
                    <div className="flex flex-wrap gap-4 items-center text-sm">
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded border border-blue-200 border-l-4 border-l-blue-400 bg-blue-100 dark:bg-blue-900/30 dark:border-blue-700"></div>
                            <span>{t('scheduled')}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded border border-green-200 border-l-4 border-l-green-400 bg-green-100 dark:bg-green-900/30 dark:border-green-700"></div>
                            <span>{t('confirmed')}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded border border-slate-200 border-l-4 border-l-slate-400 bg-slate-100 dark:bg-slate-800 dark:border-slate-600"></div>
                            <span>{t('completed')}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded border border-red-200 border-l-4 border-l-red-400 bg-red-100 dark:bg-red-900/30 dark:border-red-700"></div>
                            <span>{t('cancelled')}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded bg-orange-50 dark:bg-orange-900/20 flex items-center justify-center dark:border dark:border-orange-700">
                                <Coffee className="h-3 w-3 text-orange-500 opacity-60" />
                            </div>
                            <span>{t('break_time') || 'Pausa'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded border-2 border-gray-500 bg-transparent relative overflow-hidden dark:border-gray-500/60">
                                <div className="absolute inset-0 opacity-40" style={{
                                    backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 2px, rgba(156,163,175,0.6) 2px, rgba(156,163,175,0.6) 4px)'
                                }}></div>
                            </div>
                            <span>{t('outside_hours') || 'Fuera de horario'}</span>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    const isDateFullyBlocked = (date: Date) => {
        if (!businessInfo?.blocked_day) return false;

        let blockedDays = businessInfo.blocked_day;
        if (typeof blockedDays === 'string') {
            try {
                blockedDays = JSON.parse(blockedDays);
            } catch (e) {
                return false;
            }
        }

        if (!Array.isArray(blockedDays)) return false;

        const dateStr = format(date, 'yyyy-MM-dd');
        const monthDayStr = format(date, 'MM-dd');

        return blockedDays.some((block: any) => {
            if (!block.allDay) return false; // We only care about full day blocks

            if (block.isRecurring) {
                return block.start_date === monthDayStr;
            } else {
                if (block.start_date === dateStr) return true;
                if (block.start_date && block.end_date) {
                    return dateStr >= block.start_date && dateStr <= block.end_date;
                }
            }
            return false;
        });
    };

    const renderMonthView = () => {
        const monthStart = startOfMonth(currentDate);
        const monthEnd = endOfMonth(currentDate);
        const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
        const appointments = getDayViewAppointments();

        // Pad start and end with days from adjacent months
        const startDate = startOfWeek(monthStart, { locale: dateLocale });
        const endDate = endOfWeek(monthEnd, { locale: dateLocale });
        const allDays = eachDayOfInterval({ start: startDate, end: endDate });

        return (
            <div className="w-full rounded-lg border border-border bg-white dark:bg-slate-950 flex flex-col mt-1.5">
                   {/* Calendar grid */}
                    <div className="grid grid-cols-7 gap-0 flex-1">
                    {allDays.map((day, index) => {
                        const isCurrentMonth = format(day, 'M') === format(currentDate, 'M');
                        const dayStr = format(day, 'yyyy-MM-dd');
                        const dayAppointments = appointments.filter(apt => {
                            if (!apt.appt_date) return false;
                            return apt.appt_date === dayStr;
                        });

                        const schedule = getBusinessScheduleForDay(day);
                        const isClosed = schedule?.closed;
                        const isFullyBlocked = isDateFullyBlocked(day);
                        const isUnavailable = isClosed || isFullyBlocked;

                        // First row (indices 0-6)
                        const isFirstRow = index < 7;
                        const isFirstCell = index === 0;
                        const isSeventhCell = index === 6;

                        return (
                            <div
                                key={day.toISOString()}
                                onClick={() => {
                                    setCurrentDate(day);
                                    setMiniCalendarDate(day);
                                    setViewMode('day');
                                }}
                                className={cn(
                                    'min-h-24 max-[375px]:min-h-20 max-[320px]:min-h-[48px] p-2 max-[375px]:p-1 border border-r border-b border-border cursor-pointer transition-colors hover:bg-muted/50 overflow-hidden flex flex-col relative',
                                    !isCurrentMonth && 'bg-muted/20 text-muted-foreground',
                                    isFirstRow && isFirstCell && 'rounded-tl-lg',
                                    isFirstRow && isSeventhCell && 'rounded-tr-lg'
                                )}
                            >
                                <div className={cn('text-sm font-semibold mb-1', !isCurrentMonth && 'opacity-50')}>
                                    <div className="flex justify-between items-center sm:mb-0">
                                        <span className="text-sm max-[425px]:text-xs max-[375px]:text-[12px] max-[320px]:text-[11px]">{format(day, 'd')}</span>
                                        {isUnavailable && isCurrentMonth && (
                                            <span className="hidden sm:inline text-[10px] uppercase font-bold text-muted-foreground/70 bg-muted/50 px-1 rounded dark:bg-slate-800/40 dark:text-muted-foreground/80 dark:border dark:border-gray-600">
                                                {isClosed ? t('closed') : t('blocked')}
                                            </span>
                                        )}
                                    </div>
                                    {isUnavailable && isCurrentMonth && (
                                        <span className="sm:hidden inline-block text-[10px] uppercase font-bold text-muted-foreground/70 bg-muted/50 px-1 rounded mt-1 dark:bg-slate-800/40 dark:text-muted-foreground/80 dark:border dark:border-gray-600">
                                            {isClosed ? t('closed') : t('blocked')}
                                        </span>
                                    )}
                                </div>
                                <div className="space-y-1 flex-1 overflow-hidden relative z-10">
                                    {dayAppointments.slice(0, 2).map((apt) => (
                                        <div
                                            key={apt.id}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setSelectedAppointment(apt);
                                                if (window.innerWidth < 969) {
                                                    setShowDetailsModal(true);
                                                }
                                            }}
                                            className={cn(
                                                'text-xs rounded px-2 py-1 font-semibold truncate flex items-center gap-1 transition-all duration-200 hover:scale-105 hover:shadow-sm relative dark:bg-slate-900 dark:text-white',
                                                getAppointmentChipClasses(apt.status),
                                                'border-l-0',
                                                'dark:border-l-0'
                                            )}
                                        >
                                            <div className={`${getTimeColor(apt.status)} absolute left-0 top-0 bottom-0 w-1 rounded-l`} />
                                            <span className="truncate pl-3">{apt.client_name}</span>
                                        </div>
                                    ))}
                                    {dayAppointments.length > 2 && (
                                        <div className="text-xs text-muted-foreground px-2">
                                            +{dayAppointments.length - 2} {language === 'es' ? 'más' : language === 'fr' ? 'de plus' : 'more'}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Legend */}
                <div className="px-4 py-3 border-t border-border bg-muted/20">
                    <div className="flex flex-wrap gap-4 items-center text-sm max-[375px]:gap-2 max-[320px]:gap-2">
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded border border-blue-200 border-l-4 border-l-blue-400 bg-blue-100"></div>
                            <span>{t('scheduled')}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded border border-green-200 border-l-4 border-l-green-400 bg-green-100"></div>
                            <span>{t('confirmed')}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded border border-slate-200 border-l-4 border-l-slate-400 bg-slate-100"></div>
                            <span>{t('completed')}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded border border-red-200 border-l-4 border-l-red-400 bg-red-100"></div>
                            <span>{t('cancelled')}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded bg-orange-50 dark:bg-orange-950/20 flex items-center justify-center">
                                <Coffee className="h-3 w-3 text-orange-500 opacity-60" />
                            </div>
                            <span>{t('break_time') || 'Pausa'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-5 h-5 rounded border-2 border-gray-500 bg-transparent relative overflow-hidden">
                                <div className="absolute inset-0 opacity-40" style={{
                                    backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 2px, rgba(156,163,175,0.6) 2px, rgba(156,163,175,0.6) 4px)'
                                }}></div>
                            </div>
                            <span>{t('outside_hours') || 'Fuera de horario'}</span>
                        </div>
                    </div>
                </div>
            </div>
        );
    };


    return (
        <AppLayout 
            showSearch={false} 
            mainClassName="p-0"
            pageTitle={t('calendar')}
            pageDescription={t('calendar_description')}
        >
            {/* Sticky Header Container */}
            <div className="sticky top-0 z-20 bg-background px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14 pt-0 sm:pt-4 pb-2 flex flex-col gap-2 max-[395px]:gap-1">
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="min-w-0 hidden sm:block">
                            <h1 className="text-2xl md:text-3xl font-bold">{t('calendar')}</h1>
                            <p className="text-muted-foreground mt-1">{t('calendar_description')}</p>
                        </div>
                        <div className="hidden sm:flex flex-shrink-0 sm:ml-auto w-full sm:w-auto">
                            <Button
                                onClick={() => {
                                    setInitialApptDate(undefined);
                                    setInitialApptTime('');
                                    setInitialApptDuration(businessInfo?.appt_duration?.toString() || '30');
                                    setShowCreateModal(true);
                                }}
                                className="gradient-primary text-primary-foreground w-full sm:w-auto justify-center"
                            >
                                <Plus className="h-4 w-4 flex-shrink-0" />
                                <span className="ml-2">{t('create_appointment')}</span>
                            </Button>
                        </div>
                    </div>

                    {/* Filters - Grouped visually */}
                    <div className="relative bg-muted/50 rounded-lg border border-border/50 px-3 py-2 space-y-2 max-[395px]:px-2 max-[395px]:py-1">
                        <div className="flex flex-row gap-3 items-center flex-nowrap overflow-x-auto max-[425px]:gap-2 max-[395px]:gap-1 max-[375px]:gap-2 max-[320px]:gap-0.5 max-[395px]:flex-wrap max-[320px]:flex-wrap">
                            {/* Mobile month label & dropdown shown when mini calendar is hidden */}
                            <div className="block min-[969px]:hidden mr-2 max-[425px]:mr-1 max-[395px]:mr-1 max-[375px]:mr-1 max-[320px]:mr-1">
                                <Popover>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <PopoverTrigger asChild>
                                                    <button className="inline-flex items-center gap-2 max-[425px]:gap-1 max-[375px]:gap-1 px-2 max-[425px]:px-1 max-[375px]:px-1 py-1 rounded-md hover:bg-muted/30 text-sm font-medium max-[320px]:text-xs" aria-label={t('mini_calendar') || 'Mini calendar'}>
                                                        <span>
                                                            {typeof window !== 'undefined' && window.innerWidth <= 395
                                                                ? `${formatMobileMonthLabel(miniCalendarDate).split(' ')[0].slice(0,3)}..`
                                                                : formatMobileMonthLabel(miniCalendarDate)}
                                                        </span>
                                                        <ChevronDown className="h-4 w-4" />
                                                    </button>
                                                </PopoverTrigger>
                                            </TooltipTrigger>
                                            <TooltipContent>{t('mini_calendar') || 'Calendario'}</TooltipContent>
                                        </Tooltip>
                                    <PopoverContent align="start" className="p-2">
                                        <Card>
                                            <CardContent className="p-2">
                                                <Calendar
                                                    mode="single"
                                                    selected={miniCalendarDate}
                                                    onSelect={handleMiniCalendarDate}
                                                    month={miniCalendarDate}
                                                    onMonthChange={setMiniCalendarDate}
                                                    locale={dateLocale}
                                                />
                                            </CardContent>
                                        </Card>
                                    </PopoverContent>
                                </Popover>
                            </div>
                            {/* Navigation Controls */}
                            <div className="flex gap-1 max-[425px]:gap-1 max-[395px]:gap-1 max-[320px]:gap-0.5 items-center">
                                <Button
                                    variant="outline"
                                    size="icon"
                                    onClick={handlePreviousDate}
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                </Button>
                                <Button
                                    variant="outline"
                                    onClick={handleToday}
                                    className="min-w-[70px] max-[425px]:min-w-[56px] max-[395px]:min-w-[52px] max-[375px]:min-w-[48px] max-[320px]:min-w-[44px] text-sm max-[320px]:text-xs flex items-center justify-center gap-2"
                                >
                                    <span className="max-[395px]:hidden">{t('today') || 'Hoy'}</span>
                                    <ChevronDown className="hidden max-[395px]:inline-block h-4 w-4" />
                                </Button>
                                <Button
                                    variant="outline"
                                    size="icon"
                                    onClick={handleNextDate}
                                >
                                    <ChevronRight className="h-4 w-4" />
                                </Button>
                            </div>

                            {/* View Mode Toggle - desktop (visible at >=969px) */}
                            <div className="hidden min-[969px]:block">
                                <ToggleGroup
                                    type="single"
                                    value={viewMode}
                                    onValueChange={(value) => {
                                        if (value) setViewMode(value as 'day' | 'week' | 'month');
                                    }}
                                    className="border border-input rounded-md bg-background"
                                >
                                    <ToggleGroupItem
                                        value="day"
                                        aria-label="Vista día"
                                        className="data-[state=on]:gradient-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:opacity-95 data-[state=on]:rounded-md rounded-none first:rounded-l-md last:rounded-r-md"
                                    >
                                        {t('day') || 'Día'}
                                    </ToggleGroupItem>
                                    <ToggleGroupItem
                                        value="week"
                                        aria-label="Vista semana"
                                        className="data-[state=on]:gradient-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:opacity-95 data-[state=on]:rounded-md rounded-none first:rounded-l-md last:rounded-r-md"
                                    >
                                        {t('week') || 'Semana'}
                                    </ToggleGroupItem>
                                    <ToggleGroupItem
                                        value="month"
                                        aria-label="Vista mes"
                                        className="data-[state=on]:gradient-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:opacity-95 data-[state=on]:rounded-md rounded-none first:rounded-l-md last:rounded-r-md"
                                    >
                                        {t('month') || 'Mes'}
                                    </ToggleGroupItem>
                                </ToggleGroup>
                            </div>

                            {/* View Mode Dropdown - mobile: icon button + dropdown with check for selected (visible <969px) */}
                            <div className="block min-[969px]:hidden relative">
                                <Popover>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <PopoverTrigger asChild>
                                                    <Button size="icon" variant="outline" aria-label={t('view_mode') || 'View mode'}>
                                                        {viewMode === 'day' && <DayIcon className="h-4 w-4" />}
                                                        {viewMode === 'week' && <WeekIcon className="h-4 w-4" />}
                                                        {viewMode === 'month' && <MonthIcon className="h-4 w-4" />}
                                                    </Button>
                                                </PopoverTrigger>
                                            </TooltipTrigger>
                                            <TooltipContent>{t('view_mode') || 'Vista (día/semana/mes)'}</TooltipContent>
                                        </Tooltip>

                                    <PopoverContent className="p-0" align="start">
                                        <div className="w-44 max-[425px]:w-40 max-[395px]:w-38 max-[375px]:w-36 max-[320px]:w-32 bg-background border border-border rounded-md shadow-md">
                                            <div className="flex flex-col">
                                                <button
                                                    onClick={() => { setViewMode('day'); }}
                                                    className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-muted/30 text-sm"
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <DayIcon />
                                                        <span>{t('day') || 'Día'}</span>
                                                    </div>
                                                    {viewMode === 'day' && <Check className="h-4 w-4 text-green-500" />}
                                                </button>

                                                <button
                                                    onClick={() => { setViewMode('week'); }}
                                                    className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-muted/30 text-sm"
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <WeekIcon />
                                                        <span>{t('week') || 'Semana'}</span>
                                                    </div>
                                                    {viewMode === 'week' && <Check className="h-4 w-4 text-green-500" />}
                                                </button>

                                                <button
                                                    onClick={() => { setViewMode('month'); }}
                                                    className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-muted/30 text-sm"
                                                >
                                                    <div className="flex items-center gap-3">
                                                        <MonthIcon />
                                                        <span>{t('month') || 'Mes'}</span>
                                                    </div>
                                                    {viewMode === 'month' && <Check className="h-4 w-4 text-green-500" />}
                                                </button>
                                            </div>
                                        </div>
                                    </PopoverContent>
                                </Popover>
                            </div>

                            {/* Status Filters - desktop */}
                            <div className="hidden min-[969px]:flex flex-wrap gap-1">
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
                                            {t(status.toLowerCase())}
                                        </Button>
                                    );
                                })}
                            </div>

                            {/* Status Filters - mobile: single filter icon with dropdown */}
                            <div className="block min-[969px]:hidden relative">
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
                                        <div className="w-48 max-[425px]:w-44 max-[395px]:w-42 max-[375px]:w-40 max-[320px]:w-36 bg-background border border-border rounded-md shadow-md">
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
                                                        className="w-full flex items-center justify-between gap-2 px-3 py-2 hover:bg-muted/30 text-sm max-[425px]:px-2 max-[375px]:px-2 max-[320px]:px-1 max-[320px]:text-xs"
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
                        </div>
                    </div>

                    {/* Calendar Headers - Vista condicional */}
                    {viewMode === 'day' && (
                        <div className="rounded-lg border border-border bg-background shadow-md min-[969px]:mr-[calc(16rem+0.5rem)] xl:mr-[calc(18rem+1rem)] min-[1320px]:mr-[calc(18rem+1rem)] mt-4">
                            <div className="px-4 py-3 flex justify-between items-center">
                                <span className="text-sm font-medium text-foreground">
                                    {format(currentDate, 'EEEE d MMMM', { locale: dateLocale })}
                                </span>
                                <span className="text-sm text-muted-foreground">
                                    {(() => {
                                        const schedule = getBusinessScheduleForDay(currentDate);
                                        return schedule
                                            ? (schedule.closed
                                                ? t('closed')
                                                : `${t('schedule_label')}: ${schedule.open} - ${schedule.close}`)
                                            : t('no_schedule');
                                    })()}
                                </span>
                            </div>
                        </div>
                    )}

                    {viewMode === 'week' && (
                        <div className="rounded-lg border border-border bg-background shadow-md min-[969px]:mr-[calc(16rem+0.5rem)] xl:mr-[calc(18rem+1rem)] min-[1320px]:mr-[calc(18rem+1rem)] mt-4">
                            <div className="flex">
                                {/* Empty space for time column */}
                                <div className="w-12 lg:w-16 xl:w-20 flex-shrink-0"></div>
                                {/* Day headers */}
                                <div className="flex flex-1">
                                    {(() => {
                                        const weekStart = startOfWeek(currentDate, { locale: dateLocale });
                                        const weekEnd = endOfWeek(currentDate, { locale: dateLocale });
                                        const days = eachDayOfInterval({ start: weekStart, end: weekEnd });
                                        return days.map((day, index) => (
                                            <div 
                                                key={day.toISOString()} 
                                                className="flex-1 px-2 py-2 text-center text-sm font-medium cursor-pointer transition-colors hover:bg-muted/50 max-[375px]:px-1 max-[320px]:px-1 max-[320px]:text-xs"
                                                onClick={() => {
                                                    setCurrentDate(day);
                                                    setViewMode('day');
                                                }}
                                            >
                                                <div className="text-muted-foreground text-xs">
                                                    <span className="hidden sm:inline">{format(day, 'EEEE', { locale: dateLocale })}</span>
                                                    <span className="sm:hidden">{format(day, 'EEEEE', { locale: dateLocale })}</span>
                                                </div>
                                                <div className="text-lg font-semibold text-foreground max-[425px]:text-base max-[375px]:text-sm max-[320px]:text-xs">{format(day, 'd', { locale: dateLocale })}</div>
                                            </div>
                                        ));
                                    })()}
                                </div>
                            </div>
                        </div>
                    )}

                    {viewMode === 'month' && (
                        <div className="rounded-lg border border-border bg-background shadow-md min-[969px]:mr-[calc(16rem+0.5rem)] xl:mr-[calc(18rem+1rem)] min-[1320px]:mr-[calc(18rem+1rem)] mt-4">
                            <div className="grid grid-cols-7 gap-0">
                                {[t('monday'), t('tuesday'), t('wednesday'), t('thursday'), t('friday'), t('saturday'), t('sunday')].map((day) => (
                                    <div key={day} className="px-2 py-2 text-center text-sm font-medium text-muted-foreground">
                                        <span className="hidden sm:inline">{day}</span>
                                        <span className="sm:hidden">{day.charAt(0)}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Main Content Area */}
                <div className="flex-1 pt-0 pb-8 px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14 w-full">
                    <div className="flex gap-2 sm:gap-4 w-full max-w-full">
                        {/* Calendar View - Left Side */}
                        <div className="flex-1 flex flex-col min-w-0 max-w-full">
                            {viewMode === 'day' && renderDayView()}
                            {viewMode === 'week' && renderWeekView()}
                            {viewMode === 'month' && renderMonthView()}
                        </div>

                    {/* Right Sidebar - Mini Calendar & Appointment Details */}
                    <div className="hidden min-[969px]:block w-64 xl:w-72 flex-shrink-0">
                        <div className="fixed top-[180px] right-4 sm:right-4 md:right-4 xl:right-[2.5rem] 2xl:right-[3.5rem] w-64 xl:w-72 z-30 space-y-4">
                        {/* Mini Calendar */}
                            <Card className="flex-shrink-0">
                                <CardContent className="p-2 sm:p-3 md:p-4 flex justify-center">
                                    <Calendar
                                        mode="single"
                                        selected={miniCalendarDate}
                                        onSelect={handleMiniCalendarDate}
                                        month={miniCalendarDate}
                                        onMonthChange={setMiniCalendarDate}
                                        locale={dateLocale}
                                    />
                                </CardContent>
                            </Card>

                            {/* Appointment Details Panel */}
                            {selectedAppointment && (
                                <Card className="flex-shrink-0">
                                    <CardContent className="p-2 sm:p-3 md:p-4 relative">
                                        <button
                                            onClick={() => setSelectedAppointment(null)}
                                            className="absolute top-2 right-2 sm:top-3 sm:right-3 md:top-4 md:right-4 text-muted-foreground hover:text-foreground"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                        <div className="space-y-4 pl-2 pr-4 py-2 sm:pl-3 sm:pr-5 sm:py-3 md:pl-4 md:pr-6 md:py-4">
                                            {/* Client Name */}
                                            <div>
                                                <h3 className="font-bold text-lg leading-relaxed">{selectedAppointment.client_name}</h3>
                                            </div>

                                            {/* Phone */}
                                            {selectedAppointment.client_phone_number && (
                                                <div className="flex items-center gap-2 leading-relaxed">
                                                    <Phone className="h-4 w-4 text-muted-foreground" />
                                                    <span className="text-sm">{formatPhoneNumber(selectedAppointment.client_phone_number)}</span>
                                                </div>
                                            )}

                                            {/* Email */}
                                            {selectedAppointment.client_email && (
                                                <div className="flex items-center gap-2 leading-relaxed">
                                                    <Mail className="h-4 w-4 text-muted-foreground" />
                                                    <span className="text-sm truncate">{selectedAppointment.client_email}</span>
                                                </div>
                                            )}

                                            {/* Date */}
                                            <div className="flex items-center gap-2 leading-relaxed">
                                                <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                                                <span className="text-sm">{format(new Date(selectedAppointment.appt_date + 'T00:00:00'), 'd MMM yyyy', { locale: dateLocale })}</span>
                                            </div>

                                            {/* Time */}
                                            <div className="flex items-center gap-2 leading-relaxed">
                                                <Clock className="h-4 w-4 text-muted-foreground" />
                                                <span className="text-sm">{selectedAppointment.start_time} - {selectedAppointment.end_time}</span>
                                            </div>

                                            {/* Notes */}
                                            {selectedAppointment.notes && (
                                                <div className="flex items-start gap-2 leading-relaxed">
                                                    <FileText className="h-4 w-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                                                    <span className="text-sm">{selectedAppointment.notes}</span>
                                                </div>
                                            )}

                                            {/* Status */}
                                            <div className="leading-relaxed">
                                                <p className="text-sm text-muted-foreground mb-2">{t('status') || 'Estado'}</p>
                                                {(() => {
                                                    const apptDateTime = new Date(selectedAppointment.appt_date + 'T' + selectedAppointment.start_time + ':00');
                                                    const isPastCompleted = selectedAppointment.status === 'Completed' && apptDateTime < now;
                                                    const showBadge = selectedAppointment.status === 'Cancelled' || isPastCompleted;
                                                    if (showBadge) {
                                                        return (
                                                            <div>
                                                                <Badge className={cn('capitalize', getStatusColor(selectedAppointment.status))}>
                                                                    {t(selectedAppointment.status.toLowerCase())}
                                                                </Badge>
                                                            </div>
                                                        );
                                                    }

                                                    return (
                                                        <Select value={selectedAppointment.status} onValueChange={(newStatus) => {
                                                            if (newStatus !== selectedAppointment.status) {
                                                                handleStatusChange(selectedAppointment, newStatus);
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

                                            {/* Edit Button */}
                                            {(() => {
                                                // Hide edit for Cancelled and for Completed appointments that are already past
                                                const apptDateTime = new Date(selectedAppointment.appt_date + 'T' + selectedAppointment.start_time + ':00');
                                                const canEdit = selectedAppointment.status !== 'Cancelled' && !(selectedAppointment.status === 'Completed' && apptDateTime < now);
                                                return canEdit ? (
                                                    <div className="flex justify-end pt-2">
                                                        <div className="flex items-center">
                                                            <Tooltip>
                                                                <TooltipTrigger asChild>
                                                                    <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => setShowEditModal(true)}>
                                                                        <Edit2 className="h-4 w-4" />
                                                                    </Button>
                                                                </TooltipTrigger>
                                                                <TooltipContent>
                                                                    {t('edit') || 'Editar'}
                                                                </TooltipContent>
                                                            </Tooltip>
                                                            {user?.role === 'admin' && (
                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                            <Button size="icon" variant="outline" className="h-8 w-8 ml-2" onClick={() => { setAppointmentToDelete(selectedAppointment); setShowDeleteModal(true); }}>
                                                                                <Trash2 className="h-4 w-4 text-destructive" />
                                                                            </Button>
                                                                        </TooltipTrigger>
                                                                    <TooltipContent>
                                                                        {t('delete') || 'Eliminar'}
                                                                    </TooltipContent>
                                                                </Tooltip>
                                                            )}
                                                        </div>
                                                    </div>
                                                ) : null;
                                            })()}
                                        </div>
                                    </CardContent>
                                </Card>
                            )}
                        </div>
                    </div>
                </div>
            </div>

                {/* Modals */}
                {showCreateModal && (
                    <CreateAppointmentModal
                        open={showCreateModal}
                        onOpenChange={handleCreateModalOpenChange}
                        initialDate={initialApptDate}
                        initialTime={initialApptTime}
                        initialDuration={initialApptDuration}
                        openedFromCalendar={openedFromCal}
                        onSuccess={async () => {
                                                        const newList = await fetchAppointments();
                                                        setShowCreateModal(false);
                                                        setOpenedFromCal(false);
                                                        try {
                                                            queryClient.invalidateQueries({ queryKey: ['appointments'] });
                                                            queryClient.invalidateQueries({ queryKey: ['recentClients'] });
                                                        } catch (e) {
                                                            console.debug('QueryClient invalidate error', e);
                                                        }
                        }}
                    />
                )}
                {selectedAppointment && (
                    <CreateAppointmentModal
                        open={showEditModal}
                        onOpenChange={setShowEditModal}
                        editingAppointment={{
                            id: selectedAppointment.id,
                            client_id: selectedAppointment.client_id,
                            client_name: selectedAppointment.client_name,
                            client_phone: selectedAppointment.client_phone_number || '',
                            appt_date: selectedAppointment.appt_date,
                            appt_hour: selectedAppointment.start_time,
                            status: selectedAppointment.status,
                            notes: selectedAppointment.notes || '',
                            appt_duration: selectedAppointment.duration,
                        }}
                        onSuccess={async () => {
                                                        const newList = await fetchAppointments();
                                                        // Refresh the selectedAppointment details if it exists in the new list
                                                        if (selectedAppointment && newList && newList.length > 0) {
                                                            const updated = newList.find(a => a.id === selectedAppointment.id);
                                                            if (updated) setSelectedAppointment(updated);
                                                        }
                                                        setShowEditModal(false);
                                                        try {
                                                            queryClient.invalidateQueries({ queryKey: ['appointments'] });
                                                            queryClient.invalidateQueries({ queryKey: ['recentClients'] });
                                                        } catch (e) {
                                                            console.debug('QueryClient invalidate error', e);
                                                        }
                        }}
                    />
                )}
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
                <DeleteAppointmentModal
                    open={showDeleteModal}
                    onOpenChange={setShowDeleteModal}
                    appointment={appointmentToDelete ? {
                        id: appointmentToDelete.id,
                        client_name: appointmentToDelete.client_name,
                        appt_date: appointmentToDelete.appt_date,
                        appt_hour: appointmentToDelete.start_time,
                    } : null}
                    onConfirm={async () => {
                        if (!appointmentToDelete) return;
                        try {
                            const response = await appointmentsApi.deleteAppointment(
                                user?.id || 'uuid',
                                user?.full_name || 'User',
                                user?.role || 'admin',
                                businessInfo?.id || '...',
                                businessInfo?.business_name || '...',
                                appointmentToDelete.client_id,
                                appointmentToDelete.client_name,
                                appointmentToDelete.id
                            );
                            if (response.success && response.data?.action === 'completed' && response.data?.success === true) {
                                setAppointments((prev) => prev.filter(a => a.id !== appointmentToDelete.id));
                                setSelectedAppointment(null);
                                setAppointmentToDelete(null);
                                setShowDeleteModal(false);
                                try {
                                    queryClient.invalidateQueries({ queryKey: ['appointments'] });
                                    queryClient.invalidateQueries({ queryKey: ['recentClients'] });
                                } catch (e) {
                                    console.debug('QueryClient invalidate error', e);
                                }
                                toast.success(
                                    <div className="flex items-center gap-2">
                                        <CheckCircle className="h-5 w-5 text-green-600" />
                                        <span>{t('appointment_deleted') || 'Cita eliminada'}</span>
                                    </div>
                                );
                            } else {
                                toast.error(response.error || 'Error deleting appointment');
                            }
                        } catch (error) {
                            console.error('Error deleting appointment:', error);
                            toast.error(t('error'));
                        }
                    }}
                />
                <AlertDialog open={showStatusChangeModal} onOpenChange={setShowStatusChangeModal}>
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>{t('confirm_status_change') || 'Confirmar cambio de estado'}</AlertDialogTitle>
                            <AlertDialogDescription>
                                {(() => {
                                    const fromStatus = appointmentToChangeStatus?.appointment.status || '';
                                    const toStatus = appointmentToChangeStatus?.newStatus || '';
                                    const template = t('confirm_status_change_desc');
                                    // Replace placeholders {from} and {to} in the translation string
                                    if (template && template !== 'confirm_status_change_desc') {
                                        return template.replace('{from}', t(fromStatus.toLowerCase())).replace('{to}', t(toStatus.toLowerCase()));
                                    }

                                    // Fallback localized templates
                                    const langFallback = language === 'es'
                                        ? `¿Estás seguro de que quieres cambiar el estado de ${t(fromStatus.toLowerCase())} a ${t(toStatus.toLowerCase())}?`
                                        : language === 'fr'
                                            ? `Êtes-vous sûr de vouloir changer le statut de ${t(fromStatus.toLowerCase())} à ${t(toStatus.toLowerCase())} ?`
                                            : `Are you sure you want to change the status from ${t(fromStatus.toLowerCase())} to ${t(toStatus.toLowerCase())}?`;

                                    return langFallback;
                                })()}
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                            <AlertDialogCancel onClick={() => setAppointmentToChangeStatus(null)}>{t('cancel')}</AlertDialogCancel>
                            <AlertDialogAction onClick={executeStatusChange}>{t('confirm')}</AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>

                {/* Appointment Details Modal - For screens < 910px */}
                {selectedAppointment && (
                    <AlertDialog open={showDetailsModal} onOpenChange={setShowDetailsModal}>
                        <AlertDialogContent className="max-w-md rounded-lg overflow-hidden">
                            <div ref={detailsModalRef}>
                                <AlertDialogHeader>
                                    <div className="flex items-start justify-between w-full">
                                        <AlertDialogTitle className="text-xl">{selectedAppointment.client_name}</AlertDialogTitle>
                                        <button
                                            onClick={() => setShowDetailsModal(false)}
                                            className="text-muted-foreground hover:text-foreground ml-4"
                                            aria-label={t('close') || 'Cerrar'}
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>
                                </AlertDialogHeader>
                                <div className="space-y-4 py-2">
                                    {/* Phone */}
                                    {selectedAppointment.client_phone_number && (
                                        <div className="flex items-center gap-2">
                                            <Phone className="h-4 w-4 text-muted-foreground" />
                                            <span className="text-sm">{formatPhoneNumber(selectedAppointment.client_phone_number)}</span>
                                        </div>
                                    )}

                                    {/* Email */}
                                    {selectedAppointment.client_email && (
                                        <div className="flex items-center gap-2">
                                            <Mail className="h-4 w-4 text-muted-foreground" />
                                            <span className="text-sm truncate">{selectedAppointment.client_email}</span>
                                        </div>
                                    )}

                                    {/* Date */}
                                    <div className="flex items-center gap-2">
                                        <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                                        <span className="text-sm">{format(new Date(selectedAppointment.appt_date + 'T00:00:00'), 'd MMM yyyy', { locale: dateLocale })}</span>
                                    </div>

                                    {/* Time */}
                                    <div className="flex items-center gap-2">
                                        <Clock className="h-4 w-4 text-muted-foreground" />
                                        <span className="text-sm">{selectedAppointment.start_time} - {selectedAppointment.end_time}</span>
                                    </div>

                                    {/* Notes */}
                                    {selectedAppointment.notes && (
                                        <div className="flex items-start gap-2">
                                            <FileText className="h-4 w-4 text-muted-foreground flex-shrink-0 mt-0.5" />
                                            <span className="text-sm">{selectedAppointment.notes}</span>
                                        </div>
                                    )}

                                    {/* Status */}
                                    <div>
                                        <p className="text-sm text-muted-foreground mb-2">{t('status') || 'Estado'}</p>
                                        {(() => {
                                            const apptDateTime = new Date(selectedAppointment.appt_date + 'T' + selectedAppointment.start_time + ':00');
                                            const isPastCompleted = selectedAppointment.status === 'Completed' && apptDateTime < now;
                                            const showBadge = selectedAppointment.status === 'Cancelled' || isPastCompleted;
                                            if (showBadge) {
                                                return (
                                                    <div>
                                                        <Badge className={cn('capitalize', getStatusColor(selectedAppointment.status))}>
                                                            {t(selectedAppointment.status.toLowerCase())}
                                                        </Badge>
                                                    </div>
                                                );
                                            }

                                            return (
                                                <Select value={selectedAppointment.status} onValueChange={(newStatus) => {
                                                    if (newStatus !== selectedAppointment.status) {
                                                        handleStatusChange(selectedAppointment, newStatus);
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
                                <AlertDialogFooter className="mt-3 sm:mt-0 flex-col sm:flex-row gap-2">
                                    {(() => {
                                        const apptDateTime = new Date(selectedAppointment.appt_date + 'T' + selectedAppointment.start_time + ':00');
                                        const canEdit = selectedAppointment.status !== 'Cancelled' && !(selectedAppointment.status === 'Completed' && apptDateTime < now);
                                        return canEdit ? (
                                            <Button variant="outline" onClick={() => {
                                                setShowDetailsModal(false);
                                                setShowEditModal(true);
                                            }} className="w-full sm:w-auto">
                                                <Edit2 className="mr-2 h-4 w-4" />
                                                {t('edit') || 'Editar'}
                                            </Button>
                                        ) : null;
                                    })()}
                                    {user?.role === 'admin' && (
                                        <Button variant="destructive" onClick={() => {
                                            setAppointmentToDelete(selectedAppointment);
                                            setShowDeleteModal(true);
                                        }} className="w-full sm:w-auto">
                                            <Trash2 className="mr-2 h-4 w-4" />
                                            {t('delete') || 'Eliminar'}
                                        </Button>
                                    )}
                                </AlertDialogFooter>
                            </div>
                        </AlertDialogContent>
                    </AlertDialog>
                )}
        </AppLayout>
    );
}
