import { useState, useEffect } from 'react';
import { Plus, Trash2, Copy, ChevronDown, ChevronUp, Edit, Image, AlertTriangle, Calendar as CalendarIcon, Check, CheckCircle, Eye, EyeOff } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useApp, useTranslation, translations } from '@/contexts/AppContext';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

import { settingsApi } from '@/lib/api';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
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
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { toast } from '@/components/ui/sonner';
import { cn, formatPhoneNumber, getAvatarBg, getAvatarUrl } from '@/lib/utils';
import { format } from 'date-fns';
import { es, enUS, fr } from 'date-fns/locale';

interface Break {
  start: string;
  end: string;
}

interface DaySchedule {
  open: string;
  close: string;
  breaks: Break[];
  closed: boolean;
}

interface BlockedDay {
  id: string;
  start_date: string | null;
  end_date: string | null;
  allDay: boolean;
  start: string | null;
  end: string | null;
  isRecurring: boolean;
  reason: string;
}

interface BusinessUser {
  id: string;
  user_id?: string;
  full_name: string;
  email: string;
  role: 'admin' | 'staff';
  active: boolean;
  avatar_url?: string;
  language?: string;
  theme?: string;
  created_at?: string;
}

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Mexico_City',
  'America/Bogota',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Madrid',
  'Asia/Tokyo',
  'Asia/Shanghai',
];
const DURATION_OPTIONS = [15, 20, 30, 45, 50, 60, 90, 120];

