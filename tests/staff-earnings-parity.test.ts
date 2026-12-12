import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateEstimatedProfitByCurrency, calculateReportStaffEarnings, calculateUnpaidStaffEarnings, completedAppointmentStaffEarnings, currentSaturdayCalendarWeekRange, currentSaturdayThroughFridayRange, currentSundayThroughNowRange, mostRecentSaturdayThroughFridayRange, paystackConfirmedPayoutItems, previousSaturdayThroughYesterdayRange, staffAppointmentMinutes } from '../backend/earnings.ts';

const now = new Date(2026, 8, 26, 12, 0, 0).getTime();
const startOfSunday = new Date(2026, 8, 20, 0, 0, 0).getTime();
const startOfNextSunday = new Date(2026, 8, 27, 0, 0, 0).getTime();
const orderAt = (createdAt: number, item: Record<string, unknown>, extras: Record<string, unknown> = {}) => ({
  id: `order-${createdAt}`,
  createdAt,
  items: [{ type: 'service', price: 1000, qty: 1, currency: 'KES', ...item }],
  ...extras,
});

test('estimated profit subtracts product costs, expenses, commissions, and assistant earnings', () => {
  const profit = calculateEstimatedProfitByCurrency(
    { KES: 494030, USD: 100 },
    0,
    132352,
    { KES: 229273, USD: 20 },
  );

  assert.deepEqual(profit, { KES: 132405, USD: 80 });
});

test('payroll date range is the previous Saturday through yesterday in Nairobi', () => {
  const range = previousSaturdayThroughYesterdayRange(new Date('2026-10-31T12:00:00+03:00'));
  assert.equal(new Date(range.from).toISOString(), '2026-10-23T21:00:00.000Z');
  assert.equal(new Date(range.to).toISOString(), '2026-10-30T21:00:00.000Z');
  const orders = [
    orderAt(range.from, { staffId: 'stylist', commission: 100 }),
    orderAt(range.to - 1, { staffId: 'stylist', commission: 200 }),
    orderAt(range.to, { staffId: 'stylist', commission: 300 }),
  ];
  const lines = calculateUnpaidStaffEarnings(orders, [], [], range.from, range.to);
  assert.deepEqual(lines.map(line => line.amount), [100, 200]);
});

test('last-week payroll period is the previous Saturday through Friday in Nairobi', () => {
  const range = mostRecentSaturdayThroughFridayRange(new Date('2026-11-07T12:00:00+03:00'));
  assert.equal(new Date(range.from).toISOString(), '2026-10-30T21:00:00.000Z');
  assert.equal(new Date(range.to).toISOString(), '2026-11-06T21:00:00.000Z');
  const requestedPayrollWeek = mostRecentSaturdayThroughFridayRange(new Date('2026-11-28T14:58:00+03:00'));
  assert.equal(new Date(requestedPayrollWeek.from).toISOString(), '2026-11-20T21:00:00.000Z');
  assert.equal(new Date(requestedPayrollWeek.to).toISOString(), '2026-11-27T21:00:00.000Z');
  const orders = [
    orderAt(range.from, { staffId: 'stylist', commission: 100 }),
    orderAt(range.to - 1, { staffId: 'stylist', commission: 200 }),
    orderAt(range.to, { staffId: 'stylist', commission: 300 }),
  ];
  const lines = calculateUnpaidStaffEarnings(orders, [], [], range.from, range.to);
  assert.deepEqual(lines.map(line => line.amount), [100, 200]);
});

test('active earnings period rolls from Saturday 17:00 to the following Saturday 17:00 in Nairobi', () => {
  const range = currentSaturdayThroughFridayRange(new Date('2026-11-09T12:00:00+03:00'));
  assert.equal(new Date(range.from).toISOString(), '2026-11-07T14:00:00.000Z');
  assert.equal(new Date(range.to).toISOString(), '2026-11-14T14:00:00.000Z');
  const orders = [
    orderAt(range.from, { staffId: 'stylist', commission: 100 }),
    orderAt(range.to - 1, { staffId: 'stylist', commission: 200 }),
    orderAt(range.to, { staffId: 'stylist', commission: 300 }),
  ];
  const lines = calculateUnpaidStaffEarnings(orders, [], [], range.from, range.to);
  assert.deepEqual(lines.map(line => line.amount), [100, 200]);
});

