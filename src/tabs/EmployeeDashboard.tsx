import { useEffect, useState } from 'react';
import { CalendarCheck, UserRound, Scissors, AlertTriangle, DollarSign, Clock } from 'lucide-react';
import { AppointmentsApi, StaffApi, fmtKES } from '../lib/api';
import { Badge, Button, Card, EmptyState, LoadingState, toast } from '../components/ui';
import type { Appointment } from '../types';

function todayStr() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
const fmtExactKES = (n: number) => `KES ${(n || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function EmployeeDashboard({ account, onAddService }: { account: { name?: string; staffId?: string }; onAddService: (appointment: Appointment) => void }) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [dailyEarnings, setDailyEarnings] = useState(0);
  const [weekToDateEarnings, setWeekToDateEarnings] = useState(0);
  const [weekCommission, setWeekCommission] = useState(0);
  const [weekAssistant, setWeekAssistant] = useState(0);
  const [lastWeekEarnings, setLastWeekEarnings] = useState(0);
  const [dailyCommission, setDailyCommission] = useState(0);
  const [dailyAssistant, setDailyAssistant] = useState(0);
  const [weekWork, setWeekWork] = useState<{ serviceName: string; customerName: string; appointmentDate: string | null; appointmentTime: string | null; appointmentId: string | null; cardNumber: string | null; createdAt: number; role: 'commission' | 'assistant'; amount: number }[]>([]);
  const [lastWeekWork, setLastWeekWork] = useState<{ serviceName: string; customerName: string; appointmentDate: string | null; appointmentTime: string | null; appointmentId: string | null; cardNumber: string | null; createdAt: number; role: 'commission' | 'assistant'; amount: number }[]>([]);
  const [waitingClients, setWaitingClients] = useState<Appointment[]>([]);
  const [earningsLoading, setEarningsLoading] = useState(true);
  const [earningsError, setEarningsError] = useState('');
  const [appointmentsError, setAppointmentsError] = useState('');
  const [loading, setLoading] = useState(true);
  const [lastWeekPeriod, setLastWeekPeriod] = useState<{ from: number; to: number } | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setEarningsLoading(true);
    setAppointmentsError('');
    setEarningsError('');
    const loadAppointments = (showError = false) => AppointmentsApi.list().then(items => {
      if (!active) return;
      const staffAppointments = items.filter(item => item.staffId === account.staffId || item.items?.some(service => service.staffId === account.staffId));
      setAppointments(staffAppointments);
      setAppointmentsError('');
      const waiting = staffAppointments.filter(item => item.date === todayStr() && ['checked-in', 'pending'].includes(item.status));
      setWaitingClients(waiting);
    }).catch((cause: any) => {
      if (!active || !showError) return;
      setAppointmentsError(cause?.message || 'Could not load your assigned appointments.');
      toast('Could not load your assigned appointments.', 'error');
    });
    void loadAppointments(true).finally(() => {
      if (active) setLoading(false);
    });
    const loadEarnings = () => StaffApi.myEarnings().then(earnings => {
      if (!active) return;
      setEarningsError('');
      setDailyEarnings(earnings.today.total || 0);
      setWeekToDateEarnings((earnings.week || earnings.fortnight).total || 0);
      setWeekCommission(earnings.week.commission || 0);
      setWeekAssistant(earnings.week.assistant || 0);
      setLastWeekEarnings(earnings.lastWeek?.total || 0);
      setDailyCommission(earnings.today.commission || 0);
      setDailyAssistant(earnings.today.assistant || 0);
      setWeekWork(earnings.completedWork || []);
      setLastWeekWork(earnings.lastWeekWork || []);
      setLastWeekPeriod(earnings.lastWeek?.period || null);
    }).catch((cause: any) => {
      if (!active) return;
      setEarningsError(cause?.message || 'Earnings are temporarily unavailable.');
    }).finally(() => {
      if (active) setEarningsLoading(false);
    });
    loadEarnings();
    const refreshWhenVisible = () => {
      if (document.visibilityState !== 'visible') return;
      void loadAppointments();
      loadEarnings();
    };
    const refreshImmediately = () => {
      void loadAppointments();
      loadEarnings();
    };
    const earningsRefresh = window.setInterval(refreshWhenVisible, 10000);
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    window.addEventListener('braidys:appointment-completed', refreshImmediately);
    return () => {
      active = false;
      window.clearInterval(earningsRefresh);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
      window.removeEventListener('braidys:appointment-completed', refreshImmediately);
    };
  }, [account.staffId]);

  if (loading) return <LoadingState label="Loading your assigned clients..." />;
  if (!account.staffId) return <EmptyState icon={AlertTriangle} title="Employee profile is not linked" description="Ask the salon owner to link your employee account before using the dashboard." />;

  const unpaidCompletedWork = lastWeekWork.filter(work => work.amount > 0);
  const lastWeekDateRange = lastWeekPeriod
    ? `${new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Nairobi', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(lastWeekPeriod.from))}–${new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Nairobi', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(lastWeekPeriod.to - 1))} EAT`
    : 'Saturday through Friday EAT';
  const completedAppointments = appointments.filter(appointment => appointment.status === 'completed' || appointment.paymentCompleted === true)
    .sort((first, second) => `${second.date} ${second.time}`.localeCompare(`${first.date} ${first.time}`));
  const earningAppointmentIds = new Set(unpaidCompletedWork.map(work => work.appointmentId).filter((id): id is string => Boolean(id)));
  const sortedAppointments = appointments.filter(appointment => earningAppointmentIds.has(appointment.id))
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  const assignedClients = Array.from(new Map(sortedAppointments.filter(item => item.customerId).map(item => [item.customerId, item])).values());

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">My Client Dashboard</h1>
        <p className="text-sm text-[#6E6E73]">Welcome, {account.name || 'employee'}. Only clients assigned to you are shown.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5"><Clock size={18} className="text-[#0071e3]" aria-hidden="true" /><p className="mt-3 text-xs text-[#6E6E73]">Waiting Now</p><p className="text-2xl font-semibold">{waitingClients.length}</p></Card>
        <Card className="p-5"><DollarSign size={18} className="text-green-600" aria-hidden="true" /><p className="mt-3 text-xs text-[#6E6E73]">Today’s Report Earnings</p>{earningsLoading ? <p className="mt-1 text-sm text-[#6E6E73]">Loading…</p> : earningsError ? <p role="status" className="mt-1 text-sm text-amber-700">Unavailable</p> : <><p className="text-2xl font-semibold">{fmtExactKES(dailyEarnings)}</p><p className="text-xs text-[#6E6E73] mt-1">Commission {fmtExactKES(dailyCommission)} + assistant compensation {fmtExactKES(dailyAssistant)}</p></>}</Card>
        <Card className="p-5"><UserRound size={18} className="text-[#0071e3]" aria-hidden="true" /><p className="mt-3 text-xs text-[#6E6E73]">Clients with unpaid earnings</p><p className="text-2xl font-semibold">{assignedClients.length}</p></Card>
        <Card className="p-5"><DollarSign size={18} className="text-green-600" aria-hidden="true" /><p className="mt-3 text-xs text-[#6E6E73]">This Week’s Report Earnings</p>{earningsLoading ? <p className="mt-1 text-sm text-[#6E6E73]">Loading…</p> : earningsError ? <p role="status" className="mt-1 text-sm text-amber-700">Unavailable</p> : <><p className="text-2xl font-semibold">{fmtExactKES(weekToDateEarnings)}</p><p className="text-xs text-[#6E6E73] mt-1">Commission {fmtExactKES(weekCommission)} + assistant compensation {fmtExactKES(weekAssistant)}</p></>}</Card>
      </div>

      <Card className="p-5">
        <h2 className="font-semibold mb-1">This Week’s Completed Earnings</h2>
        <p className="mb-3 text-xs text-[#6E6E73]">Completed services from Saturday through Friday, including work already paid.</p>
        {earningsLoading ? <p className="text-sm text-[#6E6E73]">Loading…</p> : earningsError ? <p role="status" className="text-sm text-amber-700">{earningsError}</p> : weekWork.length === 0 ? <p className="text-sm text-[#6E6E73]">No completed service earnings this week.</p> : <div className="space-y-2">{weekWork.map((work, index) => <div key={`${work.appointmentId || work.createdAt}-${work.serviceName}-${work.role}-${index}`} className="flex items-center justify-between gap-3 border-b border-black/5 pb-2 last:border-0"><div><p className="text-sm font-medium">{work.customerName} · {work.serviceName}</p><p className="text-xs text-[#6E6E73]">{work.appointmentDate || new Date(work.createdAt).toLocaleDateString()}{work.appointmentTime ? ` at ${work.appointmentTime}` : ''}{work.cardNumber ? ` · Card ${work.cardNumber}` : ''} · {work.role === 'assistant' ? 'assistant compensation' : 'commission'}</p></div><p className="shrink-0 text-sm font-semibold">{fmtExactKES(work.amount)}</p></div>)}</div>}
      </Card>

      <Card className="p-5">
        <h2 className="font-semibold mb-1">Completed Appointments</h2>
        <p className="mb-3 text-xs text-[#6E6E73]">All completed appointments assigned to you, including appointments already paid.</p>
        {loading ? <p className="text-sm text-[#6E6E73]">Loading…</p> : appointmentsError ? <p role="status" className="text-sm text-amber-700">{appointmentsError}</p> : completedAppointments.length === 0 ? <p className="text-sm text-[#6E6E73]">No completed appointments yet.</p> : <div className="space-y-2">{completedAppointments.map(appointment => <div key={appointment.id} className="flex items-center justify-between gap-3 border-b border-black/5 pb-2 last:border-0"><div><p className="text-sm font-medium">{appointment.customerName} · {appointment.serviceName}</p><p className="text-xs text-[#6E6E73]">{appointment.date} at {appointment.time}</p></div><div className="text-right"><p className="text-sm font-medium">{fmtKES(appointment.price)}</p><Badge tone={appointment.paymentCompleted ? 'success' : 'info'}>{appointment.paymentCompleted ? 'Paid' : 'Completed'}</Badge></div></div>)}</div>}
      </Card>

      <Card className="p-5">
          <p className="text-xs text-[#6E6E73]">My unpaid last-week Saturday-to-Friday KES earnings</p>
          {earningsLoading ? <p className="mt-1 text-sm text-[#6E6E73]">Loading…</p> : earningsError ? <p role="status" className="mt-1 text-sm text-amber-700">{earningsError}</p> : <p className="text-xl font-semibold mt-1">{fmtExactKES(lastWeekEarnings)}</p>}
      </Card>

      <Card className="p-5">
        <h2 className="font-semibold mb-1">Last Week’s Unpaid Earnings</h2>
        <p className="mb-3 text-xs text-[#6E6E73]">{lastWeekDateRange}. Completed appointments with unpaid commission or assistant compensation. Earnings disappear only after Paystack confirms success.</p>
        {earningsLoading ? <p className="text-sm text-[#6E6E73]">Loading…</p> : earningsError ? <p role="status" className="text-sm text-amber-700">{earningsError}</p> : unpaidCompletedWork.length === 0 ? <p className="text-sm text-[#6E6E73]">No unpaid service earnings this week</p> : <div className="space-y-2">{unpaidCompletedWork.map((work, index) => <div key={`${work.createdAt}-${work.serviceName}-${index}`} className="flex items-center justify-between gap-3 border-b border-black/5 pb-2 last:border-0"><div><p className="text-sm font-medium">{work.customerName} · {work.serviceName}</p><p className="text-xs text-[#6E6E73]">{work.appointmentDate || new Date(work.createdAt).toLocaleDateString()}{work.appointmentTime ? ` at ${work.appointmentTime}` : ''}{work.cardNumber ? ` · Card ${work.cardNumber}` : ''} · {work.role === 'assistant' ? 'assistant compensation' : 'commission'}</p></div><p className="shrink-0 text-sm font-semibold">{fmtExactKES(work.amount)}</p></div>)}</div>}
      </Card>

      <Card className="p-5">
        <h2 className="font-semibold mb-1">Last Week’s Earnings</h2>
        <p className="mb-3 text-xs text-[#6E6E73]">{lastWeekDateRange}. Your unpaid commission and assistant compensation from the previous week.</p>
        {earningsLoading ? <p className="text-sm text-[#6E6E73]">Loading…</p> : earningsError ? <p role="status" className="text-sm text-amber-700">{earningsError}</p> : <p className="text-xl font-semibold mt-1">{fmtExactKES(lastWeekEarnings)}</p>}
      </Card>

      {lastWeekWork.length > 0 && (
        <Card className="p-5">
          <h2 className="font-semibold mb-1">Last Week’s Work Details</h2>
          <p className="mb-3 text-xs text-[#6E6E73]">Services you completed last week, with unpaid earnings.</p>
          <div className="space-y-2">
            {lastWeekWork.map((work, index) => (
              <div key={`${work.createdAt}-${work.serviceName}-${index}`} className="flex items-center justify-between gap-3 border-b border-black/5 pb-2 last:border-0">
                <div>
                  <p className="text-sm font-medium">{work.customerName} · {work.serviceName}</p>
                  <p className="text-xs text-[#6E6E73]">
                    {work.appointmentDate || new Date(work.createdAt).toLocaleDateString()}
                    {work.appointmentTime ? ` at ${work.appointmentTime}` : ''}
                    {work.cardNumber ? ` · Card ${work.cardNumber}` : ''} · {work.role === 'assistant' ? 'assistant compensation' : 'commission'}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-semibold">{fmtExactKES(work.amount)}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {waitingClients.length > 0 && (
        <Card className="p-5 border-l-4 border-l-orange-500 bg-orange-50/50">
          <h2 className="font-semibold mb-3 flex items-center gap-2"><Clock size={16} className="text-orange-600" aria-hidden="true" />Clients Waiting for You</h2>
          <div className="space-y-2">{waitingClients.map(client => (
            <div key={client.id} className="flex items-center justify-between rounded-lg bg-white p-3 text-sm">
              <div><p className="font-medium">{client.customerName}</p><p className="text-xs text-[#6E6E73]">{client.serviceName}</p></div>
              <Button size="sm" onClick={() => onAddService(client)}>Start</Button>
            </div>
          ))}</div>
        </Card>
      )}

      {appointmentsError ? <Card className="p-5"><p role="status" className="text-sm text-amber-700">{appointmentsError}</p></Card> : earningsError ? <Card className="p-5"><p role="status" className="text-sm text-amber-700">Could not load last week’s earning appointments.</p></Card> : earningsLoading ? <p className="text-sm text-[#6E6E73]">Loading last week’s earning appointments…</p> : sortedAppointments.length === 0 ? <EmptyState icon={UserRound} title="No appointments with unpaid earnings" description="Appointments completed Saturday through Friday that generate unpaid earnings will appear here until Paystack success." /> : (
        <div className="space-y-4">
          <section className="space-y-3"><h2 className="font-semibold">My last-week earning appointments</h2>{sortedAppointments.map(appointment => (
              <Card key={appointment.id} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3"><div className="rounded-xl bg-[#0071e3]/10 p-2 text-[#0071e3]"><Scissors size={18} aria-hidden="true" /></div><div><p className="font-medium">{appointment.customerName}</p><p className="text-sm text-[#6E6E73]">{appointment.serviceName} · {appointment.date} at {appointment.time}</p><p className="text-sm font-medium mt-1">{fmtKES(appointment.price)}</p></div></div>
                <div className="flex flex-wrap items-center gap-2"><Badge tone={appointment.status === 'in-service' ? 'warning' : 'info'}>{appointment.status.replace('-', ' ')}</Badge><Badge tone={appointment.paymentCompleted ? 'success' : 'warning'}>{appointment.paymentCompleted ? 'Paid' : 'Payment pending'}</Badge><Button size="sm" onClick={() => onAddService(appointment)}>Add service</Button></div>
              </Card>
            ))}</section>
        </div>
      )}
    </div>
  );
}

export default EmployeeDashboard;
