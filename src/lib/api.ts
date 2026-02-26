// n8n Backend API integration
const N8N_WEBHOOK_URL = 'https://gesdr3.app.n8n.cloud/webhook/66352a0b-f632-4340-8278-f67473fd3f3c';

interface ApiRequest {
  action: string;
  user_id?: string;
  business_id?: string;
  [key: string]: any;
}

interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export async function callBackend<T = any>(request: ApiRequest): Promise<ApiResponse<T>> {
  try {
    console.log('🚀 Sending request to n8n:', {
      url: N8N_WEBHOOK_URL,
      payload: request,
    });

    const response = await fetch(N8N_WEBHOOK_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...request,
        local_date_iso: new Date().toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
    });

    console.log('✅ Response from n8n:', {
      status: response.status,
      statusText: response.statusText,
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ HTTP Error Response:', errorText);
      throw new Error(`HTTP error! status: ${response.status} - ${errorText}`);
    }

    // Try to safely parse JSON — some n8n webhooks may return an empty body.
    const text = await response.text();
    if (!text || text.trim() === '') {
      console.warn('⚠️ Empty response body from backend webhook', { url: N8N_WEBHOOK_URL });
      return { success: true, data: null };
    }

    try {
      const data = JSON.parse(text);
      console.log('📦 Response data:', data);
      return { success: true, data };
    } catch (err) {
      console.error('❌ Failed to parse JSON response from backend:', err, { text });
      return { success: false, error: 'Invalid JSON response from backend' };
    }
  } catch (error) {
    console.error('❌ API Error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('Error details:', {
      message: errorMessage,
      url: N8N_WEBHOOK_URL,
      timestamp: new Date().toISOString(),
    });
    return {
      success: false,
      error: errorMessage,
    };
  }
}

// Dashboard APIs
export const dashboardApi = {
  getStats: (userId: string, businessId: string, range: number = 7) =>
    callBackend({
      action: 'get_stats',
      user_id: userId,
      business_id: businessId,
      range,
    }),

  getAgenda: (userId: string, businessId: string, date: string) =>
    callBackend({
      action: 'get_agenda',
      user_id: userId,
      business_id: businessId,
      date,
    }),
};

// Clients APIs
export const clientsApi = {
  getClients: (userId: string, businessId: string, filters?: any) =>
    callBackend({
      action: 'get_clients',
      user_id: userId,
      business_id: businessId,
      ...filters,
    }),

  createClient: (userId: string, businessId: string, businessName: string, clientName: string, email: string, phoneNumber: string, notes: string, clientLanguage: string, userName: string, userRole: string, state: string = 'active') =>
    callBackend({
      action: 'new_client',
      user_id: userId,
      user_name: userName,
      user_role: userRole,
      business_id: businessId,
      business_name: businessName,
      client_name: clientName,
      email: email,
      phone_number: phoneNumber,
      notes: notes,
      client_language: clientLanguage,
      state: state,
      action_type: 'creation',
      category: 'client',
      timestamp: new Date().toISOString(),
    }),

  updateClient: (userId: string, businessId: string, businessName: string, clientId: string, clientName: string, email: string, phoneNumber: string, notes: string, clientLanguage: string, userName: string, userRole: string, state: string = 'active') =>
    callBackend({
      action: 'update_client',
      user_id: userId,
      user_name: userName,
      user_role: userRole,
      business_id: businessId,
      business_name: businessName,
      client_id: clientId,
      client_name: clientName,
      email: email,
      phone_number: phoneNumber,
      notes: notes,
      client_language: clientLanguage,
      state: state,
      action_type: 'update',
      category: 'client',
      timestamp: new Date().toISOString(),
    }),

  updateClientStatus: (userId: string, businessId: string, clientId: string, newState: string) =>
    callBackend({
      action: 'update_status',
      user_id: userId,
      business_id: businessId,
      client_id: clientId,
      new_state: newState,
    }),

  deleteClient: (userId: string, businessId: string, businessName: string, clientId: string, clientName: string, email: string, phoneNumber: string, notes: string, clientLanguage: string, state: string, userName: string, userRole: string) =>
    callBackend({
      action: 'delete_client',
      user_id: userId,
      user_name: userName,
      user_role: userRole,
      business_id: businessId,
      business_name: businessName,
      client_id: clientId,
      client_name: clientName,
      email: email,
      phone_number: phoneNumber,
      notes: notes,
      client_language: clientLanguage,
      state: state,
      action_type: 'delete',
      category: 'client',
      timestamp: new Date().toISOString(),
    }),

  exportClients: (userId: string, businessId: string, format: string, filters?: any) =>
    callBackend({
      action: 'export_data',
      user_id: userId,
      business_id: businessId,
      format,
      filters,
    }),
};

