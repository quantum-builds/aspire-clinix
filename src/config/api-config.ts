import { buildAppointmentQuery } from "@/dentallyHelpers/appointment";
import { ListAppointment } from "@/types/appointment";
import { AppointmentDateType } from "@/types/common";
import { toCamel, toSnake } from "@/utils/typeConventionConvertor";
import axios from "axios";

export const ENDPOINTS = {
  auth: {
    register: `/api/auth/register`,
    dentallyPatientRegister: "/oauth/authorize",
    getAToken: "/oauth/token",
  },

  patient: {
    getPatient: (email?: string) => `/api/patient?email=${email ?? null}`,
    getById: (id: string) => `/api/patient/${id}`,
    editPatient: `/api/patient`,
    Verification: "/api/patient/verify",
    familyMember: (familyId: string) =>
      `/api/patient/family-member?familyId=${familyId}`,
    getPatientByDentallyId: `/api/patient`,
    switchFamilyMember: `/api/patient/switch-family-member`,
  },

  dentist: {
    createDentist: "/api/referral-dentist",
    getDentist: `/api/referral-dentist`,
    editDentist: `/api/referral-dentist`,
    verification: "/api/practitioner/verify",
  },

  admin: {
    createAdmin: "/api/admin",
    getAdmin: "/api/admin",
    editAdmin: "/api/admin",
    verify: "/api/admin/verify",
  },

  plan: {
    getAll: "/api/plans",
    get: (id: string) => `/api/plans/${id}`,
    update: (id: string) => `/api/plans/${id}`,
    create: "/api/plans",
    delete: (id: string) => `/api/plans/${id}`,
  },

  discount: {
    getAll: "/api/discounts",
    get: (id: string) => `/api/discounts/${id}`,
    update: (id: string) => `/api/discounts/${id}`,
    create: "/api/discounts",
    delete: (id: string) => `/api/discounts/${id}`,
  },

  referralForm: {
    create: `/api/referrals`,
    getById: (id: string) => `/api/referrals/${id}`,
    get: `/api/referral`,
    update: (id: string) => `/api/referrals/${id}`,
    delete: (id: string) => `/api/referrals/${id}`,
  },

  referralRequest: {
    get: (
      statsOnly: boolean,
      page?: number,
      search?: string,
      on?: string,
      before?: string,
      after?: string,
      status?: string,
      pageType?: string,
      callStatus?: string,
    ) => {
      const params = new URLSearchParams({
        page: String(page ?? 1),
        search: search ?? "",
        on: on ?? "",
        before: before ?? "",
        after: after ?? "",
        status: status ?? "",
        "call-status": callStatus ?? "",
        "page-type": pageType ?? "",
        "stats-only": String(statsOnly),
      });

      return `/api/referral-requests?${params.toString()}`;
    },
    getById: (id: string) => `/api/referral-requests/${id}`,
    patch: (id: string) => `/api/referral-requests/${id}`,
    delete: (id: string) => `/api/referral-requests/${id}`,
    respond: (id: string) => `/api/referral-requests/${id}/respond`,
  },

  referrals: {
    patch: (id: string) => `/api/referrals/${id}`,
  },

  analytics: {
    referralTrend: (
      after?: string,
      before?: string,
      specialty?: string,
      practice?: string,
      interval?: string,
    ) => {
      const params = new URLSearchParams({
        after: after ?? "",
        before: before ?? "",
        specialty: specialty ?? "",
        practice: practice ?? "",
        interval: interval ?? "",
      });

      return `/api/analytics/referrals/trend?${params.toString()}`;
    },
    referralBreakdown: (
      after?: string,
      before?: string,
      specialty?: string,
      practice?: string,
    ) => {
      const params = new URLSearchParams({
        after: after ?? "",
        before: before ?? "",
        specialty: specialty ?? "",
        practice: practice ?? "",
      });

      return `/api/analytics/referrals/breakdown?${params.toString()}`;
    },
    topReferrers: (
      after?: string,
      before?: string,
      specialty?: string,
      practice?: string,
      limit?: number,
    ) => {
      const params = new URLSearchParams({
        after: after ?? "",
        before: before ?? "",
        specialty: specialty ?? "",
        practice: practice ?? "",
        limit: String(limit ?? 10),
      });

      return `/api/analytics/referrals/top-referrers?${params.toString()}`;
    },
  },

  email: {
    sendEmail: "/api/send-email",
    sendEmailToAdmin: "/api/send-email-to-admin",
  },

  treatment: {
    create: `/api/treatments`,
    get: (id: string) => `/api/treatments/${id}`,
    getAll: "/api/treatments",
    update: (id: string) => `/api/treatments/${id}`,
    delete: (id: string) => `/api/treatments/${id}`,
  },

  wellnessTreatment: {
    getAll: "/api/wellness-treatments",
  },

  qrCodes: {
    getAll: "/api/qr-codes",
    create: "/api/qr-codes",
    get: (id: string) => `/api/qr-codes/${id}`,
    update: (id: string) => `/api/qr-codes/${id}`,
    archive: (id: string) => `/api/qr-codes/${id}`,
    destinations: (id: string) => `/api/qr-codes/${id}/destinations`,
    download: (id: string) => `/api/qr-codes/${id}/download`,
    regenerate: (id: string) => `/api/qr-codes/${id}/regenerate`,
    stats: (id: string) => `/api/qr-codes/${id}/stats`,
  },

  sessions: {
    create: "/api/sessions",
  },

  practitioners: {
    getAll: "/api/practitioners",
  },

  availability: {
    getAll: "/api/availability",
  },

  patientTreatment: {
    getAll: (patientId: string) =>
      `/api/patient/treatments?patientId=${patientId}`,
    get: (id: string) => `/api/patient/treatments/${id}`,
    create: `/api/patient/treatments`,
    update: (id: string) => `/api/patient/treatments/${id}`,
    delete: (id: string) => `/api/patient/treatments/${id}`,
  },

  s3: {
    getSignedUrl: "/api/s3",
  },
  uploads: {
    getMedia: "/api/s3-file",
  },

  resources: {
    getAll: (
      page?: number,
      fileType?: string,
      search?: string,
      on?: string,
      before?: string,
      after?: string,
    ) =>
      `/api/resources?page=${page}&fileType=${fileType}&search=${search}&on=${
        on ?? ""
      }&before=${before ?? ""}&after=${after ?? ""}`,
    create: "/api/resources",
    delete: (id: string) => `/api/resources/${id}`,
  },

  practices: {
    getAll: (page?: number, search?: string, status?: string) =>
      `/api/practices?page=${page ?? 1}&search=${search ?? ""}&status=${
        status ?? ""
      }`,
    getById: (id: string) => `/api/practices/${id}`,
    createPractice: "/api/practices",
  },

  appointemt: {
    get: (
      practitionerId?: string,
      updatedAfte?: string,
      state?: string,
      siteId?: string,
      page?: number,
      perPage?: number,
      search?: string,
      on?: string,
      before?: string,
      after?: string,
      dateType?: AppointmentDateType | null,
      status?: string,
      appointmentType?: string,
    ) =>
      `/api/appointments?page=${page ?? 1}&perPage=${perPage ?? 20}&search=${search ?? ""}&on=${
        on ?? ""
      }&before=${before ?? ""}&after=${after ?? ""}&dateType=${
        dateType ?? ""
      }&status=${status ?? ""}&practitioner_id=${practitionerId ?? ""}&site_id=${siteId}
      &state${state}&updatedAfte${updatedAfte}&appointmentType=${appointmentType ?? ""}`,
    post: "/api/appointments",
    patch: (id: number | string) => `/api/appointments/${id}`,
    getById: (id: string) => `/api/appointments/${id}`,
    // Dentally patients with a name close to the referral's (or the typed) name.
    similarPatients: (params: {
      referralRequestId?: string;
      patientName?: string;
    }) =>
      `/api/appointments/patient/matches?${
        params.patientName
          ? `patientName=${encodeURIComponent(params.patientName)}`
          : `referralRequestId=${encodeURIComponent(params.referralRequestId ?? "")}`
      }`,
    getByDentallyPatient: (
      dentallyPatientId: number,
      practitionerId?: number | null,
    ) =>
      `/api/appointments/patient?dentallyPatientId=${dentallyPatientId}${
        practitionerId ? `&practitionerId=${practitionerId}` : ""
      }`,
  },

  dentistToPractice: {
    get: (dentistId?: string, practiceId?: string, status?: string) =>
      `/api/dentist-practice?dentistId=${dentistId ?? ""}&practiceId=${
        practiceId ?? ""
      }&status=${status ?? ""}`,
    create: (status: string, dentistId?: string, practiceId?: string) =>
      `/api/dentist-practice?dentistId=${dentistId ?? ""}&practiceId=${
        practiceId ?? ""
      }&status=${status ?? ""}`,
    updatedStatus: (dentistId?: string, practiceId?: string, status?: string) =>
      `/api/dentist-practice?dentistId=${dentistId ?? ""}&practiceId=${
        practiceId ?? ""
      }&status=${status ?? ""}`,
  },

  reports: {
    get: (
      search?: string,
      appointmentId?: string,
      on?: string,
      before?: string,
      after?: string,
    ) =>
      `/api/reports?search=${search ?? ""}&appointmentId=${
        appointmentId ?? ""
      }&on=${on ?? ""}&before=${before ?? ""}&after=${after ?? ""}`,
    create: "/api/reports",
    delete: (id: string) => `/api/reports/${id}`,
  },

  products: {
    getAll: (search?: string, page?: number, limit?: number) =>
      `/api/products?search=${search}&page=${page}&limit=${limit}`,
  },

  cartProduct: {
    getAll: (patientId?: string) => `/api/cart-product?patientId=${patientId}`,
    addToCart: "/api/cart-product",
    deletecartProduct: (patientId: string, productId: string) =>
      `/api/cart-product/${productId}?patientId=${patientId}`,
  },

  stripe: {
    buyProducts: "/api/stripe/product/checkout",
    status: "/api/stripe/status",
  },

  membership: {
    checkout: "/api/stripe/membership/checkout",
    upgrade: "/api/stripe/membership/upgrade",
    cancelUpgrade: "/api/stripe/membership/cancel-upgrade",
    cancel: "/api/stripe/membership/cancel",
    reactivate: "/api/stripe/membership/reactivate",
    current: "/api/stripe/membership/current",
    bookAppointment: "/api/membership/book-appointment",
  },

  wellnessAppointments: {
    checkEligibility: "/api/wellness/appointments/check-eligibility",
    bookWithPlan: "/api/wellness/appointments/book-with-plan",
    checkPatientSlot: "/api/wellness/appointments/check-patient-slot",
    slots: "/api/wellness/slots",
  },

  checkout: {
    createSession: "/api/checkout",
  },

  appointemtRequest: {
    get: (
      page?: number,
      search?: string,
      on?: string,
      before?: string,
      after?: string,
      status?: string,
    ) =>
      `/api/appointment-requests?page=${page ?? 1}&search=${search ?? ""}&on=${
        on ?? ""
      }&before=${before ?? ""}&after=${after ?? ""}&status=${status ?? ""}`,

    getById: (id: string) => `/api/appointment-requests/${id}`,
    post: "/api/appointment-requests",
    delete: (id: string, patientId: string) =>
      `/api/appointment-requests/${id}?patientId=${patientId}`,
    patch: (id: string) => `/api/appointment-requests/${id}`,
  },
};

