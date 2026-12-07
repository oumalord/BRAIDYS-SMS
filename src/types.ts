export type Currency = 'KES' | 'USD';

export interface Staff {
  id: string;
  name: string;
  role: string;
  specialties: string[];
  branch: string;
  chair: string;
  phone: string;
  commissionPct: number;
  status: 'available' | 'in-service' | 'break' | 'off';
  accountEmail?: string;
  accountStatus?: 'active' | 'pending' | 'disabled';
  employmentStatus?: 'active' | 'laid-off';
  branchId?: string;
  branchName?: string;
  paystackRecipientCode?: string;
  paystackRecipientMode?: string;
  commissionEarnedWeek?: number;
  assistantEarnedWeek?: number;
  unpaidEarningCount?: number;
  unpaidServiceRevenueKES?: number;
  unpaidAssistantFeesKES?: number;
}

export interface Branch {
  id: string;
  salonId: string;
  name: string;
  address?: string;
  status: 'active' | 'inactive';
}

export interface ServiceItem {
  id: string;
  name: string;
  category: string;
  price: number;
  imageUrl?: string;
  currency: Currency;
  durationMin: number;
  description: string;
  staffCount: 1 | 2;
  commissionPct: 30 | 33.35 | 40 | 50;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  notes: string;
  loyaltyPoints: number;
  totalSpent: number;
  totalSpentUSD: number;
  visits: number;
  lastVisit: number | null;
  createdAt: number;
  membershipTier?: string;
  membershipExpiry?: number | null;
  membershipPlanId?: string | null;
}

export interface AttendanceRecord {
  id: string;
  accountId: string;
  staffId: string | null;
  name: string;
  role: Role;
  branchId: string | null;
  branchName: string;
  date: string;
  checkInAt: number;
  checkOutAt: number | null;
  clients?: AttendanceClientAssignment[];
}

export interface AttendanceClientAssignment {
  id: string;
  customerName: string;
  serviceName: string;
  time: string;
}

export type AppointmentStatus = 'pending' | 'confirmed' | 'checked-in' | 'in-service' | 'completed' | 'cancelled' | 'no-show';

export interface AppointmentServiceLine {
  serviceId: string;
  serviceName: string;
  price: number;
  currency: Currency;
  durationMin: number;
  staffId: string;
  staffName: string;
}

export interface Appointment {
  id: string;
  customerId: string | null;
  customerName: string;
  phone?: string;
  customerPhone?: string;
  serviceId: string;
  serviceName: string;
  staffId: string | null;
  staffName: string | null;
  date: string;
  time: string;
  durationMin: number;
  price: number;
  currency: Currency;
  items?: AppointmentServiceLine[];
  status: AppointmentStatus;
  paymentCompleted?: boolean;
  customerEmail?: string;
  cardNumber?: string;
  createdAt?: number;
  ticketNumber?: string;
  branchId?: string;
  branchName?: string;
}

export interface WeeklyStaffEarningLine {
  itemKey: string;
  staffId: string;
  staffName: string;
  role: 'primary' | 'co-staff' | 'third-staff' | 'assistant';
  amount: number;
  paid: boolean;
}

export interface WeeklyStaffServiceWork {
  orderId: string;
  createdAt: number;
  appointmentId: string | null;
  appointmentDate: string | null;
  appointmentTime: string | null;
  cardNumber: string | null;
  customerName: string;
  appointmentStatus: AppointmentStatus | null;
  serviceName: string;
  qty: number;
  serviceRevenue: number;
  productCost: number;
  assistantFee: number;
  commissionBase: number;
  distribution: WeeklyStaffEarningLine[];
}

export interface WeeklyStaffWorkReport {
  period: { from: number; to: number };
  staff: Staff[];
  services: WeeklyStaffServiceWork[];
}

export interface StaffPerformanceReport {
  period: { from: number; to: number; fromDate: string; toDate: string };
  staff: {
    id: string;
    name: string;
    role: string;
    branchName: string;
    employmentStatus: string;
    attendance: { days: number; checkIns: number; completedShifts: number; incompleteShifts: number; minutes: number; shifts: { date: string; checkInAt: number; checkOutAt: number | null; minutes: number }[] };
    appointments: { total: number; completed: number; cancelled: number; noShow: number; open: number; minutes: number; items: { id: string; date: string; time: string; customerName: string; serviceName: string; status: string; durationMin: number }[] };
    queue: { handled: number; served: number };
    services: {
      count: number;
      units: number;
      revenue: Record<string, number>;
      productCost: Record<string, number>;
      commissionBase: Record<string, number>;
      commission: Record<string, number>;
      assistant: Record<string, number>;
      paid: Record<string, number>;
      unpaid: Record<string, number>;
      lines: { lineId: string; orderId: string; createdAt: number; customerName: string; serviceName: string; quantity: number; currency: string; attributedRevenue: number; productCost: number; commission: number; assistant: number; paid: number; unpaid: number; roles: string[] }[];
    };
    reviews: { count: number; averageRating: number; distribution: Record<1 | 2 | 3 | 4 | 5, number>; items: { id: string; rating: number; comment: string; customerName: string; serviceName: string; createdAt: number }[] };
  }[];
}

export type QueueStatus = 'waiting' | 'in-service' | 'completed';