// Appointments APIs
export const appointmentsApi = {
  getAppointments: (userId: string, businessId: string, filters?: any) =>
    callBackend({
      action: 'get_appointments',
      user_id: userId,
      business_id: businessId,
      ...filters,
    }),

  getAvailableSlots: (userId: string, businessId: string, date: string, duration: number) =>
    callBackend({
      action: 'get_available_slots',
      user_id: userId,
      business_id: businessId,
      date,
      duration,
    }),

  createAppointment: (
    userId: string,
    userName: string,
    userRole: string,
    businessId: string,
    businessName: string,
    clientId: string,
    clientName: string,
    apptDate: string,
    apptHour: string,
    apptDuration: string,
    status: string,
    notes: string,
    apptDayWeek: string
  ) =>
    callBackend({
      action: 'new_appt',
      user_id: userId,
      user_name: userName,
      user_role: userRole,
      business_id: businessId,
      business_name: businessName,
      client_id: clientId,
      client_name: clientName,
      appt_date: apptDate,
      appt_hour: apptHour,
      appt_duration: apptDuration,
      status: status,
      notes: notes,
      appt_day_week: apptDayWeek,
      action_type: 'create',
      category: 'appointment',
      timestamp: new Date().toISOString(),
    }),

  updateAppointmentStatus: (userId: string, businessId: string, appointmentId: string, status: string) =>
    callBackend({
      action: 'update_appointment_status',
      user_id: userId,
      business_id: businessId,
      appointment_id: appointmentId,
      status,
    }),

  updateAppointment: (
    userId: string,
    userName: string,
    userRole: string,
    businessId: string,
    businessName: string,
    clientId: string,
    clientName: string,
    appointmentId: string,
    apptDate: string,
    apptHour: string,
    apptDuration: string,
    status: string,
    notes: string,
    apptDayWeek: string
  ) =>
    callBackend({
      action: 'update_appt',
      user_id: userId,
      user_name: userName,
      user_role: userRole,
      business_id: businessId,
      business_name: businessName,
      client_id: clientId,
      client_name: clientName,
      appt_id: appointmentId,
      appt_date: apptDate,
      appt_hour: apptHour,
      appt_duration: apptDuration,
      status,
      notes,
      appt_day_week: apptDayWeek,
      action_type: 'update',
      category: 'appointment',
      timestamp: new Date().toISOString(),
    }),

  cancelAppointment: (userId: string, businessId: string, appointmentId: string, reason?: string) =>
    callBackend({
      action: 'cancel_appointment',
      user_id: userId,
      business_id: businessId,
      appointment_id: appointmentId,
      reason,
    }),

  deleteAppointment: (
    userId: string,
    userName: string,
    userRole: string,
    businessId: string,
    businessName: string,
    clientId: string,
    clientName: string,
    appointmentId: string
  ) =>
    callBackend({
      action: 'delete_appt',
      user_id: userId,
      user_name: userName,
      user_role: userRole,
      business_id: businessId,
      business_name: businessName,
      client_id: clientId,
      client_name: clientName,
      appt_id: appointmentId,
      action_type: 'delete',
      category: 'appointment',
      timestamp: new Date().toISOString(),
    }),

  exportAppointments: (userId: string, businessId: string, format: string, filters?: any) =>
    callBackend({
      action: 'export_appointments',
      user_id: userId,
      business_id: businessId,
      format,
      filters,
    }),
};

// Calendar APIs
export const calendarApi = {
  getCalendarData: (userId: string, businessId: string, startDate: string, endDate: string) =>
    callBackend({
      action: 'get_calendar_data',
      user_id: userId,
      business_id: businessId,
      start_date: startDate,
      end_date: endDate,
    }),

  validateTimeSlot: (userId: string, businessId: string, date: string, startTime: string, endTime: string) =>
    callBackend({
      action: 'validate_time_slot',
      user_id: userId,
      business_id: businessId,
      date,
      start_time: startTime,
      end_time: endTime,
    }),
};