test('current payment week includes all of Saturday through Friday regardless of the 17:00 cutoff', () => {
  const beforeCutoff = currentSaturdayCalendarWeekRange(new Date('2026-11-28T16:59:00+03:00'));
  const afterCutoff = currentSaturdayCalendarWeekRange(new Date('2026-11-28T17:01:00+03:00'));

  assert.equal(new Date(beforeCutoff.from).toISOString(), '2026-11-27T21:00:00.000Z');
  assert.equal(new Date(beforeCutoff.to).toISOString(), '2026-12-04T21:00:00.000Z');
  assert.equal(beforeCutoff.from, afterCutoff.from);
  assert.equal(beforeCutoff.to, afterCutoff.to);

  const appointment = { id: 'saturday-appointment', date: '2026-11-28', status: 'completed', staffId: 'stylist' };
  const order = orderAt(new Date('2026-11-28T10:00:00+03:00').getTime(), {
    staffId: 'stylist', commission: 500,
  }, { id: 'saturday-order', appointmentId: appointment.id });
  const lines = calculateUnpaidStaffEarnings([order], [], [appointment], beforeCutoff.from, beforeCutoff.to);
  assert.equal(lines.length, 1);
  assert.equal(lines[0].amount, 500);
});

test('earnings week changes at Saturday 17:00 in Nairobi', () => {
  const beforeCutoff = currentSaturdayThroughFridayRange(new Date('2026-11-14T16:59:59.999+03:00'));
  const atCutoff = currentSaturdayThroughFridayRange(new Date('2026-11-14T17:00:00+03:00'));
  const lastWeekBeforeRollover = mostRecentSaturdayThroughFridayRange(new Date('2026-11-14T16:59:59.999+03:00'));
  const lastWeekAfterRollover = mostRecentSaturdayThroughFridayRange(new Date('2026-11-14T17:00:00+03:00'));

  assert.equal(new Date(beforeCutoff.from).toISOString(), '2026-11-07T14:00:00.000Z');
  assert.equal(new Date(atCutoff.from).toISOString(), '2026-11-14T14:00:00.000Z');
  assert.equal(new Date(lastWeekBeforeRollover.from).toISOString(), '2026-11-06T21:00:00.000Z');
  assert.equal(new Date(lastWeekBeforeRollover.to).toISOString(), '2026-11-13T21:00:00.000Z');
  assert.equal(lastWeekBeforeRollover.from, lastWeekAfterRollover.from);
  assert.equal(lastWeekBeforeRollover.to, lastWeekAfterRollover.to);
});

test('linked earnings follow appointment date when the order is entered after the payroll cutoff', () => {
  const range = currentSaturdayThroughFridayRange(new Date('2026-11-07T12:00:00+03:00'));
  const orderCreatedOnSaturday = orderAt(new Date('2026-11-07T18:24:49+03:00').getTime(), {
    staffId: 'alice', commission: 900,
  }, { id: 'alice-order', appointmentId: 'alice-appointment' });
  const walkInCreatedOnSaturday = orderAt(new Date('2026-11-07T18:25:00+03:00').getTime(), {
    staffId: 'walk-in', commission: 600,
  }, { id: 'walk-in-order' });
  const appointments = [{ id: 'alice-appointment', date: '2026-11-06', status: 'completed', staffId: 'alice' }];
  const lines = calculateUnpaidStaffEarnings([orderCreatedOnSaturday, walkInCreatedOnSaturday], [], appointments, range.from, range.to);

  assert.deepEqual(lines.map(line => line.staffId), ['alice']);
  assert.equal(lines[0].amount, 900);
});

test('current earnings range is Sunday through the current instant in Nairobi', () => {
  const now = new Date('2026-10-31T18:13:00+03:00');
  const range = currentSundayThroughNowRange(now);
  assert.equal(new Date(range.from).toISOString(), '2026-10-24T21:00:00.000Z');
  assert.equal(new Date(range.to).toISOString(), '2026-10-31T15:13:00.001Z');
});