export default function SettingsPage() {
  const { user, businessInfo, language, theme, setBusinessInfo } = useApp();
  const t = useTranslation();
  const normalizeLang = (l?: string) => {
    if (!l) return 'en';
    const code = l.toLowerCase();
    if (code.startsWith('es')) return 'es';
    if (code.startsWith('fr')) return 'fr';
    if (code.startsWith('en')) return 'en';
    return 'en';
  };
  const dateLocale = language === 'es' ? es : language === 'fr' ? fr : enUS;

  const noBlockedImg = theme === 'dark' ? '/assets/no-quick-slots-dark.svg' : '/assets/no-quick-slots.svg';

  const formatBlockedDate = (blocked: BlockedDay) => {
    try {
      const getFormatted = (dateStr: string, isRecurring: boolean) => {
        if (isRecurring) {
          const [month, day] = dateStr.split('-');
          const d = new Date(new Date().getFullYear(), parseInt(month) - 1, parseInt(day));
          return format(d, 'd MMMM', { locale: dateLocale });
        } else {
          const d = new Date(dateStr + 'T00:00:00');
          return format(d, 'd MMMM yyyy', { locale: dateLocale });
        }
      };

      if (!blocked.start_date) return '';

      const start = getFormatted(blocked.start_date, blocked.isRecurring);
      if (blocked.end_date) {
        const end = getFormatted(blocked.end_date, blocked.isRecurring);
        return `${start} - ${end}`;
      }
      return start;
    } catch (err) {
      console.error('Error formatting blocked date:', err);
      return '';
    }
  };
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // General Settings
  const [businessName, setBusinessName] = useState('');
  const [timezone, setTimezone] = useState('');
  const [businessLang, setBusinessLang] = useState('es');
  // Phone split into country code + number (like ClientModal)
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

  const initialPhoneData = () => {
    if (businessInfo?.phone_number) {
      for (const c of COUNTRY_CODES) {
        if (businessInfo.phone_number.startsWith(c.code)) {
          return { code: c.code, number: businessInfo.phone_number.slice(c.code.length).trim() };
        }
      }
    }
    return { code: '+1', number: '' };
  };

  const [phoneData, setPhoneData] = useState(initialPhoneData());
  const [defaultDuration, setDefaultDuration] = useState('30');
  const [additionalDurations, setAdditionalDurations] = useState<number[]>([]);
  const [maxAdvance, setMaxAdvance] = useState('7');

  // Schedules
  const [schedules, setSchedules] = useState<Record<string, DaySchedule>>({});
  const [expandedDays, setExpandedDays] = useState<string[]>([]);
  const [showCopyModal, setShowCopyModal] = useState(false);
  const [openBlockedDatePicker, setOpenBlockedDatePicker] = useState(false);
  const [copySourceDay, setCopySourceDay] = useState<string>('');
  const [copyTargetDays, setCopyTargetDays] = useState<string[]>([]);

  // Blocked Days
  const [blockedDays, setBlockedDays] = useState<BlockedDay[]>([]);

  // Pagination for blocked days
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 40;
  const totalPages = Math.max(1, Math.ceil(blockedDays.length / itemsPerPage));
  const paginatedBlockedDays = blockedDays.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const [showBlockedDayForm, setShowBlockedDayForm] = useState(false);
  const [editingBlockedDay, setEditingBlockedDay] = useState<BlockedDay | null>(null);
  const [newBlockedDay, setNewBlockedDay] = useState<Partial<BlockedDay>>({
    allDay: true,
    isRecurring: false,
    reason: '',
    start_date: undefined,
    end_date: undefined,
  });
  const [showDeleteBlockedDayConfirm, setShowDeleteBlockedDayConfirm] = useState(false);
  const [pendingBlockedDayDelete, setPendingBlockedDayDelete] = useState<string | null>(null);

  // Users
  const [users, setUsers] = useState<BusinessUser[]>([]);
  const [showUserForm, setShowUserForm] = useState(false);
  const [newUser, setNewUser] = useState<{ full_name: string; email: string; password?: string; role: 'admin' | 'staff'; avatar_url?: string }>({
    full_name: '',
    email: '',
    password: '',
    role: 'staff'
  });

  // Confirmation dialogs
  const [showStatusConfirm, setShowStatusConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [pendingUserAction, setPendingUserAction] = useState<{ userId: string; action: 'toggle' | 'delete'; currentActive?: boolean } | null>(null);

  // Password visibility
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, []);

  useEffect(() => {
    if (defaultDuration) {
      const durationNum = parseInt(defaultDuration);
      if (!isNaN(durationNum) && !additionalDurations.includes(durationNum)) {
        setAdditionalDurations(prev => [...prev, durationNum].sort((a, b) => a - b));
      }
    }
  }, [defaultDuration]);

  const fetchSettings = async () => {
    setIsLoading(true);
    try {
      // Fetch business info from Supabase
      const { data: businessData, error: businessError } = await supabase
        .from('business_info')
        .select('*')
        .limit(1)
        .single();

      if (businessError) {
        console.error('Error fetching business info:', businessError);
        toast.error(t('error'));
        return;
      }

      if (businessData) {
        setBusinessName(businessData.business_name || '');
        setTimezone(businessData.time_zone || 'America/New_York');
        setBusinessLang(businessData.lenguage || 'es');
        // populate phoneData split (code + number)
        if (businessData.phone_number) {
          let found = false;
          for (const c of COUNTRY_CODES) {
            if (businessData.phone_number.startsWith(c.code)) {
              setPhoneData({ code: c.code, number: businessData.phone_number.slice(c.code.length).trim() });
              found = true;
              break;
            }
          }
          if (!found) {
            setPhoneData({ code: '+1', number: businessData.phone_number });
          }
        } else {
          setPhoneData(initialPhoneData());
        }
        setDefaultDuration(businessData.appt_duration || '30');
        setAdditionalDurations(businessData.additional_appt_durations || []);
        setMaxAdvance(businessData.max_advance_time || '7');

        // Load and normalize schedules from business_info (ensure all days present)
        const defaultSchedules: Record<string, DaySchedule> = {
          monday: { open: '08:00', close: '17:00', breaks: [{ start: '12:00', end: '13:00' }], closed: false },
          tuesday: { open: '08:00', close: '17:00', breaks: [{ start: '12:00', end: '13:00' }], closed: false },
          wednesday: { open: '08:00', close: '16:00', breaks: [{ start: '12:00', end: '13:00' }], closed: false },
          thursday: { open: '08:00', close: '17:00', breaks: [{ start: '12:00', end: '13:00' }], closed: true },
          friday: { open: '08:00', close: '17:00', breaks: [{ start: '12:00', end: '13:00' }], closed: false },
          saturday: { open: '09:00', close: '14:00', breaks: [], closed: false },
          sunday: { open: '', close: '', breaks: [], closed: true },
        };

        const rawSchedules = businessData.schedules || {};
        const normalizedSchedules: Record<string, DaySchedule> = {};
        DAYS.forEach((d) => {
          const src = rawSchedules[d] || {};
          normalizedSchedules[d] = {
            open: typeof src.open === 'string' ? src.open : defaultSchedules[d].open,
            close: typeof src.close === 'string' ? src.close : defaultSchedules[d].close,
            breaks: Array.isArray(src.breaks) ? src.breaks : defaultSchedules[d].breaks,
            closed: typeof src.closed === 'boolean' ? src.closed : defaultSchedules[d].closed,
          };
        });

        setSchedules(normalizedSchedules);

        // Load blocked days
        if (businessData.blocked_day) {
          setBlockedDays(businessData.blocked_day);
        }
      }

      // Fetch users from business_users table
      const { data: usersData, error: usersError } = await supabase
        .from('business_users')
        .select('*');

      if (!usersError && usersData) {
        setUsers(usersData.map((u: any) => ({
          id: u.id,
          user_id: u.user_id,
          full_name: u.full_name,
          email: u.email,
          role: u.role,
          active: u.active,
          avatar_url: u.avatar_url,
        })));
      }
    } catch (error) {
      console.error('Error fetching settings:', error);
      toast.error(t('error'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveGeneral = async () => {
    if (!user || !businessInfo) return;
    setIsSaving(true);
    // Validate required fields (business name and phone)
    const selectedLang = normalizeLang(language || businessLang || user?.language || businessInfo?.language);
    const missingFields: string[] = [];
    if (!businessName || businessName.trim() === '') missingFields.push(translations[selectedLang]?.business_name || t('business_name'));
    const fullPhoneCheck = `${phoneData.code}${phoneData.number}`.trim();
    if (!fullPhoneCheck) missingFields.push(translations[selectedLang]?.business_phone || t('business_phone'));
    if (missingFields.length > 0) {
      const fieldsStr = missingFields.join(', ');
      const template = translations[selectedLang]?.please_fill_fields || t('please_fill_fields') || 'Please fill: {fields}';
      const msg = template.replace('{fields}', fieldsStr);
      toast.error(msg, { icon: <AlertTriangle className="h-5 w-5 text-orange-500" /> });
      setIsSaving(false);
      return;
    }

    // Validate phone number format (E.164-ish length check) before saving
    const fullPhoneCheckDigits = `${phoneData.code}${phoneData.number}`.replace(/\D/g, '');
    if (fullPhoneCheckDigits.length < 7 || fullPhoneCheckDigits.length > 15) {
      const invalidMsg = translations[selectedLang]?.invalid_phone_number || t('invalid_phone_number');
      toast.warning(
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-orange-500" />
          <span>{invalidMsg}</span>
        </div>,
        { position: 'bottom-right' }
      );
      setIsSaving(false);
      return;
    }

    // Validate maxAdvance is greater than zero
    const maxAdvanceNum = parseInt(maxAdvance as any, 10);
    if (isNaN(maxAdvanceNum) || maxAdvanceNum <= 0) {
      const msg = translations[selectedLang]?.max_advance_required || t('max_advance_required');
      toast.error(msg, { icon: <AlertTriangle className="h-5 w-5 text-orange-500" /> });
      setIsSaving(false);
      return;
    }
    try {
      const fullPhone = `${phoneData.code}${phoneData.number}`;
      const response = await settingsApi.updateConfiguration(
        user.id,
        user.full_name,
        user.role,
        businessInfo.id,
        businessName,
        timezone,
        businessLang,
        fullPhone,
        defaultDuration,
        additionalDurations,
        maxAdvance
      );

      if (response.success && response.data?.success) {
        const selectedLang = normalizeLang(language || businessLang || user?.language || businessInfo?.language);
        const msg = translations[selectedLang]?.settings_saved || t('settings_saved');
        toast.success(msg);
      } else {
        throw new Error(response.error || 'Error updating configuration');
      }
    } catch (error) {
      console.error('Error saving settings:', error);
      toast.error(t('error'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveSchedules = async () => {
    if (!user || !businessInfo) return;

    // Validate that all open days have start and end times
    const hasMissingHours = DAYS.some((day) => {
      const schedule = schedules[day];
      return !schedule.closed && (!schedule.open || !schedule.close);
    });

    if (hasMissingHours) {
      toast(
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-orange-500" />
          <span>{t('fill_all_hours')}</span>
        </div>,
        { position: 'bottom-right' }
      );
      return;
    }

    // Validate time ranges
    for (const day of DAYS) {
      const schedule = schedules[day];
      if (!schedule.closed) {
        if (schedule.open && schedule.close && schedule.open >= schedule.close) {
          toast(
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-orange-500" />
              <span>{t('invalid_time_range')}</span>
            </div>,
            { position: 'bottom-right' }
          );
          return;
        }
        for (const brk of schedule.breaks) {
          if (brk.start >= brk.end) {
            toast(
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-orange-500" />
                <span>{t('invalid_time_range')}</span>
              </div>,
              { position: 'bottom-right' }
            );
            return;
          }
          if (brk.start < schedule.open || brk.end > schedule.close) {
            toast(
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-orange-500" />
                <span>{t('break_outside_hours')}</span>
              </div>,
              { position: 'bottom-right' }
            );
            return;
          }
        }

        // Check for overlapping breaks
        const sortedBreaks = [...schedule.breaks].sort((a, b) => a.start.localeCompare(b.start));
        for (let i = 0; i < sortedBreaks.length - 1; i++) {
          if (sortedBreaks[i].end > sortedBreaks[i + 1].start) {
            toast(
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-orange-500" />
                <span>{t('breaks_overlap')}</span>
              </div>,
              { position: 'bottom-right' }
            );
            return;
          }
        }
      }
    }

    setIsSaving(true);
    try {
      // Send payload to n8n
      const response = await settingsApi.updateWorkingHours(
        user.id,
        user.full_name,
        user.role,
        businessInfo.id,
        businessInfo.business_name,
        schedules
      );

      if (response.success && response.data?.success) {
        const selectedLang = normalizeLang(language || businessLang || user?.language || businessInfo?.language);
        const msg = translations[selectedLang]?.schedules_saved || t('schedules_saved');
        toast.success(msg, { icon: <CheckCircle className="h-5 w-5 text-green-600" /> });
      } else {
        throw new Error(response.error || 'Error updating schedules');
      }
    } catch (error) {
      console.error('Error saving schedules:', error);
      toast.error(t('error'));
    } finally {
      setIsSaving(false);
    }
  };

  const toggleDayExpanded = (day: string) => {
    setExpandedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const updateSchedule = (day: string, field: keyof DaySchedule, value: any) => {
    setSchedules((prev) => ({
      ...prev,
      [day]: { ...prev[day], [field]: value },
    }));
  };

  const addBreak = (day: string) => {
    setSchedules((prev) => ({
      ...prev,
      [day]: {
        ...prev[day],
        breaks: [...prev[day].breaks, { start: '12:00', end: '13:00' }],
      },
    }));
  };

  const removeBreak = (day: string, index: number) => {
    setSchedules((prev) => ({
      ...prev,
      [day]: {
        ...prev[day],
        breaks: prev[day].breaks.filter((_, i) => i !== index),
      },
    }));
  };

  const openCopyModal = (sourceDay: string) => {
    setCopySourceDay(sourceDay);
    setCopyTargetDays([]);
    setShowCopyModal(true);
  };

  const handleCopySchedule = () => {
    if (copyTargetDays.length === 0) {
      toast.error(
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-orange-500" />
          <span>{t('select_days_to_copy')}</span>
        </div>,
        { position: 'bottom-right' }
      );
      return;
    }

    const source = schedules[copySourceDay];
    setSchedules((prev) => {
      const updated = { ...prev };
      copyTargetDays.forEach((day) => {
        updated[day] = { ...source };
      });
      return updated;
    });
    setShowCopyModal(false);
    toast.success(t('schedule_copied'));
  };

  const handleAddBlockedDay = () => {
    if (!newBlockedDay.start_date) {
      toast.error(
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-orange-500" />
          <span>{t('select_date_required')}</span>
        </div>,
        { position: 'bottom-right' }
      );
      return;
    }

    // Validate time range if NOT all day (only for single days)
    const isRange = !!newBlockedDay.end_date;
    if (!newBlockedDay.allDay && !isRange) {
      if (!newBlockedDay.start || !newBlockedDay.end) {
        toast(t('fill_start_end_time'), {
          icon: <AlertTriangle className="h-5 w-5 text-orange-500" />,
        });
        return;
      }

      if (newBlockedDay.start > newBlockedDay.end) {
        toast(t('invalid_time_range'), {
          icon: <AlertTriangle className="h-5 w-5 text-orange-500" />,
        });
        return;
      }
    }

    // Determine values based on recurring status
    let finalStartDate: string | null = null;
    let finalEndDate: string | null = null;

    if (newBlockedDay.isRecurring) {
      // If recurring, we need month_day (MM-DD)
      const extractMonthDay = (dateStr: string) => {
        const parts = dateStr.split('-');
        return parts.length === 3 ? `${parts[1]}-${parts[2]}` : dateStr;
      };
      finalStartDate = extractMonthDay(newBlockedDay.start_date);
      finalEndDate = newBlockedDay.end_date ? extractMonthDay(newBlockedDay.end_date) : null;
    } else {
      // Not recurring: keep full date
      finalStartDate = newBlockedDay.start_date;
      finalEndDate = newBlockedDay.end_date || null;
    }

    // Check for overlaps
    const isOverlapping = blockedDays.some(b => {
      if (b.id === (editingBlockedDay?.id)) return false;

      // Normalize dates
      const start1 = b.start_date!;
      const end1 = b.end_date || start1;
      const start2 = finalStartDate!;
      const end2 = finalEndDate || start2;

      // 1. Same recurrence type: Check standard overlap
      if (b.isRecurring === !!newBlockedDay.isRecurring) {
        return start1 <= end2 && end1 >= start2;
      }

      // 2. Mixed: New one is recurring, existing is fixed
      // The user wants to ALLOW this.
      if (newBlockedDay.isRecurring && !b.isRecurring) {
        return false;
      }

      // 3. Mixed: New one is fixed, existing is recurring
      // BLOCK if the fixed date falls inside the recurring range.
      if (!newBlockedDay.isRecurring && b.isRecurring) {
        const getMMDD = (d: string) => {
          const parts = d.split('-');
          return parts.length === 3 ? `${parts[1]}-${parts[2]}` : d;
        };

        const fixStartMMDD = getMMDD(start2);
        const fixEndMMDD = getMMDD(end2);

        // Check if the fixed date's MM-DD overlaps with the recurring MM-DD range
        return start1 <= fixEndMMDD && end1 >= fixStartMMDD;
      }

      return false;
    });

    if (isOverlapping) {
      toast(
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-orange-500" />
          <span>{t('blocked_day_already_exists')}</span>
        </div>,
        { position: 'bottom-right' }
      );
      return;
    }

    const blocked: BlockedDay = {
      id: editingBlockedDay?.id || crypto.randomUUID(),
      start_date: finalStartDate,
      end_date: finalEndDate,
      allDay: isRange ? true : (newBlockedDay.allDay ?? true),
      start: (isRange || newBlockedDay.allDay) ? null : (newBlockedDay.start || null),
      end: (isRange || newBlockedDay.allDay) ? null : (newBlockedDay.end || null),
      isRecurring: newBlockedDay.isRecurring ?? false,
      reason: newBlockedDay.reason || '',
    };

    // Prepare the updated list for state
    let updatedList: BlockedDay[];
    if (editingBlockedDay) {
      updatedList = blockedDays.map((b) => b.id === blocked.id ? blocked : b);
    } else {
      updatedList = [...blockedDays, blocked];
    }

    // Optimistically update state
    setBlockedDays(updatedList);
    setNewBlockedDay({
      allDay: true,
      isRecurring: false,
      reason: '',
      start_date: undefined,
      end_date: undefined
    });
    setEditingBlockedDay(null);
    setShowBlockedDayForm(false);

    // Send to n8n
    if (user && businessInfo) {
      const actionType = editingBlockedDay ? 'update-blocked_days' : 'blocked_day_added';

      // Send the updated list directly, including the new UUID
      settingsApi.updateBlockedDays(
        user.id,
        user.full_name,
        user.role,
        businessInfo.id,
        updatedList,
        actionType,
        editingBlockedDay?.id
      ).then(response => {
        if (response.success && response.data?.success) {
            const selectedLang = normalizeLang(language || businessLang || user?.language || businessInfo?.language);
            const key = editingBlockedDay ? 'blocked_day_updated' : 'blocked_day_added';
            const msg = translations[selectedLang]?.[key] || t(key);
            toast.success(msg, { icon: <CheckCircle className="h-5 w-5 text-green-600" /> });
            // Propagate blocked days to global business info so other pages (calendar/dashboard)
            // update immediately without a manual reload.
            try {
              if (businessInfo && setBusinessInfo) {
                setBusinessInfo({ ...businessInfo, blocked_day: updatedList });
              }
              // Also notify any listeners
              try { window.dispatchEvent(new CustomEvent('neat:dataChanged')); } catch (e) { /* ignore */ }
            } catch (e) {
              console.debug('Failed to propagate blocked days to businessInfo', e);
            }
          } else {
          console.error('Error syncing blocked days:', response.error);
          toast.error(t('error'));
        }
      }).catch(err => {
        console.error('Error calling updateBlockedDays:', err);
        toast.error(t('error'));
      });
    } else {
      const selectedLang = normalizeLang(language || businessLang || user?.language || businessInfo?.language);
      const key = editingBlockedDay ? 'blocked_day_updated' : 'blocked_day_added';
      const msg = translations[selectedLang]?.[key] || t(key);
      toast.success(msg, { icon: <CheckCircle className="h-5 w-5 text-green-600" /> });
    }
  };

  const handleEditBlockedDay = (blocked: BlockedDay) => {
    setEditingBlockedDay(blocked);

    const currentYear = new Date().getFullYear();
    const parseDate = (dateStr: string | null, isRecurring: boolean) => {
      if (!dateStr) return undefined;
      if (isRecurring) {
        return `${currentYear}-${dateStr}`;
      }
      return dateStr;
    };

    setNewBlockedDay({
      start_date: parseDate(blocked.start_date, blocked.isRecurring),
      end_date: parseDate(blocked.end_date, blocked.isRecurring),
      allDay: blocked.allDay,
      start: blocked.start || undefined,
      end: blocked.end || undefined,
      isRecurring: blocked.isRecurring,
      reason: blocked.reason,
    });
    setShowBlockedDayForm(false);
  };

  const renderBlockedDayForm = (isInline?: boolean) => {
    const isRange = !!newBlockedDay.end_date;

    return (
      <div className={cn("p-4 border rounded-lg space-y-4 bg-muted/30", isInline ? "mb-0" : "mb-6")}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>{t('date')}</Label>
            <Popover open={openBlockedDatePicker} onOpenChange={setOpenBlockedDatePicker}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className="w-full justify-start text-left font-normal dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700"
                >
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {newBlockedDay.start_date
                    ? (newBlockedDay.end_date
                      ? `${format(new Date(newBlockedDay.start_date + 'T00:00:00'), 'PP', { locale: dateLocale })} - ${format(new Date(newBlockedDay.end_date + 'T00:00:00'), 'PP', { locale: dateLocale })}`
                      : format(new Date(newBlockedDay.start_date + 'T00:00:00'), 'PPP', { locale: dateLocale }))
                    : t('select_date')}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="range"
                  selected={{
                    from: newBlockedDay.start_date ? new Date(newBlockedDay.start_date + 'T00:00:00') : undefined,
                    to: newBlockedDay.end_date ? new Date(newBlockedDay.end_date + 'T00:00:00') : undefined
                  }}
                  onSelect={(range) => {
                    const fromStr = range?.from ? format(range.from, 'yyyy-MM-dd') : undefined;
                    let toStr = range?.to ? format(range.to, 'yyyy-MM-dd') : undefined;

                    if (fromStr && toStr && fromStr === toStr) {
                      toStr = undefined;
                    }

                    setNewBlockedDay((prev) => ({
                      ...prev,
                      start_date: fromStr,
                      end_date: toStr,
                      allDay: toStr ? true : prev.allDay
                    }));
                    if (toStr) {
                      setOpenBlockedDatePicker(false);
                    }
                  }}
                  disabled={false}
                />
              </PopoverContent>
            </Popover>
          </div>
          <div className="space-y-2">
            <Label>{t('reason')}</Label>
            <Input
              value={newBlockedDay.reason || ''}
              onChange={(e) =>
                setNewBlockedDay((prev) => ({ ...prev, reason: e.target.value }))
              }
              placeholder={t('reason_placeholder')}
            />
          </div>
        </div>
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <Switch
              checked={newBlockedDay.allDay}
              onCheckedChange={(checked) =>
                setNewBlockedDay((prev) => ({ ...prev, allDay: checked }))
              }
              disabled={isRange}
            />
            <Label className={cn(isRange && "opacity-50")}>{t('all_day')}</Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              checked={newBlockedDay.isRecurring}
              onCheckedChange={(checked) =>
                setNewBlockedDay((prev) => ({ ...prev, isRecurring: checked }))
              }
            />
            <Label>{t('recurring')}</Label>
          </div>
        </div>
        {!newBlockedDay.allDay && !isRange && (
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>{t('from')}</Label>
              <Input
                type="time"
                value={newBlockedDay.start || ''}
                onChange={(e) =>
                  setNewBlockedDay((prev) => ({ ...prev, start: e.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>{t('to')}</Label>
              <Input
                type="time"
                value={newBlockedDay.end || ''}
                onChange={(e) =>
                  setNewBlockedDay((prev) => ({ ...prev, end: e.target.value }))
                }
              />
            </div>
          </div>
        )}
          <div className="flex justify-end gap-2">
          {isInline ? (
            <Button variant="outline" size="sm" onClick={() => setEditingBlockedDay(null)}>
              {t('cancel')}
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setShowBlockedDayForm(false)}>
              {t('cancel')}
            </Button>
          )}
          <Button size="sm" className="gradient-primary text-primary-foreground" onClick={handleAddBlockedDay}>
            {t('save')}
          </Button>
        </div>
      </div>
    );
  };

  const handleDeleteBlockedDay = (id: string) => {
    setPendingBlockedDayDelete(id);
    setShowDeleteBlockedDayConfirm(true);
  };

  const confirmDeleteBlockedDay = () => {
    if (!pendingBlockedDayDelete) return;

    const updatedList = blockedDays.filter((b) => b.id !== pendingBlockedDayDelete);
    setBlockedDays(updatedList);

    // Send update to n8n
    if (user && businessInfo) {
      settingsApi.updateBlockedDays(
        user.id,
        user.full_name,
        user.role,
        businessInfo.id,
        updatedList,
        'delete-blocked_days',
        pendingBlockedDayDelete
      ).then(response => {
        if (response.success && response.data?.success) {
          toast.success(t('blocked_day_deleted'));
          try {
            if (businessInfo && setBusinessInfo) setBusinessInfo({ ...businessInfo, blocked_day: updatedList });
            try { window.dispatchEvent(new CustomEvent('neat:dataChanged')); } catch (e) { /* ignore */ }
          } catch (e) { console.debug('Failed to propagate blocked days after delete', e); }
        } else {
          console.error('Error syncing deleted blocked day:', response.error);
          toast.error(t('error'));
        }
      }).catch(err => {
        console.error('Error calling updateBlockedDays:', err);
        toast.error(t('error'));
      });
    } else {
      toast.success(t('blocked_day_deleted'));
    }

    setShowDeleteBlockedDayConfirm(false);
    setPendingBlockedDayDelete(null);
  };

  const handleAddUser = async () => {
    if (!newUser.full_name || !newUser.email || !newUser.password) {
      toast.error(t('complete_required_fields'));
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(newUser.email)) {
      toast(t('invalid_email'), {
        icon: <AlertTriangle className="h-5 w-5 text-orange-500" />,
      });
      return;
    }

    // Check for duplicate email
    if (users.some(u => u.email.toLowerCase() === newUser.email.toLowerCase())) {
      toast.error(t('email_already_registered'));
      return;
    }

    // Validate password
    const missingReqs: string[] = [];
    if (newUser.password.length < 8) missingReqs.push(t('password_min_length'));
    if (!/[A-Z]/.test(newUser.password)) missingReqs.push(t('password_uppercase'));
    if (!/[a-z]/.test(newUser.password)) missingReqs.push(t('password_lowercase'));
    if (!/[0-9]/.test(newUser.password)) missingReqs.push(t('password_number'));
    if (!/[!@#$%^&*(),.?":{}|<>]/.test(newUser.password)) missingReqs.push(t('password_special'));

    if (missingReqs.length > 0) {
      toast(`${t('password_missing_requirements')}${missingReqs.join(', ')}`, {
        icon: <AlertTriangle className="h-5 w-5 text-orange-500" />,
      });
      return;
    }

    try {
      // const loadingToast = toast.loading(t('saving'));

      const payload = {
        action: "new_user",
        user_id: user?.id,
        user_name: user?.full_name,
        user_role: user?.role,
        business_id: businessInfo?.id,
        business_name: businessInfo?.business_name || "",
        action_type: "create",
        category: "user",
        timestamp: new Date().toISOString(),
        local_date_iso: new Date().toLocaleString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        email: newUser.email,
        full_name: newUser.full_name,
        password: newUser.password,
        role: newUser.role,
        business_language: businessInfo?.language || 'es'
      };

      const response = await fetch('https://gesdr3.app.n8n.cloud/webhook/66352a0b-f632-4340-8278-f67473fd3f3c', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (data.action === "completed" && data.success === true) {
        // toast.dismiss(loadingToast);

        const newUserData: BusinessUser = {
          id: Date.now().toString(),
          ...newUser,
          active: true,
          theme: 'light',
          created_at: new Date().toISOString()
        };

        setUsers((prev) => [...prev, newUserData]);
        // Reset form should clean specific fields
        setNewUser({ full_name: '', email: '', role: 'staff', password: '' });
        setShowUserForm(false);
        const selectedLang = normalizeLang(language || businessLang || user?.language || businessInfo?.language);
        const msg = translations[selectedLang]?.user_created || t('user_created');
        toast.success(msg, { icon: <CheckCircle className="h-5 w-5 text-green-600" /> });
      } else {
        // toast.dismiss(loadingToast);
        toast.error(t('error'));
        console.error('N8N Validation Failed', data);
      }
    } catch (error) {
      console.error('Error creating user:', error);
      toast.error(t('error'));
    }
  };

  const initiateToggleUserActive = (userId: string, currentActive: boolean) => {
    setPendingUserAction({ userId, action: 'toggle', currentActive });
    setShowStatusConfirm(true);
  };

  const confirmToggleUserActive = async () => {
    if (!pendingUserAction) return;
    const { userId, currentActive } = pendingUserAction;

    // Find target user details
    const targetUser = users.find(u => u.id === userId);
    if (!targetUser) {
      toast.error(t('error'));
      return;
    }

    try {
      const payload = {
        action: "status_change",
        user_id: user?.id,
        user_name: user?.full_name,
        user_role: user?.role,
        business_id: businessInfo?.id,
        business_name: businessInfo?.business_name || "",
        action_type: "status_change",
        category: "user",
        timestamp: new Date().toISOString(),
        local_date_iso: new Date().toLocaleString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        full_name: targetUser.full_name,
        role: targetUser.role,
        target_user_id: targetUser.user_id || targetUser.id, // Fallback to id if user_id missing, but preferred user_id
        new_status: !currentActive
      };

      const response = await fetch('https://gesdr3.app.n8n.cloud/webhook/66352a0b-f632-4340-8278-f67473fd3f3c', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (data.action === "completed" && data.success === true) {
        // persist to supabase
        const { error } = await supabase
          .from('business_users')
          .update({ active: !currentActive })
          .eq('id', userId);

        if (error) throw error;

        setUsers((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, active: !u.active } : u))
        );

        toast.success(currentActive ? t('user_deactivated') : t('user_activated'));
      } else {
        toast.error(t('error'));
        console.error('N8N Validation Failed', data);
      }

    } catch (err: any) {
      console.error('Error updating user active state:', err);
      toast.error(err?.message || t('error'));
    } finally {
      setShowStatusConfirm(false);
      setPendingUserAction(null);
    }
  };

  const initiateDeleteUser = (userId: string) => {
    setPendingUserAction({ userId, action: 'delete' });
    setShowDeleteConfirm(true);
  };

  const confirmDeleteUser = async () => {
    if (!pendingUserAction || user?.role !== 'admin') return;
    const { userId } = pendingUserAction;

    // Find user details for the payload
    const userToDelete = users.find(u => u.id === userId);
    if (!userToDelete) {
      toast.error(t('error'));
      return;
    }

    try {
      // const loadingToast = toast.loading(t('processing'));

      const payload = {
        action: "delete_user",
        // user_id removed from top to avoid duplication/collision with target user_id
        admin_id: user?.id,
        user_name: user?.full_name,
        user_role: user?.role,
        business_id: businessInfo?.id,
        business_name: businessInfo?.business_name || "",
        action_type: "delete",
        category: "user",
        timestamp: new Date().toISOString(),
        local_date_iso: new Date().toLocaleString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        email: userToDelete.email,
        full_name: userToDelete.full_name,
        user_id: userToDelete.user_id
      };

      const response = await fetch('https://gesdr3.app.n8n.cloud/webhook/66352a0b-f632-4340-8278-f67473fd3f3c', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (data.action === "completed" && data.success === true) {
        // Proceed with Supabase deletion
        const { error } = await supabase
          .from('business_users')
          .delete()
          .eq('id', userId);

        if (error) throw error;

        setUsers((prev) => prev.filter((u) => u.id !== userId));
        // toast.dismiss(loadingToast);
        toast.success(t('user_deleted'));
      } else {
        // toast.dismiss(loadingToast);
        toast.error(t('error'));
        console.error('N8N Validation Failed', data);
      }
    } catch (err: any) {
      console.error('Error deleting user:', err);
      toast.error(err?.message || t('error'));
    } finally {
      setShowDeleteConfirm(false);
      setPendingUserAction(null);
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };



  const toggleDuration = (duration: number) => {
    const defaultDurNum = parseInt(defaultDuration as any, 10);
    setAdditionalDurations((prev) => {
      // Ensure the default duration cannot be deselected
      if (duration === defaultDurNum) {
        if (prev.includes(duration)) return prev;
        return [...prev, duration].sort((a, b) => a - b);
      }

      return prev.includes(duration) ? prev.filter((d) => d !== duration) : [...prev, duration].sort((a, b) => a - b);
    });
  };

  if (user?.role !== 'admin') {
    return (
      <AppLayout showSearch={false}>
        <div className="flex items-center justify-center h-[60vh]">
          <Card className="max-w-md">
            <CardContent className="p-8 text-center">
              <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl">🔒</span>
              </div>
              <h2 className="text-xl font-semibold mb-2">{t('access_restricted')}</h2>
              <p className="text-muted-foreground">
                {t('admin_only_access')}
              </p>
            </CardContent>
          </Card>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout showSearch={false} mainClassName="p-0" pageTitle={t('settings')}>
      <Tabs defaultValue="general" className="w-full">
        {/* Sticky Header Container */}
        <div className="sticky top-0 z-20 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14 pt-0 sm:pt-4 pb-2 flex flex-col gap-3">
          <div className="hidden sm:block">
            <h1 className="text-2xl md:text-3xl font-bold">{t('settings')}</h1>
          </div>
          <TabsList className="grid w-full grid-cols-2 lg:grid-cols-4">
            <TabsTrigger value="general">{t('general_settings')}</TabsTrigger>
            <TabsTrigger value="schedules">{t('working_hours')}</TabsTrigger>
            <TabsTrigger value="blocked">{t('blocked_days')}</TabsTrigger>
            <TabsTrigger value="users">{t('users')}</TabsTrigger>
          </TabsList>
        </div>

        {/* Content Area with consistent margins */}
        <div className="px-2 sm:px-3 md:px-2 xl:px-10 2xl:px-14 mt-6 pb-20">
          {/* General Settings */}
          <TabsContent value="general" className="mt-0">
            <div className="max-w-2xl mx-auto">
              <Card>
                  <CardHeader className="space-y-2 max-[767px]:space-y-0.5">
                  <CardTitle className="max-[767px]:text-lg">{t('general_settings')}</CardTitle>
                  <CardDescription className="mt-2 max-[767px]:mt-0.5">{t('general_settings_desc')}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {isLoading ? (
                    <div className="space-y-4">
                      {[...Array(6)].map((_, i) => (
                        <Skeleton key={i} className="h-10 w-full" />
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="space-y-0">
                        <Label htmlFor="businessName">{t('business_name')}</Label>
                          <Input
                            id="businessName"
                            value={businessName}
                            onChange={(e) => setBusinessName(e.target.value)}
                            className="text-sm"
                          />
                      </div>

                      <div className="space-y-0">
                        <Label htmlFor="timezone">{t('timezone')}</Label>
                        <Select value={timezone} onValueChange={setTimezone}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {TIMEZONES.map((tz) => (
                              <SelectItem key={tz} value={tz}>
                                {tz}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-0">
                        <Label htmlFor="businessLang">{t('language_setting')}</Label>
                        <Select value={businessLang} onValueChange={setBusinessLang}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="es">Español</SelectItem>
                            <SelectItem value="en">English</SelectItem>
                            <SelectItem value="fr">Français</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-0">
                        <Label htmlFor="phone">{t('business_phone')}</Label>
                        <div className="flex gap-2">
                          <Select value={phoneData.code} onValueChange={(v) => setPhoneData(prev => ({ ...prev, code: v }))}>
                            <SelectTrigger className="w-[110px]">
                              <SelectValue placeholder={t('country_code')} />
                            </SelectTrigger>
                            <SelectContent>
                              {COUNTRY_CODES.map((c) => (
                                <SelectItem key={c.code} value={c.code}>{c.displayDropdown}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Input
                            id="phone"
                            value={phoneData.number}
                            onChange={(e) => setPhoneData(prev => ({ ...prev, number: e.target.value }))}
                            className="flex-1 text-sm"
                          />
                        </div>
                      </div>

                      <div className="space-y-0">
                        <Label htmlFor="defaultDuration">{t('default_duration')} ({t('minutes')})</Label>
                        <Select value={defaultDuration} onValueChange={setDefaultDuration}>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {DURATION_OPTIONS.map((d) => (
                              <SelectItem key={d} value={d.toString()}>
                                {d} {t('minutes')}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-0">
                        <Label>{t('additional_durations')}</Label>
                        <div className="flex flex-wrap gap-2">
                          {(() => {
                            const defaultDurNum = parseInt(defaultDuration as any, 10);
                            return DURATION_OPTIONS.map((duration) => {
                              const isDefault = duration === defaultDurNum;
                              const selected = additionalDurations.includes(duration);
                              return (
                                <Button
                                  key={duration}
                                  variant={selected ? 'default' : 'outline'}
                                  size="sm"
                                  disabled={isDefault}
                                  onClick={() => { if (!isDefault) toggleDuration(duration); }}
                                >
                                  {duration} min
                                </Button>
                              );
                            });
                          })()}
                        </div>
                      </div>

                      <div className="space-y-0">
                        <Label htmlFor="maxAdvance">{t('max_advance')} ({t('months')})</Label>
                        <Input
                          id="maxAdvance"
                          type="number"
                          min="1"
                          max="365"
                          value={maxAdvance}
                          onChange={(e) => setMaxAdvance(e.target.value)}
                          className="text-sm"
                        />
                      </div>

                      <Button onClick={handleSaveGeneral} disabled={isSaving} className="gradient-primary text-primary-foreground w-full justify-center">
                        {isSaving ? t('loading') : t('save')}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Schedules */}
          <TabsContent value="schedules">
            <div className="max-w-2xl mx-auto">
              <Card>
                <CardHeader className="space-y-2 max-[767px]:space-y-0.5">
                  <CardTitle className="max-[767px]:text-lg">{t('working_hours')}</CardTitle>
                  <CardDescription className="mt-2 max-[767px]:mt-0.5">{t('working_hours_desc')}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {isLoading ? (
                    <div className="space-y-4">
                      {[...Array(7)].map((_, i) => (
                        <Skeleton key={i} className="h-16 w-full" />
                      ))}
                    </div>
                  ) : (
                    <>
                      {DAYS.map((day) => (
                        <Collapsible
                          key={day}
                          open={expandedDays.includes(day)}
                          onOpenChange={() => toggleDayExpanded(day)}
                        >
                          <div className="border rounded-lg">
                            <CollapsibleTrigger asChild>
                              <div className="flex items-center justify-between p-4 cursor-pointer hover:bg-muted/50">
                                <div className="flex items-center gap-4">
                                  <span className="font-medium capitalize">{t(day)}</span>
                                  {schedules[day]?.closed ? (
                                    <Badge variant="secondary">{t('closed')}</Badge>
                                  ) : (
                                    <span className="text-sm text-muted-foreground">
                                      {schedules[day]?.open} - {schedules[day]?.close}
                                    </span>
                                  )}
                                </div>
                                {expandedDays.includes(day) ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </div>
                            </CollapsibleTrigger>
                            <CollapsibleContent>
                              <div className="p-4 pt-0 space-y-4 border-t">
                                <div className="flex items-center gap-4 mt-4">
                                  <Switch
                                    checked={!schedules[day]?.closed}
                                    onCheckedChange={(checked) =>
                                      updateSchedule(day, 'closed', !checked)
                                    }
                                  />
                                  <Label className="dark:text-slate-100">{t('open')}</Label>
                                </div>

                                {!schedules[day]?.closed && (
                                  <>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                      <div className="space-y-2">
                                        <Label>{t('opening')}</Label>
                                        <Input
                                          type="time"
                                          value={schedules[day]?.open || ''}
                                          onChange={(e) =>
                                            updateSchedule(day, 'open', e.target.value)
                                          }
                                        />
                                      </div>
                                      <div className="space-y-2">
                                        <Label>{t('closing')}</Label>
                                        <Input
                                          type="time"
                                          value={schedules[day]?.close || ''}
                                          onChange={(e) =>
                                            updateSchedule(day, 'close', e.target.value)
                                          }
                                        />
                                      </div>
                                    </div>

                                    <div className="space-y-2">
                                      <div className="flex items-center justify-between">
                                        <Label>{t('breaks')}</Label>
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          onClick={() => addBreak(day)}
                                        >
                                          <Plus className="h-4 w-4 mr-1" />
                                          {t('add_break')}
                                        </Button>
                                      </div>
                                      {schedules[day]?.breaks.map((brk, idx) => (
                                        <div key={idx} className="flex flex-wrap items-center gap-2">
                                          <Input
                                            type="time"
                                            value={brk.start}
                                            onChange={(e) => {
                                              const newBreaks = [...schedules[day].breaks];
                                              newBreaks[idx].start = e.target.value;
                                              updateSchedule(day, 'breaks', newBreaks);
                                            }}
                                            className="w-24 sm:w-32"
                                          />
                                          <span>-</span>
                                          <Input
                                            type="time"
                                            value={brk.end}
                                            onChange={(e) => {
                                              const newBreaks = [...schedules[day].breaks];
                                              newBreaks[idx].end = e.target.value;
                                              updateSchedule(day, 'breaks', newBreaks);
                                            }}
                                            className="w-24 sm:w-32"
                                          />
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="text-destructive hover:text-destructive hover:bg-destructive/10 dark:text-red-400 dark:hover:bg-red-900/20"
                                            onClick={() => removeBreak(day, idx)}
                                          >
                                            <Trash2 className="h-4 w-4" />
                                          </Button>
                                        </div>
                                      ))}
                                    </div>

                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => openCopyModal(day)}
                                    >
                                      <Copy className="h-4 w-4 mr-1" />
                                      {t('copy_to_other_days')}
                                    </Button>
                                  </>
                                )}
                              </div>
                            </CollapsibleContent>
                          </div>
                        </Collapsible>
                      ))}

                      <Button onClick={handleSaveSchedules} disabled={isSaving} className="gradient-primary text-primary-foreground w-full justify-center">
                        {isSaving ? t('loading') : t('save')}
                      </Button>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Blocked Days */}
          <TabsContent value="blocked">
            <div className="max-w-2xl mx-auto">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div className="space-y-2 max-[767px]:space-y-0.5">
                    <CardTitle className="max-[767px]:text-lg">{t('blocked_days')}</CardTitle>
                    <CardDescription className="mt-1 max-[767px]:mt-0.5">{t('blocked_days_desc')}</CardDescription>
                  </div>
                  <div className="hidden sm:flex">
                    <Button className="gradient-primary text-primary-foreground" onClick={() => {
                      setEditingBlockedDay(null);
                      setNewBlockedDay({
                        allDay: true,
                        isRecurring: false,
                        reason: '',
                        start_date: undefined,
                        end_date: undefined
                      });
                      setShowBlockedDayForm(true);
                    }}>
                      {t('plus_add')}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {showBlockedDayForm && renderBlockedDayForm()}

                  <div className="space-y-2">
                    {blockedDays.length === 0 ? (
                      <div className="p-8 text-center">
                        <div className="flex flex-col items-center justify-center pt-6 pb-6 text-center">
                          <div className="mt-4 mb-4 mx-auto max-w-[140px] sm:max-w-[180px] md:max-w-[220px] lg:max-w-[260px]">
                            <img src={noBlockedImg} alt="no blocked days" className="h-[178px] w-auto object-top mx-auto" />
                          </div>
                          <div className="text-sm md:text-base font-medium mt-3">No blocked days yet.</div>
                          <p className="text-xs md:text-sm text-muted-foreground mt-2 max-w-xs md:max-w-md md:whitespace-nowrap">Blocked days will appear here automatically for management.</p>
                        </div>
                      </div>
                    ) : (
                      <>
                        {paginatedBlockedDays.map((blocked, index) => (
                          <Card
                              key={blocked.id}
                              className="card-hover animate-slide-up shadow-sm border"
                              style={{ animationDelay: `${index * 50}ms` }}
                            >
                            <CardContent className="p-1 md:p-2">
                              <div className="flex items-center justify-between">
                                <div className="space-y-0 w-full">
                                  <div className="flex items-center gap-2">
                                    <div className="font-medium">
                                      {formatBlockedDate(blocked)}
                                    </div>
                                    <div className="flex gap-2 max-[525px]:hidden">
                                      {blocked.allDay && <Badge variant="secondary" className="text-xs px-2 py-0.5 h-auto leading-tight break-words">{t('all_day')}</Badge>}
                                      {blocked.isRecurring && <Badge variant="outline" className="text-xs px-2 py-0.5 h-auto leading-tight break-words">{t('recurring')}</Badge>}
                                    </div>
                                  </div>

                                  {!blocked.allDay && blocked.start && blocked.end && (
                                    <div className="text-xs text-muted-foreground">
                                      {blocked.start.substring(0, 5)} - {blocked.end.substring(0, 5)}
                                    </div>
                                  )}

                                  {blocked.reason && (
                                    <div className="text-xs text-muted-foreground truncate">
                                      {blocked.reason}
                                    </div>
                                  )}
                                  {/* Badges moved below date/time on very small screens */}
                                  <div className="hidden max-[525px]:block mt-1">
                                    <div className="flex gap-2">
                                      {blocked.allDay && <Badge variant="secondary" className="text-xs px-2 py-0.5 h-auto leading-tight break-words">{t('all_day')}</Badge>}
                                      {blocked.isRecurring && <Badge variant="outline" className="text-xs px-2 py-0.5 h-auto leading-tight break-words">{t('recurring')}</Badge>}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex gap-2 ml-2">
                                  <TooltipProvider>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          onClick={() => handleEditBlockedDay(blocked)}
                                        >
                                          <Edit className="h-4 w-4" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        <p>{t('edit')}</p>
                                      </TooltipContent>
                                    </Tooltip>
                                  </TooltipProvider>
                                  <TooltipProvider>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="text-destructive hover:text-destructive hover:bg-destructive/10 dark:text-red-400 dark:hover:bg-red-900/20"
                                          onClick={() => handleDeleteBlockedDay(blocked.id)}
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        <p>{t('delete')}</p>
                                      </TooltipContent>
                                    </Tooltip>
                                  </TooltipProvider>
                                </div>
                              </div>
                              {editingBlockedDay?.id === blocked.id && (
                                <div className="mt-4 pt-4 border-t border-border">
                                  {renderBlockedDayForm(true)}
                                </div>
                              )}
                            </CardContent>
                          </Card>
                        ))}

                        {/* Pagination Footer */}
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mt-4">
                          <div className="text-sm text-muted-foreground">
                            {t('showing')} {((currentPage - 1) * itemsPerPage) + 1}–{Math.min(currentPage * itemsPerPage, blockedDays.length)} {t('of')} {blockedDays.length} {t('blocked_days')}
                          </div>
                          {totalPages > 1 && (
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
                              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                                <Button
                                  key={page}
                                  variant={currentPage === page ? 'default' : 'outline'}
                                  size="sm"
                                  onClick={() => setCurrentPage(page)}
                                  className="h-9 w-9 p-0"
                                >
                                  {page}
                                </Button>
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
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </CardContent>
              </Card>
              {/* Floating action button for mobile: add blocked day */}
              <div className="sm:hidden fixed bottom-4 right-4 z-50">
                <Button
                  aria-label={t('plus_add')}
                  onClick={() => {
                    setEditingBlockedDay(null);
                    setNewBlockedDay({
                      allDay: true,
                      isRecurring: false,
                      reason: '',
                      start_date: undefined,
                      end_date: undefined
                    });
                    setShowBlockedDayForm(true);
                  }}
                  className="w-14 h-14 p-0 rounded-full flex items-center justify-center shadow-lg gradient-primary text-primary-foreground"
                >
                  <Plus className="h-6 w-6" />
                </Button>
              </div>
            </div>
          </TabsContent>

          {/* Users */}
          <TabsContent value="users">
            <div className="max-w-2xl mx-auto">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div className="space-y-2 max-[767px]:space-y-0.5">
                    <CardTitle className="max-[767px]:text-lg">{t('users')}</CardTitle>
                    <CardDescription className="mt-1 max-[767px]:mt-0.5">{t('users_desc')}</CardDescription>
                  </div>
                  <div className="hidden sm:flex">
                    <Button className="gradient-primary text-primary-foreground" onClick={() => {
                      setNewUser({ full_name: '', email: '', role: 'staff', password: '' });
                      setShowPassword(false);
                      setShowUserForm(true);
                    }}>
                      {t('plus_new')}
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4 w-full">
                  {showUserForm && (
                    <div className="mb-6 p-4 border rounded-lg space-y-2 bg-muted/30">
                      <div className="space-y-2">
                        <div className="space-y-2">
                          <Label>{t('full_name')}</Label>
                          <Input
                            value={newUser.full_name}
                            onChange={(e) =>
                              setNewUser((prev) => ({ ...prev, full_name: e.target.value }))
                            }
                            autoComplete="off"
                          />
                          
                        </div>
                        <div className="space-y-2">
                          <Label>{t('email')}</Label>
                          <Input
                            type="email"
                            value={newUser.email}
                            onChange={(e) =>
                              setNewUser((prev) => ({ ...prev, email: e.target.value }))
                            }
                            autoComplete="off"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>{t('password')}</Label>
                          <div className="relative">
                            <Input
                              type={showPassword ? "text" : "password"}
                              value={newUser.password || ''}
                              onChange={(e) =>
                                setNewUser((prev) => ({ ...prev, password: e.target.value }))
                              }
                              className="pr-20"
                              autoComplete="new-password"
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                              onClick={() => setShowPassword(!showPassword)}
                            >
                              {showPassword ? (
                                <EyeOff className="h-4 w-4 text-muted-foreground" />
                              ) : (
                                <Eye className="h-4 w-4 text-muted-foreground" />
                              )}
                            </Button>
                            {newUser.password &&
                              newUser.password.length >= 8 &&
                              /[A-Z]/.test(newUser.password) &&
                              /[a-z]/.test(newUser.password) &&
                              /[0-9]/.test(newUser.password) &&
                              /[!@#$%^&*(),.?":{}|<>]/.test(newUser.password) && (
                                <div className="absolute right-10 top-1/2 -translate-y-1/2 text-green-500 animate-in fade-in zoom-in duration-300">
                                  <Check className="h-4 w-4" />
                                </div>
                              )}
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Label>{t('role')}</Label>
                          <Select
                            value={newUser.role}
                            onValueChange={(value: 'admin' | 'staff') =>
                              setNewUser((prev) => ({ ...prev, role: value }))
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="staff">{t('staff')}</SelectItem>
                              <SelectItem value="admin">{t('admin')}</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <Button variant="outline" onClick={() => setShowUserForm(false)}>
                          {t('cancel')}
                        </Button>
                        <Button
                          className="gradient-primary text-primary-foreground"
                          onClick={handleAddUser}
                        >
                          {t('save')}
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-3 w-full">
                    {users.map((u, index) => (
                      <Card key={u.id} className="card-hover animate-slide-up shadow-sm border w-full" style={{ animationDelay: `${index * 50}ms` }}>
                        <CardContent className="p-1 md:p-2">
                          <div className="flex items-center gap-3 md:grid md:grid-cols-[auto_1fr_auto] md:items-center md:gap-3">
                            <div className="flex-shrink-0">
                              <Avatar className="h-9 w-9 max-[320px]:h-8 max-[320px]:w-8">
                                <AvatarImage src={getAvatarUrl(u.avatar_url)} />
                                <AvatarFallback className={`${getAvatarBg(u.full_name)} text-white`}>
                                  {getInitials(u.full_name)}
                                </AvatarFallback>
                              </Avatar>
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex flex-col">
                                <div className="font-medium truncate text-sm">{u.full_name}</div>
                                <div className="text-xs text-muted-foreground truncate">{u.email}</div>

                                {/* Mobile-only: keep badge and switch under info on small screens */}
                                <div className="mt-2 md:hidden">
                                  <Badge
                                    className={u.role === 'admin' ? 'text-xs bg-blue-100 text-blue-800 border border-blue-400 shadow-md dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700 transition-colors duration-200' : 'text-xs bg-slate-200 text-slate-700 border border-slate-400 shadow-md dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-600 transition-colors duration-200'}
                                  >
                                    {u.role === 'admin' ? t('admin') : t('staff')}
                                  </Badge>
                                </div>

                                <div className="mt-2 md:hidden">
                                  <div className="flex items-center gap-3">
                                    <Switch
                                      checked={u.active}
                                      onCheckedChange={() => initiateToggleUserActive(u.id, u.active)}
                                    />
                                    <div className={`text-xs font-medium ${u.active ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}`}>{u.active ? t('active') : t('inactive')}</div>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Desktop-only controls: badge, switch+label (vertical), delete */}
                            <div className="hidden md:flex items-center gap-4">
                              <Badge
                                className={u.role === 'admin' ? 'text-xs bg-blue-100 text-blue-800 border border-blue-400 shadow-md dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700 transition-colors duration-200' : 'text-xs bg-slate-200 text-slate-700 border border-slate-400 shadow-md dark:bg-slate-800/60 dark:text-slate-300 dark:border-slate-600 transition-colors duration-200'}
                              >
                                {u.role === 'admin' ? t('admin') : t('staff')}
                              </Badge>

                              <div className="flex flex-col items-center">
                                <Switch
                                  checked={u.active}
                                  onCheckedChange={() => initiateToggleUserActive(u.id, u.active)}
                                />
                                <div className={`text-xs font-medium ${u.active ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'}`}>{u.active ? t('active') : t('inactive')}</div>
                              </div>

                              {u.id !== user?.id && (
                                <div>
                                  <TooltipProvider>
                                    <Tooltip>
                                      <TooltipTrigger asChild>
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          className="text-destructive hover:text-destructive hover:bg-destructive/10 dark:text-red-400 dark:hover:bg-red-900/20"
                                          onClick={() => initiateDeleteUser(u.id)}
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </Button>
                                      </TooltipTrigger>
                                      <TooltipContent>
                                        <p>{t('delete')}</p>
                                      </TooltipContent>
                                    </Tooltip>
                                  </TooltipProvider>
                                </div>
                              )}
                            </div>

                            {/* Keep original delete button for mobile only */}
                            <div className="flex-shrink-0 ml-2 md:hidden">
                              {u.id !== user?.id && (
                                <TooltipProvider>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="text-destructive hover:text-destructive hover:bg-destructive/10 dark:text-red-400 dark:hover:bg-red-900/20"
                                        onClick={() => initiateDeleteUser(u.id)}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      <p>{t('delete')}</p>
                                    </TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                  {/* Floating action button for mobile: new user */}
                  <div className="sm:hidden fixed bottom-4 right-4 z-50">
                    <Button
                      aria-label={t('plus_new')}
                      onClick={() => {
                        setNewUser({ full_name: '', email: '', role: 'staff', password: '' });
                        setShowPassword(false);
                        setShowUserForm(true);
                      }}
                      className="w-14 h-14 p-0 rounded-full flex items-center justify-center shadow-lg gradient-primary text-primary-foreground"
                    >
                      <Plus className="h-6 w-6" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </div>
      </Tabs>

      {/* Copy Schedule Modal */}
      <Dialog open={showCopyModal} onOpenChange={setShowCopyModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('copy_schedule')}</DialogTitle>
            <DialogDescription>
              {t('copy_schedule_desc')} - {t(copySourceDay)}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {DAYS.filter((d) => d !== copySourceDay).map((day) => (
              <div key={day} className="flex items-center gap-3">
                <Checkbox
                  id={`copy-${day}`}
                  checked={copyTargetDays.includes(day)}
                  onCheckedChange={(checked) => {
                    if (checked) {
                      setCopyTargetDays((prev) => [...prev, day]);
                    } else {
                      setCopyTargetDays((prev) => prev.filter((d) => d !== day));
                    }
                  }}
                />
                <Label htmlFor={`copy-${day}`} className="capitalize">{t(day)}</Label>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCopyModal(false)}>
              {t('cancel')}
            </Button>
            <Button className="gradient-primary text-primary-foreground" onClick={handleCopySchedule}>
              {t('save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Status Change Confirmation */}
      <AlertDialog open={showStatusConfirm} onOpenChange={setShowStatusConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('confirm_status_change')}</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingUserAction?.currentActive
                ? t('deactivate_user_warning')
                : t('activate_user_warning')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingUserAction(null)}>
              {t('cancel')}
            </AlertDialogCancel>
            <AlertDialogAction onClick={confirmToggleUserActive}>
              {t('confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete User Confirmation */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              {t('confirm_delete_user')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('delete_user_warning')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingUserAction(null)}>
              {t('cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteUser}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t('delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Blocked Day Confirmation */}
      <AlertDialog open={showDeleteBlockedDayConfirm} onOpenChange={setShowDeleteBlockedDayConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              {t('confirm_delete_blocked_day')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('delete_blocked_day_warning')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingBlockedDayDelete(null)}>
              {t('cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteBlockedDay}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t('delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout >
  );
}