// Settings APIs
export const settingsApi = {
  getBusinessInfo: (userId: string, businessId: string) =>
    callBackend({
      action: 'get_business_info',
      user_id: userId,
      business_id: businessId,
    }),

  updateBusinessInfo: (userId: string, businessId: string, data: any) =>
    callBackend({
      action: 'update_business_info',
      user_id: userId,
      business_id: businessId,
      ...data,
    }),

  updateSchedules: (userId: string, businessId: string, schedules: any) =>
    callBackend({
      action: 'update_schedules',
      user_id: userId,
      business_id: businessId,
      schedules,
    }),



  getUsers: (userId: string, businessId: string) =>
    callBackend({
      action: 'get_users',
      user_id: userId,
      business_id: businessId,
    }),

  createUser: (userId: string, businessId: string, userData: any) =>
    callBackend({
      action: 'create_user',
      user_id: userId,
      business_id: businessId,
      ...userData,
    }),

  updateUser: (userId: string, businessId: string, targetUserId: string, userData: any) =>
    callBackend({
      action: 'update_user',
      user_id: userId,
      business_id: businessId,
      target_user_id: targetUserId,
      ...userData,
    }),

  deleteUser: (userId: string, businessId: string, targetUserId: string) =>
    callBackend({
      action: 'delete_user',
      user_id: userId,
      business_id: businessId,
      target_user_id: targetUserId,
    }),

  updateUserPreferences: (userId: string, businessId: string, language: string, theme: string) =>
    callBackend({
      action: 'update_user_preferences',
      user_id: userId,
      business_id: businessId,
      language,
      light: theme,
    }),

  updateConfiguration: (
    userId: string,
    userName: string,
    userRole: string,
    businessId: string,
    businessName: string,
    businessTimezone: string,
    businessLanguage: string,
    phoneNumber: string,
    apptDuration: string,
    additionalApptDurations: number[],
    maxAdvanceTime: string
  ) =>
    callBackend({
      action: 'Configuration update',
      user_id: userId,
      user_name: userName,
      user_role: userRole,
      business_id: businessId,
      business_name: businessName,
      business_timezone: businessTimezone,
      language: businessLanguage,
      phone_number: phoneNumber,
      appt_duration: apptDuration,
      additional_appt_durations: additionalApptDurations,
      max_advance_time: maxAdvanceTime,
      schedules: '',
      business_hours: '',
      appt_slots: '',
      blocked_day: [],
      action_type: 'update',
      category: 'configuration',
      timestamp: new Date().toISOString(),
    }),

  updateWorkingHours: (
    userId: string,
    userName: string,
    userRole: string,
    businessId: string,
    businessName: string,
    schedules: any
  ) =>
    callBackend({
      action: 'Configuration update',
      user_id: userId,
      user_name: userName,
      user_role: userRole,
      business_id: businessId,
      // Empty fields as requested
      business_name: '',
      business_timezone: '',
      language: '',
      phone_number: '',
      appt_duration: '',
      additional_appt_durations: '',
      max_advance_time: '',
      // Data
      schedules: schedules,
      business_hours: '',
      appt_slots: '',
      blocked_day: '',
      // Metadata
      action_type: 'update',
      category: 'configuration',
      timestamp: new Date().toISOString(),
    }),

  updateBlockedDays: (
    userId: string,
    userName: string,
    userRole: string,
    businessId: string,
    blockedDays: any[],
    actionType: string,
    blockedDayId?: string
  ) =>
    callBackend({
      action: 'Configuration update',
      user_id: userId,
      user_name: userName,
      user_role: userRole,
      business_id: businessId,
      action_type: actionType,
      category: 'configuration',
      timestamp: new Date().toISOString(),
      blocked_day_id: blockedDayId,

      // Empty fields as requested
      business_name: '',
      business_timezone: '',
      language: '',
      phone_number: '',
      appt_duration: '',
      additional_appt_durations: '',
      max_advance_time: '',
      schedules: '',
      business_hours: '',
      appt_slots: '',

      // Data
      blocked_day: blockedDays,
    }),
};

// Audit APIs
export const auditApi = {
  getAuditLogs: (userId: string, businessId: string, filters?: any) =>
    callBackend({
      action: 'get_audit_logs',
      user_id: userId,
      business_id: businessId,
      ...filters,
    }),
};

// Auth APIs
export const authApi = {
  login: (email: string, password: string) =>
    callBackend({
      action: 'login',
      email,
      password,
    }),
};