test('Sunday completed work appears in current week earnings but not completed-week payroll', () => {
  const now = new Date('2026-11-09T01:15:00+03:00');
  const currentPeriod = currentSaturdayThroughFridayRange(now);
  const completedPeriod = mostRecentSaturdayThroughFridayRange(now);
  const order = orderAt(new Date('2026-11-08T10:14:34+03:00').getTime(), {
    staffId: 'ouma', commission: 1000, lineTotalAfterDiscount: 2000,
  }, { id: 'ouma-sunday-order', appointmentId: 'ouma-sunday-appointment' });
  const appointments = [{ id: 'ouma-sunday-appointment', date: '2026-11-08', status: 'completed', staffId: 'ouma' }];

  const currentWeek = calculateUnpaidStaffEarnings([order], [], appointments, currentPeriod.from, currentPeriod.to);
  const completedWeek = calculateUnpaidStaffEarnings([order], [], appointments, completedPeriod.from, completedPeriod.to);

  assert.equal(currentWeek.length, 1);
  assert.equal(currentWeek[0].staffId, 'ouma');
  assert.equal(currentWeek[0].amount, 1000);
  assert.equal(completedWeek.length, 0);
});

test('completed appointments without POS orders earn commission without duplicating ordered appointments', () => {
  const completedAt = new Date('2026-11-24T11:00:00+03:00').getTime();
  const appointments = [
    { id: 'appointment-only', status: 'completed', completedAt, date: '2026-11-24', price: 1000, currency: 'KES', staffId: 'stylist', serviceName: 'Braids' },
    { id: 'appointment-with-order', status: 'completed', completedAt, date: '2026-11-24', price: 1000, currency: 'KES', staffId: 'stylist' },
  ];
  const orders = [orderAt(completedAt, { staffId: 'stylist', commission: 500 }, { id: 'existing-order', appointmentId: 'appointment-with-order' })];
  const appointmentDay = Date.parse('2026-11-24T00:00:00+03:00');
  const lines = completedAppointmentStaffEarnings(appointments, orders, 'stylist', appointmentDay, appointmentDay + 24 * 60 * 60 * 1000);

  assert.equal(lines.length, 1);
  assert.equal(lines[0].itemKey, 'appointment:appointment-only:0:commission');
  assert.equal(lines[0].amount, 500);
  assert.equal(lines[0].createdAt, completedAt);
  const earningKey = lines[0].itemKey;
  const pendingPayment = completedAppointmentStaffEarnings(appointments, orders, 'stylist', appointmentDay,
    appointmentDay + 24 * 60 * 60 * 1000, [{ itemKey: earningKey }], [{ provider: 'paystack', status: 'pending', itemKeys: [earningKey] }]);
  const confirmedPayment = completedAppointmentStaffEarnings(appointments, orders, 'stylist', appointmentDay,
    appointmentDay + 24 * 60 * 60 * 1000, [{ itemKey: earningKey }], [{ provider: 'paystack', status: 'success', itemKeys: [earningKey] }]);
  assert.equal(pendingPayment.length, 1);
  assert.equal(confirmedPayment.length, 0);
});

test('appointment date controls last-week earnings regardless of service time or completion time', () => {
  const period = mostRecentSaturdayThroughFridayRange(new Date('2026-11-28T16:00:00+03:00'));
  const appointments = [
    { id: 'before-cutoff', status: 'completed', completedAt: new Date('2026-11-28T00:30:00+03:00').getTime(), date: '2026-11-21', time: '16:59', price: 1000, currency: 'KES', staffId: 'stylist' },
    { id: 'after-cutoff', status: 'completed', completedAt: new Date('2026-11-28T00:30:00+03:00').getTime(), date: '2026-11-21', time: '17:01', price: 1000, currency: 'KES', staffId: 'stylist' },
  ];
  const lines = completedAppointmentStaffEarnings(appointments, [], 'stylist', period.from, period.to);

  assert.deepEqual(lines.map(line => line.orderId), ['appointment:before-cutoff', 'appointment:after-cutoff']);
  assert.deepEqual(lines.map(line => line.amount), [500, 500]);
});

