import { useEffect, useState } from 'react';
import { Download, TrendingUp, Users, Calendar, ShoppingCart } from 'lucide-react';
import { Card, Button, Select, StatCard, LoadingState } from '../components/ui';
import { DashboardApi, StaffApi, AppointmentsApi, QueueApi, fmtMoney, downloadCSV } from '../lib/api';
import type { DashboardData, Staff, Appointment, QueueEntry, Role } from '../types';

type Range = 'today' | 'week' | 'month' | 'all';

function cutoffMs(range: Range) {
  const now = Date.now();
  if (range === 'today') { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
  if (range === 'week') {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
    const part = (type: string) => Number(parts.find(value => value.type === type)?.value);
    const sunday = new Date(Date.UTC(part('year'), part('month') - 1, part('day')));
    sunday.setUTCDate(sunday.getUTCDate() - sunday.getUTCDay());
    return Date.UTC(sunday.getUTCFullYear(), sunday.getUTCMonth(), sunday.getUTCDate()) - 3 * 60 * 60 * 1000;
  }
  if (range === 'month') return now - 30 * 24 * 3600 * 1000;
  return 0;
}

function OwnerReport({ range }: { range: Range }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([DashboardApi.get(range), StaffApi.list()]).then(([d, s]) => { setData(d); setStaff(s); }).finally(() => setLoading(false));
  }, [range]);

  if (loading || !data) return <LoadingState label="Building report…" />;

  const revenueKES = data.revenueByCurrency.KES || 0;
  const staffEarningsKES = data.staffEarningsByCurrency.KES || 0;
  const profitKES = data.estimatedProfitByCurrency.KES || 0;

  const commissionStatement = staff.map(s => {
    const earnings = data.staffEarnings.filter(item => item.staffId === s.id && item.currency === 'KES');
    const commission = earnings.reduce((sum, item) => sum + item.commission, 0);
    const assistantEarnings = earnings.reduce((sum, item) => sum + item.assistantEarnings, 0);
    const serviceRevenue = earnings.reduce((sum, item) => sum + item.revenue, 0);
    const helperDeductions = earnings.reduce((sum, item) => sum + item.helperDeductions, 0);
    return { name: s.name, role: s.role, serviceRevenue, helperDeductions, commission, assistantEarnings };
  });

  const handleDownload = () => {
    const rows: (string | number)[][] = [
      ['BRAIDY SALON - Owner Business Report'],
      ['Range', range],
      [],
      ['Revenue (KES)', revenueKES],
      ['Cash payments (KES)', data.paymentMethodTotals.Cash],
      ['Card payments (KES)', data.paymentMethodTotals.Card],
      ['M-Pesa payments (KES)', data.paymentMethodTotals['M-Pesa']],
      ['Product Cost (KES)', data.productCost],
      ['Staff earnings (KES)', staffEarningsKES],
      ['Expenses (KES)', data.expenseTotal],
      ['Net Profit after commission and expenses (KES)', profitKES],
      [],
      ['Staff', 'Role', 'Service Revenue (KES)', 'Assistant Fees Deducted (KES)', 'Commission (KES)', 'Assistant Earnings (KES)', 'Expected Income (KES)'],
      ...commissionStatement.map(p => [p.name, p.role, Math.round(p.serviceRevenue), Math.round(p.helperDeductions), Math.round(p.commission), Math.round(p.assistantEarnings), Math.round(p.commission + p.assistantEarnings)]),
    ];
    downloadCSV(`braidy-salon-owner-report-${range}.csv`, rows);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Revenue" value={fmtMoney(revenueKES, 'KES')} icon={TrendingUp} tone="success" />
        <StatCard label="Commission Rate" value="50%" sub="After product and helper deductions" icon={Users} />
        <StatCard label="Staff Earnings" value={fmtMoney(staffEarningsKES, 'KES')} icon={Users} />
        <StatCard label="Net Profit" value={fmtMoney(profitKES, 'KES')} icon={TrendingUp} tone={profitKES >= 0 ? 'success' : 'danger'} />
      </div>

      <Card className="p-6">
        <h2 className="font-semibold mb-4">Payment Methods</h2>
        <div className="grid sm:grid-cols-3 gap-3 mb-6">{(['Cash', 'Card', 'M-Pesa'] as const).map(method => <div key={method} className="rounded-2xl bg-black/[0.03] p-4"><p className="text-xs text-[#6E6E73]">{method}</p><p className="text-xl font-semibold mt-1">{fmtMoney(data.paymentMethodTotals[method], 'KES')}</p></div>)}</div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold">Staff Earnings Statement</h2>
          <Button variant="secondary" size="sm" onClick={handleDownload}><Download size={14} aria-hidden="true" />Download CSV</Button>
        </div>
        <table className="w-full text-sm">
          <caption className="sr-only">Staff commission statement</caption>
          <thead><tr className="text-left text-xs text-[#6E6E73] border-b border-black/5"><th className="pb-2">Staff</th><th className="pb-2">Role</th><th className="pb-2">Service Revenue</th><th className="pb-2">Assistant Fees Deducted</th><th className="pb-2">Commission</th><th className="pb-2">Assistant Earnings</th><th className="pb-2">Expected Income</th></tr></thead>
          <tbody>
            {commissionStatement.map(p => (
              <tr key={p.name} className="border-b border-black/5 last:border-0">
                <td className="py-2">{p.name}</td>
                <td className="py-2">{p.role}</td>
                <td className="py-2">{fmtMoney(p.serviceRevenue, 'KES')}</td>
                <td className="py-2">-{fmtMoney(p.helperDeductions, 'KES')}</td>
                <td className="py-2">{fmtMoney(p.commission, 'KES')}</td>
                <td className="py-2">{fmtMoney(p.assistantEarnings, 'KES')}</td>
                <td className="py-2">{fmtMoney(p.commission + p.assistantEarnings, 'KES')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-[#6E6E73] mt-3">Expected income combines each employee’s service commission and assistant compensation. The owner controls commission corrections.</p>
      </Card>
    </div>
  );
}

function ReceptionistReport({ range }: { range: Range }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [queue, setQueue] = useState<QueueEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([DashboardApi.get(range), AppointmentsApi.list(), QueueApi.list()]).then(([d, a, q]) => { setData(d); setAppts(a); setQueue(q); }).finally(() => setLoading(false));
  }, [range]);

  if (loading || !data) return <LoadingState label="Building report…" />;

  const cutoff = cutoffMs(range);
  const revenueKES = data.revenueByCurrency.KES || 0;
  const inRangeAppts = appts.filter(a => new Date(a.date).getTime() >= cutoff);
  const completed = inRangeAppts.filter(a => a.status === 'completed').length;
  const cancelled = inRangeAppts.filter(a => a.status === 'cancelled').length;
  const noShow = inRangeAppts.filter(a => a.status === 'no-show').length;
  const inRangeQueue = queue.filter(q => q.joinedAt >= cutoff);
  const queueServed = inRangeQueue.filter(q => q.status === 'completed').length;

  const handleDownload = () => {
    const rows: (string | number)[][] = [
      ['BRAIDY SALON - Front Desk Performance Report'],
      ['Range', range],
      [],
      ['Appointments Booked', inRangeAppts.length],
      ['Completed', completed],
      ['Cancelled', cancelled],
      ['No-shows', noShow],
      ['Queue Entries Handled', inRangeQueue.length],
      ['Queue Entries Served', queueServed],
      ['POS Transactions Processed', data.ordersCount],
      ['Revenue Collected (KES)', revenueKES],
      ['Cash payments (KES)', data.paymentMethodTotals.Cash],
      ['Card payments (KES)', data.paymentMethodTotals.Card],
      ['M-Pesa payments (KES)', data.paymentMethodTotals['M-Pesa']],
    ];
    downloadCSV(`braidy-salon-front-desk-report-${range}.csv`, rows);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Appointments Booked" value={String(inRangeAppts.length)} sub={`${completed} completed`} icon={Calendar} />
        <StatCard label="Cancelled / No-shows" value={`${cancelled} / ${noShow}`} icon={Calendar} tone={cancelled + noShow > 0 ? 'warning' : 'success'} />
        <StatCard label="Queue Served" value={`${queueServed}/${inRangeQueue.length}`} icon={Users} />
        <StatCard label="POS Transactions" value={String(data.ordersCount)} sub={fmtMoney(revenueKES, 'KES')} icon={ShoppingCart} />
      </div>
      <Card className="p-6">
        <h2 className="font-semibold mb-4">Payment Methods</h2>
        <div className="grid sm:grid-cols-3 gap-3 mb-6">{(['Cash', 'Card', 'M-Pesa'] as const).map(method => <div key={method} className="rounded-2xl bg-black/[0.03] p-4"><p className="text-xs text-[#6E6E73]">{method}</p><p className="text-xl font-semibold mt-1">{fmtMoney(data.paymentMethodTotals[method], 'KES')}</p></div>)}</div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-semibold">Front Desk Performance</h2>
          <Button variant="secondary" size="sm" onClick={handleDownload}><Download size={14} aria-hidden="true" />Download CSV</Button>
        </div>
        <p className="text-sm text-[#6E6E73]">This report reflects appointments, queue handling and POS transactions recorded for the selected range. Share it with the owner as evidence of front-desk performance.</p>
      </Card>
      <Card className="p-6">
        <h2 className="font-semibold mb-4">Employee income breakdown</h2>
        <div className="space-y-2 text-sm">
          {data.topStaff.map(staffMember => <div key={`${staffMember.name}-${staffMember.currency}`} className="flex items-center justify-between border-b border-black/5 pb-2"><span>{staffMember.name}</span><span>{fmtMoney(staffMember.revenue, staffMember.currency)} - {fmtMoney(staffMember.helperDeductions, staffMember.currency)} assistants = <strong>{fmtMoney(staffMember.commission, staffMember.currency)}</strong></span></div>)}
          {!data.topStaff.length && <p className="text-[#6E6E73]">No employee service income recorded for this range.</p>}
        </div>
      </Card>
    </div>
  );
}

function Reports({ role }: { role: Role }) {
  const [range, setRange] = useState<Range>('week');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div><h1 className="text-2xl font-semibold tracking-tight">Reports</h1><p className="text-sm text-[#6E6E73]">{role === 'owner' || role === 'admin' ? 'Full business performance, including commission costs.' : 'Your front-desk performance summary.'}</p></div>
        <Select aria-label="Report range" value={range} onChange={e => setRange(e.target.value as Range)} className="w-auto" style={{ width: 'auto' }}>
          <option value="today">Today</option><option value="week">This Week</option><option value="month">This Month</option><option value="all">All Time</option>
        </Select>
      </div>
      {role === 'owner' || role === 'admin' ? <OwnerReport range={range} /> : <ReceptionistReport range={range} />}
    </div>
  );
}

export default Reports;
