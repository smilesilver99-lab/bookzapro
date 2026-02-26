import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getAvatarBg(name?: string) {
  const palette = [
    'bg-rose-500',
    'bg-amber-500',
    'bg-emerald-500',
    'bg-fuchsia-500',
    'bg-violet-500',
    'bg-lime-500',
    'bg-pink-500',
    'bg-amber-600',
  ];

  if (!name) return palette[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}
export function getAvatarColorClasses(name?: string) {
  const colors = [
    'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
    'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300',
    'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300',
    'bg-lime-100 text-lime-700 dark:bg-lime-900/30 dark:text-lime-300',
    'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
    'bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300',
    'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300',
    'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300',
    'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
    'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300',
    'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
    'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300',
    'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/30 dark:text-fuchsia-300',
    'bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-300',
    'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300',
  ];

  if (!name) return colors[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % colors.length;
  return colors[index];
}

// Grid templates for consistent header/row alignment
// For appointments: keep date/time/client/contact/status/actions with reasonable min widths
// but allow the `notes` column (5th) to shrink first by giving it a flexible max (`1fr`).
// Columns: date, time, client, contact, notes (flex), status, actions
// Use exact minimum pixel widths for the first three columns to prevent collapsing below requested values
// Keep status and actions columns with stricter minimums to avoid over-shrinking
export const APPOINTMENTS_GRID_COLUMNS = 'minmax(90.59px, 12%) minmax(105.69px, 14%) minmax(135.89px, 18%) minmax(100px, 16%) minmax(60px, 1fr) minmax(79px, 12%) minmax(38px, 6%)';

export const CLIENTS_GRID_COLUMNS = 'minmax(150px, 20%) minmax(133px, 15%) minmax(150px, 20%) minmax(60px, 8%) minmax(80px, 12%) minmax(150px, 18%) minmax(50px, 7%)';
export function formatPhoneNumber(phone?: string): string {
  if (!phone) return '';

  // Remove all non-digit characters except +
  const cleaned = phone.replace(/[^\d+]/g, '');

  // If empty after cleaning, return original
  if (!cleaned) return phone;

  let countryCode = '';
  let numberWithoutCode = '';
  let digitsOnly = cleaned.replace(/\+/g, '');

  // Determine country code
  if (cleaned.startsWith('+')) {
    // Has explicit country code
    if (digitsOnly.length >= 11) {
      // Likely has country code
      countryCode = digitsOnly.slice(0, -10);
      numberWithoutCode = digitsOnly.slice(-10);
    } else if (digitsOnly.length === 10) {
      // 10 digits with +, assume US
      countryCode = '1';
      numberWithoutCode = digitsOnly;
    } else {
      // Can't determine, return as-is with basic formatting
      return cleaned.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
    }
  } else {
    // No + sign
    if (digitsOnly.length === 10) {
      // Assume US/Canada
      countryCode = '1';
      numberWithoutCode = digitsOnly;
    } else if (digitsOnly.length === 11 && digitsOnly.startsWith('1')) {
      // US with leading 1
      countryCode = '1';
      numberWithoutCode = digitsOnly.slice(1);
    } else if (digitsOnly.length > 10) {
      // Try to extract country code
      countryCode = digitsOnly.slice(0, -10);
      numberWithoutCode = digitsOnly.slice(-10);
    } else {
      // Less than 10 digits, just format as-is
      if (digitsOnly.length >= 7) {
        return digitsOnly.replace(/(\d{3})(\d{4})/, '$1-$2');
      }
      return digitsOnly;
    }
  }

  // Format based on country code
  switch (countryCode) {
    case '1': // USA, Canada
      if (numberWithoutCode.length >= 10) {
        const areaCode = numberWithoutCode.slice(0, 3);
        const exchange = numberWithoutCode.slice(3, 6);
        const line = numberWithoutCode.slice(6, 10);
        return `+1 (${areaCode}) ${exchange}-${line}`;
      }
      break;

    case '34': // Spain
      if (numberWithoutCode.length >= 9) {
        const part1 = numberWithoutCode.slice(0, 3);
        const part2 = numberWithoutCode.slice(3, 6);
        const part3 = numberWithoutCode.slice(6, 9);
        return `+34 ${part1} ${part2} ${part3}`;
      }
      break;

    case '52': // Mexico
      if (numberWithoutCode.length >= 10) {
        const areaCode = numberWithoutCode.slice(0, 2);
        const part1 = numberWithoutCode.slice(2, 6);
        const part2 = numberWithoutCode.slice(6, 10);
        return `+52 ${areaCode} ${part1} ${part2}`;
      }
      break;

    case '33': // France
      if (numberWithoutCode.length >= 9) {
        const part1 = numberWithoutCode.slice(0, 1);
        const part2 = numberWithoutCode.slice(1, 3);
        const part3 = numberWithoutCode.slice(3, 5);
        const part4 = numberWithoutCode.slice(5, 7);
        const part5 = numberWithoutCode.slice(7, 9);
        return `+33 ${part1} ${part2} ${part3} ${part4} ${part5}`;
      }
      break;

    case '44': // UK
      if (numberWithoutCode.length >= 10) {
        const areaCode = numberWithoutCode.slice(0, 2);
        const part1 = numberWithoutCode.slice(2, 6);
        const part2 = numberWithoutCode.slice(6, 10);
        return `+44 ${areaCode} ${part1} ${part2}`;
      }
      break;

    case '49': // Germany
      if (numberWithoutCode.length >= 9) {
        const areaCode = numberWithoutCode.slice(0, 2);
        const part1 = numberWithoutCode.slice(2, 5);
        const part2 = numberWithoutCode.slice(5, 9);
        return `+49 ${areaCode} ${part1} ${part2}`;
      }
      break;

    default:
      // Default international format with spacing
      if (numberWithoutCode.length >= 10) {
        // Format as XXX XXX XXXX
        const part1 = numberWithoutCode.slice(0, 3);
        const part2 = numberWithoutCode.slice(3, 6);
        const part3 = numberWithoutCode.slice(6);
        return `+${countryCode} ${part1} ${part2} ${part3}`;
      } else {
        return `+${countryCode} ${numberWithoutCode}`;
      }
  }

  // Fallback: add spacing to make it readable
  if (numberWithoutCode.length >= 10) {
    const part1 = numberWithoutCode.slice(0, 3);
    const part2 = numberWithoutCode.slice(3, 6);
    const part3 = numberWithoutCode.slice(6);
    return `+${countryCode} ${part1} ${part2} ${part3}`;
  }
  return `+${countryCode} ${numberWithoutCode}`;
}

// Avatar caching logic to handle optimistic updates without corrupting DB state
const avatarCache = new Map<string, string>();

export function cacheAvatar(filename: string, blobUrl: string) {
  avatarCache.set(filename, blobUrl);
}

export function getAvatarUrl(avatarPath: string | undefined) {
  if (!avatarPath) return undefined;

  // Check cache first (for immediate optimistic updates)
  if (avatarCache.has(avatarPath)) {
    return avatarCache.get(avatarPath);
  }

  // If path is already a URL (e.g. from cache hits previously or mis-saved data), return it
  if (avatarPath.startsWith('http') || avatarPath.startsWith('blob:')) return avatarPath;

  // Construct Supabase Storage URL
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  return `${supabaseUrl}/storage/v1/object/public/user_avatar/${avatarPath}`;
}