test('earnings calculation includes the start and excludes the end of its requested range', () => {
  const orders = [
    orderAt(startOfSunday, { staffId: 'stylist', commission: 500 }),
    orderAt(startOfNextSunday - 1, { staffId: 'stylist', commission: 300 }),
    orderAt(startOfNextSunday, { staffId: 'stylist', commission: 999 }),
  ];
  const lines = calculateUnpaidStaffEarnings(orders, [], [], startOfSunday, startOfNextSunday);
  assert.deepEqual(lines.map(line => line.amount), [500, 300]);
});

test('report earnings include commission, assistant compensation, revenue and helper deductions', () => {
  const order = orderAt(now, {
    staffId: 'stylist', commission: 500, lineTotalAfterDiscount: 1000, assistantPayment: 60, helperStaffId: 'assistant',
  });
  const earnings = calculateReportStaffEarnings([order], [], [
    { id: 'stylist', name: 'Stylist' }, { id: 'assistant', name: 'Assistant' },
  ]);

  assert.deepEqual(earnings, [
    { staffId: 'stylist', name: 'Stylist', currency: 'KES', revenue: 1000, commission: 500, assistantEarnings: 0, helperDeductions: 60, count: 1 },
    { staffId: 'assistant', name: 'Assistant', currency: 'KES', revenue: 0, commission: 0, assistantEarnings: 60, helperDeductions: 0, count: 1 },
  ]);
});

test('shared earnings include every service role, payout exclusions and appointment fallback', () => {
  const order = orderAt(now, {
    name: 'Knotless braids',
    price: 1800,
    lineTotalAfterDiscount: 1800,
    commissionPct: 50,
    commissionBase: 1400,
    commission: 700,
    coStaffId: 'co',
    coStaffCommission: 350,
    thirdStaffId: 'third',
    thirdStaffCommission: 100,
    helperStaffId: 'assistant',
    assistantPayment: 200,
  }, { appointmentId: 'appointment-1' });
  const orders = [
    order,
    orderAt(now, { staffId: 'paid', commission: 400 }, { id: 'paid-order' }),
    orderAt(now, { staffId: 'deleted-order', commission: 900 }, { deletedAt: now }),
  ];
  const payouts = [{ itemKey: 'paid-order:0', staffId: 'paid' }];
  const appointments = [{ id: 'appointment-1', staffId: 'appointment-stylist', staffName: 'Linked stylist' }];
  const lines = calculateUnpaidStaffEarnings(orders, payouts, appointments, startOfSunday, startOfNextSunday);
  const totalByStaff = new Map<string, number>();
  for (const line of lines) totalByStaff.set(line.staffId, (totalByStaff.get(line.staffId) || 0) + line.amount);
  assert.deepEqual(Object.fromEntries(totalByStaff), {
    'appointment-stylist': 700,
    co: 350,
    third: 100,
    assistant: 200,
  });
  assert.equal(lines.filter(line => line.role === 'assistant')[0].amount, 200);
  assert.equal(lines.reduce((sum, line) => sum + line.amount, 0), 1350);
});

test('cancelled and deleted appointments exclude all linked order earnings', () => {
  const orders = [
    orderAt(now, { staffId: 'cancelled-staff', commission: 300 }, { id: 'cancelled-order', appointmentId: 'cancelled-appointment' }),
    orderAt(now, { staffId: 'deleted-staff', commission: 400 }, { id: 'deleted-order', appointmentId: 'deleted-appointment' }),
    orderAt(now, { staffId: 'no-show-staff', commission: 500 }, { id: 'no-show-order', appointmentId: 'no-show-appointment' }),
    orderAt(now, { staffId: 'active-staff', commission: 600 }, { id: 'active-order', appointmentId: 'active-appointment' }),
    orderAt(now, { staffId: 'walk-in-staff', commission: 700 }, { id: 'walk-in-order' }),
  ];
  const appointments = [
    { id: 'cancelled-appointment', status: 'cancelled' },
    { id: 'deleted-appointment', status: 'completed', deletedAt: now },
    { id: 'no-show-appointment', status: 'no-show' },
    { id: 'active-appointment', status: 'completed' },
  ];
  const lines = calculateUnpaidStaffEarnings(orders, [], appointments, startOfSunday, startOfNextSunday);
  assert.deepEqual(lines.map(line => line.staffId), ['active-staff', 'walk-in-staff']);
  assert.deepEqual(lines.map(line => line.amount), [600, 700]);
});