export const axiosInstance = axios.create({
  baseURL: process.env.API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
});

export const DENTALLY_ENDPOINTS = {
  patient: {
    create: "patients",
    get: (patientId: string) => `/patients/${patientId}`,
    edit: (patientId: string) => `patients/${patientId}`,
    delete: (patientId: string) => `patients/${patientId}`,
    list: (query?: string, page?: number, perPage?: number) => {
      const params = [
        query ? `query=${encodeURIComponent(query)}` : "",
        page ? `page=${page}` : "",
        perPage ? `per_page=${perPage}` : "",
      ].filter(Boolean);
      return params.length ? `patients?${params.join("&")}` : `patients`;
    },
  },
  practitioner: {
    get: (practitionerId: string) => `practitioners/${practitionerId}`,
    edit: (practitionerId: string) => `practitioners/${practitionerId}`,
    list: (site_id: string) =>
      `practitioners?siteId=${site_id.toString()}&per_page=100`,
  },
  appointment: {
    create: "appointments",
    list: (params?: ListAppointment): string => {
      return `appointments${buildAppointmentQuery(params)}`;
    },
    get: (id: string) => `appointments/${id}`,
    delete: (id: string) => `appointments/${id}`,
    edit: (id: string) => `appointments/${id}`,
  },
  treatment: {
    list: (site_id: string, page: number, perPage: number = 100): string =>
      `treatments?site_id=${site_id}&page=${page}&per_page=${perPage}`,
    get: (id: string) => `treatments/${id}`,
  },
  fee: {
    list: (treatmentId: number): string => `fees?treatment_id=${treatmentId}`,
  },
  availability: {
    list: (
      practitionerId: number,
      startTime: string,
      finishTime: string,
      duration?: number,
    ): string =>
      `appointments/availability?practitioner_ids%5B%5D=${practitionerId}&start_time=${encodeURIComponent(
        startTime,
      )}&finish_time=${encodeURIComponent(finishTime)}${
        duration ? `&duration=${duration}` : ""
      }`,
  },
};

const DENTALLY_BASE_URL = process.env.DENTALLY_ENDPOINT;
const DENTALLY_TOKEN = process.env.DENTALLY_TOKEN;

export const axiosDentallyInstance = axios.create({
  baseURL: DENTALLY_BASE_URL,
  headers: {
    "Content-Type": "application/json",
    Authorization: `Bearer ${DENTALLY_TOKEN}`,
    "User-Agent": "MyApp/1.0",
  },
});

axiosDentallyInstance.interceptors.request.use(async (config) => {
  if (config.data) {
    config.data = toSnake(config.data);
  }
  if (config.params) {
    config.params = toSnake(config.params);
  }
  return config;
});

axiosDentallyInstance.interceptors.response.use((response) => {
  if (response.data) {
    response.data = toCamel(response.data);
  }
  return response;
});

axiosInstance.interceptors.response.use((response) => {
  if (response.data) {
    response.data = toCamel(response.data);
  }
  return response;
});