export interface QueueEntry {
  id: string;
  customerName: string;
  serviceName: string;
  staffId: string | null;
  staffName: string | null;
  status: QueueStatus;
  joinedAt: number;
  position: number;
  customerId?: string | null;
  customerEmail?: string;
  appointmentId?: string | null;
  ticketNumber?: string;
  calledAt?: number;
}

export interface OrderItem {
  type: 'service' | 'product';
  refId: string;
  name: string;
  price: number;
  currency: Currency;
  qty: number;
  staffId?: string | null;
  staffName?: string | null;
}

export interface Order {
  id: string;
  customerId: string | null;
  customerName: string;
  items: OrderItem[];
  discountPct: number;
  discountSource?: string;
  promoCode?: string | null;
  pointsRedeemed?: number;
  subtotalByCurrency: Record<string, number>;
  discountByCurrency: Record<string, number>;
  totalByCurrency: Record<string, number>;
  paymentMethod: string;
  createdAt: number;
}

export interface Expense {
  id: string;
  category: string;
  amount: number;
  note?: string;
  description?: string;
  date: string;
}

export interface PayoutBatch {
  id: string;
  range: 'today' | 'week' | 'fortnight' | 'month' | 'all';
  from: number;
  to: number;
  totalKES: number;
  employeeCount: number;
  itemCount: number;
  status: 'recorded' | 'reversed';
  reversedAt?: number;
  reversedBy?: string;
  reversalReason?: string;
  createdAt: number;
}

export interface PayrollResult {
  id: string;
  totalKES: number;
  employeeCount: number;
  sentCount: number;
  failedCount: number;
  status: 'submitted' | 'failed';
}

export interface PaystackPayrollBatch {
  id: string;
  status: string;
  totalKES: number;
  employeeCount: number;
  sentCount: number;
  failedCount: number;
  createdAt: number;
  period?: 'current' | 'last-week' | 'this-week' | null;
  periodFrom?: number;
  periodTo?: number;
  transfers: { staffId: string; staffName: string; amountKES: number; status: string; reference: string; failureReason: string }[];
}

export type Role = 'owner' | 'manager' | 'receptionist' | 'barber' | 'customer' | 'admin';

export type ChatChannel = string;

export interface ChatMessage {
  id: string;
  channel: ChatChannel;
  senderName: string;
  senderRole: string;
  text: string;
  createdAt: number;
}

export type ComplaintStatus = 'open' | 'in_review' | 'resolved' | 'dismissed';

export interface ComplaintResponse {
  id: string;
  authorName: string;
  authorRole: string;
  text: string;
  createdAt: number;
}

export interface Complaint {
  id: string;
  targetType: 'client' | 'staff';
  targetName: string;
  category: string;
  description: string;
  incidentDate: string;
  createdBy: string;
  createdByRole: string;
  staffId?: string;
  branchId?: string | null;
  status: ComplaintStatus;
  responses: ComplaintResponse[];
  createdAt: number;
  updatedAt: number;
}

export interface DashboardData {
  range: string;
  revenueByCurrency: Record<string, number>;
  ordersCount: number;
  paymentMethodTotals: Record<'Cash' | 'Card' | 'M-Pesa', number>;
  expenseTotal: number;
  productCost: number;
  commissionsByCurrency: Record<string, number>;
  staffEarningsByCurrency?: Record<string, number>;
  estimatedProfitByCurrency: Record<string, number>;
  todaysAppointmentsCount: number;
  upcomingAppointments: Appointment[];
  activeStaffCount: number;
  totalStaffCount: number;
  waitingQueueCount: number;
  customersCount: number;
  customers: Customer[];
  topStaff: { name: string; currency: Currency; revenue: number; commission: number; helperDeductions: number; count: number }[];
  commissionByClient: { clientId: string | null; clientName: string; staffName: string; serviceName: string; revenue: number; assistantPayment: number; commission: number; currency: Currency; createdAt: number }[];
  staffEarnings: { staffId: string; name: string; currency: Currency; revenue: number; commission: number; assistantEarnings: number; helperDeductions: number; count: number }[];
  topServices: { name: string; currency: Currency; revenue: number; count: number }[];
  trend: { date: string; revenue: number }[];
}

export interface RebookingItem {
  customerId: string;
  customerName: string;
  avgIntervalDays: number;
  predictedDate: string;
  daysUntil: number;
  lastVisit: string;
}

export interface MembershipPlan {
  id: string;
  name: string;
  discountPct: number;
  priceKES: number;
  durationDays: number;
  benefits: string[];
}

export interface Promotion {
  id: string;
  title: string;
  description: string;
  discountPct: number;
  code: string;
  startDate: string;
  endDate: string;
  requiresApproval: boolean;
  approved: boolean;
  active: boolean;
  createdBy: string;
  createdAt: number;
}

export interface Review {
  id: string;
  appointmentId: string | null;
  customerId: string | null;
  customerName: string;
  staffId: string | null;
  staffName: string;
  serviceName: string;
  rating: number;
  comment: string;
  survey?: Record<string, string | number | boolean>;
  createdAt: number;
}

export interface AuditLog {
  id: string;
  action: string;
  collection: string;
  actor: string;
  recordId: string | null;
  summary: string;
  recordSnapshot: Record<string, unknown>;
  createdAt: number;
}