test('paid transactions reappear in unpaid calculations only after payout lines are soft-deleted', () => {
  const order = orderAt(now, { staffId: 'stylist', commission: 450 });
  const activePayout = { itemKey: 'order-1769472000000:0', staffId: 'stylist' };
  const matchingKey = `${order.id}:0`;
  const active = calculateUnpaidStaffEarnings([order], [{ ...activePayout, itemKey: matchingKey }], [], startOfSunday, startOfNextSunday);
  const cleared = calculateUnpaidStaffEarnings([order], [{ ...activePayout, itemKey: matchingKey, deletedAt: now }], [], startOfSunday, startOfNextSunday);
  assert.equal(active.length, 0);
  assert.equal(cleared.reduce((sum, line) => sum + line.amount, 0), 450);
});

test('only confirmed successful Paystack transfers suppress unpaid earnings', () => {
  const orders = [
    orderAt(now, { staffId: 'pending', commission: 100 }, { id: 'pending-order' }),
    orderAt(now, { staffId: 'confirmed', commission: 200 }, { id: 'confirmed-order' }),
    orderAt(now, { staffId: 'legacy', commission: 300 }, { id: 'legacy-order' }),
  ];
  const payoutItems = [
    { itemKey: 'pending-order:0' },
    { itemKey: 'confirmed-order:0' },
    { itemKey: 'legacy-order:0' },
  ];
  const payrollItems = [
    { provider: 'paystack', status: 'pending', itemKeys: ['pending-order:0'] },
    { provider: 'paystack', status: 'success', itemKeys: ['confirmed-order:0'] },
    { provider: 'legacy', status: 'success', itemKeys: ['legacy-order:0'] },
  ];
  const confirmedPayoutItems = paystackConfirmedPayoutItems(payoutItems, payrollItems);
  const lines = calculateUnpaidStaffEarnings(orders, confirmedPayoutItems, [], startOfSunday, startOfNextSunday);

  assert.deepEqual(confirmedPayoutItems.map(item => item.itemKey), ['confirmed-order:0']);
  assert.deepEqual(lines.map(line => line.staffId), ['pending', 'legacy']);
});

test('raw payout rows still defer to successful Paystack confirmations when payroll data is supplied', () => {
  const orders = [
    orderAt(now, { staffId: 'pending', commission: 100 }, { id: 'pending-order' }),
    orderAt(now, { staffId: 'confirmed', commission: 200 }, { id: 'confirmed-order' }),
    orderAt(now, { staffId: 'legacy', commission: 300 }, { id: 'legacy-order' }),
  ];
  const payoutItems = [
    { itemKey: 'pending-order:0' },
    { itemKey: 'confirmed-order:0' },
    { itemKey: 'legacy-order:0' },
  ];
  const payrollItems = [
    { provider: 'paystack', status: 'pending', itemKeys: ['pending-order:0'] },
    { provider: 'paystack', status: 'success', itemKeys: ['confirmed-order:0'] },
    { provider: 'legacy', status: 'success', itemKeys: ['legacy-order:0'] },
  ];

  const lines = calculateUnpaidStaffEarnings(orders, payoutItems, [], startOfSunday, startOfNextSunday, payrollItems);

  assert.deepEqual(lines.map(line => line.staffId), ['pending', 'legacy']);
});

test('appointment minutes use assigned service durations and legacy primary-staff fallback', () => {
  assert.equal(staffAppointmentMinutes({ staffId: 'primary', durationMin: 60, items: [{ durationMin: 30 }, { durationMin: 30 }] }, 'primary'), 60);
  assert.equal(staffAppointmentMinutes({ staffId: 'primary', durationMin: 60, items: [{ staffId: 'primary', durationMin: 35 }, { staffId: 'other', durationMin: 25 }] }, 'primary'), 35);
  assert.equal(staffAppointmentMinutes({ staffId: 'other', durationMin: 60, items: [{ staffId: 'primary', durationMin: 35 }, { staffId: 'other', durationMin: 25 }] }, 'primary'), 35);
});
