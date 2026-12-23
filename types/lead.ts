import type { ObjectId } from "mongodb";

export const LEAD_STATUSES = ["new", "contacted", "qualified", "lost"] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  lost: "Lost",
};

export const LEAD_SOURCES = [
  "website",
  "referral",
  "social_media",
  "email_campaign",
  "event",
  "other",
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_SOURCE_LABELS: Record<LeadSource, string> = {
  website: "Website",
  referral: "Referral",
  social_media: "Social Media",
  email_campaign: "Campaign",
  event: "Event",
  other: "Other",
};

/** Stable values stored in the database. Display text lives in LEAD_BUDGET_LABELS. */
export const LEAD_BUDGETS = [
  "under_50k",
  "50k_to_1l",
  "1l_to_5l",
  "5l_to_10l",
  "over_10l",
] as const;

export type LeadBudget = (typeof LEAD_BUDGETS)[number];

export const LEAD_BUDGET_LABELS: Record<LeadBudget, string> = {
  under_50k: "Below ₹50,000",
  "50k_to_1l": "₹50,000 – ₹1 lakh",
  "1l_to_5l": "₹1 lakh – ₹5 lakh",
  "5l_to_10l": "₹5 lakh – ₹10 lakh",
  over_10l: "Above ₹10 lakh",
};

/** One entry in a lead's status history, as stored in MongoDB. */
export interface LeadStatusChangeDocument {
  status: LeadStatus;
  changedAt: Date;
}

/**
 * A lead exactly as it is stored in MongoDB.
 * Uses `ObjectId` and `Date`, so it must stay on the server.
 */
export interface LeadDocument {
  _id: ObjectId;
  name: string;
  email: string;
  phone: string;
  company: string;
  budget: LeadBudget;
  message: string;
  source: LeadSource;
  status: LeadStatus;
  /** Oldest first; the first entry is the status the lead was created with. */
  statusHistory: LeadStatusChangeDocument[];
  /**
   * Internal, never sent to the browser. The email and phone the lead was
   * created with, used to recognise repeat submissions during its first 24
   * hours. Unique indexes on both stop two simultaneous submissions from
   * creating the same lead twice. A value is removed once the lead is older
   * than 24 hours and a new submission uses the same email or phone.
   */
  duplicateKeys?: { email?: string; phone?: string };
  createdAt: Date;
  updatedAt: Date;
}

export interface LeadStatusChange {
  status: LeadStatus;
  changedAt: string;
}

/**
 * A lead as it is sent to the browser in API responses.
 * Every field is JSON-safe: the id is a string and dates are ISO 8601 strings.
 */
export interface Lead {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  budget: LeadBudget;
  message: string;
  source: LeadSource;
  status: LeadStatus;
  /** Oldest first; the first entry is the status the lead was created with. */
  statusHistory: LeadStatusChange[];
  createdAt: string;
  updatedAt: string;
}

/** A row in the leads table. The message and history are loaded only in the details view. */
export type LeadListItem = Omit<Lead, "message" | "statusHistory">;

/** Counts across every lead in the database, regardless of filters. */
export interface LeadSummary {
  total: number;
  byStatus: Record<LeadStatus, number>;
}

export interface Pagination {
  page: number;
  limit: number;
  /** Number of leads matching the filters, across all pages. */
  total: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

/** `data` of a successful `GET /api/leads` response. */
export interface LeadListResponse {
  leads: LeadListItem[];
  pagination: Pagination;
  summary: LeadSummary;
}

/** `data` of a successful `PATCH /api/leads/[id]` response. */
export interface LeadStatusUpdateResponse {
  lead: Lead;
  /** false when the lead already had the requested status, so nothing was written. */
  changed: boolean;
}
