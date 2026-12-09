import { useEffect, useRef, useState } from 'react';
import { Search, ShoppingCart, X } from 'lucide-react';
import { Card, Button, Modal, Field, Input, Select, toast } from '../components/ui';
import { CustomersApi, ServicesApi, StaffApi, OrdersApi, PosDraftsApi, AppointmentsApi, MembershipsApi, PromotionsApi, fmtMoney } from '../lib/api';
import { MpesaPayModal } from '../components/MpesaPay';
import type { Appointment, Customer, MembershipPlan, Promotion, ServiceItem, Staff, Currency } from '../types';

interface CartLine { key: string; type: 'service'; refId: string; name: string; price: number; currency: Currency; qty: number; staffCount?: 1 | 2; commissionPct?: 30 | 33.35 | 40 | 50; staffId?: string; staffName?: string; coStaffId?: string; coStaffName?: string; thirdStaffId?: string; thirdStaffName?: string; helperStaffId?: string; helperStaffName?: string; assistantPayment?: number; primaryCommission?: number; coStaffCommission?: number; thirdStaffCommission?: number; }

function todayStr() { return new Date().toISOString().slice(0, 10); }
function POS({ onSaleComplete, appointment, currentStaffId }: { onSaleComplete: () => void; appointment?: Appointment; currentStaffId?: string }) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [servingClients, setServingClients] = useState<Customer[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [serviceSearchOpen, setServiceSearchOpen] = useState(false);
  const [serviceSearch, setServiceSearch] = useState('');
  const [staff, setStaff] = useState<Staff[]>([]);
  const [membershipPlans, setMembershipPlans] = useState<MembershipPlan[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [discountPct, setDiscountPct] = useState(0);
  const [promoCode, setPromoCode] = useState('');
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('M-Pesa');
  const [checkingOut, setCheckingOut] = useState(false);
  const [showPay, setShowPay] = useState(false);
  const [receipt, setReceipt] = useState<any>(null);
  const [hasDraft, setHasDraft] = useState(false);
  const staffAutoSelectedClientRef = useRef(false);
  const paymentReferenceRef = useRef('');

  useEffect(() => {
    let active = true;
    setHasDraft(false);
    PosDraftsApi.load(appointment?.id).then(draft => {
      if (!active || !draft || !Array.isArray(draft.cart) || !draft.cart.length) return;
      setCart(draft.cart as CartLine[]);
      setCustomerId(String(draft.customerId || ''));
      setDiscountPct(Number(draft.discountPct || 0));
      setPromoCode(String(draft.promoCode || ''));
      setRedeemPoints(Number(draft.redeemPoints || 0));
      setPaymentMethod(String(draft.paymentMethod || 'M-Pesa'));
      setHasDraft(true);
    }).catch(() => { if (active) toast('Could not load your saved POS draft.', 'error'); });
    return () => { active = false; };
  }, [appointment?.id]);

  useEffect(() => {
    let active = true;
    Promise.all([CustomersApi.list(), ServicesApi.list(), StaffApi.list(), PromotionsApi.list(), MembershipsApi.list()])
      .then(([loadedCustomers, loadedServices, loadedStaff, loadedPromotions, loadedPlans]) => {
        if (!active) return;
        setCustomers(loadedCustomers);
        setServices(loadedServices);
        setStaff(loadedStaff);
        setPromotions(loadedPromotions);
        setMembershipPlans(loadedPlans);
      })
      .catch(() => { if (active) toast('Could not load POS catalog data.', 'error'); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!currentStaffId) return;
    AppointmentsApi.list(todayStr()).then(appointments => {
      const assigned = appointments.filter(item => item.staffId === currentStaffId && ['pending', 'confirmed', 'checked-in', 'in-service'].includes(item.status) && item.customerId);
      const clientIds = new Set(assigned.map(item => item.customerId as string));
      setServingClients(customers.filter(customer => clientIds.has(customer.id)));
      if (appointment?.customerId) return;
      const priorityStatus = ['in-service', 'checked-in', 'confirmed', 'pending'];
      const preferred = priorityStatus
        .map(status => assigned.find(item => item.status === status))
        .find(Boolean);
      const preferredCustomerId = preferred?.customerId || '';
      setCustomerId(previous => {
        if (previous && clientIds.has(previous)) {
          if (!staffAutoSelectedClientRef.current && preferredCustomerId && previous !== preferredCustomerId) {
            staffAutoSelectedClientRef.current = true;
            return preferredCustomerId;
          }
          return previous;
        }
        if (preferredCustomerId) {
          staffAutoSelectedClientRef.current = true;
          return preferredCustomerId;
        }
        return '';
      });
    }).catch(() => toast('Could not load your active clients.', 'error'));
  }, [currentStaffId, customers, appointment?.customerId]);

  useEffect(() => {
    if (!appointment || !services.length || cart.length) return;
    const service = services.find(item => item.id === appointment.serviceId);
    if (service) addService(service, appointment.staffId || currentStaffId);
    if (appointment.customerId) setCustomerId(appointment.customerId);
  }, [appointment, services]);

  const addService = (s: ServiceItem, assignedStaffId = currentStaffId) => {
    const assignedStaff = staff.find(member => member.id === assignedStaffId);
    const staffCount = s.staffCount || 1;
    return setCart(c => [...c, { key: `${s.id}-${Date.now()}`, type: 'service', refId: s.id, name: s.name, price: s.price, currency: s.currency, qty: 1, staffCount, commissionPct: s.commissionPct || (staffCount === 2 ? 33.35 : 50), staffId: assignedStaff?.id, staffName: assignedStaff?.name }]);
  };
  const removeLine = (key: string) => setCart(c => c.filter(l => l.key !== key));
  const setLineStaff = (key: string, staffId: string) => {
    const s = staff.find(x => x.id === staffId);
    setCart(c => c.map(l => l.key === key ? { ...l, staffId: s?.id, staffName: s?.name } : l));
  };
  const setLineCoStaff = (key: string, coStaffId: string) => {
    const coStaff = staff.find(x => x.id === coStaffId);
    setCart(c => c.map(l => l.key === key ? { ...l, coStaffId: coStaff?.id, coStaffName: coStaff?.name } : l));
  };
  const setLineThirdStaff = (key: string, thirdStaffId: string) => {
    const thirdStaff = staff.find(x => x.id === thirdStaffId);
    setCart(c => c.map(l => l.key === key ? { ...l, thirdStaffId: thirdStaff?.id, thirdStaffName: thirdStaff?.name } : l));
  };
  const setStaffCount = (key: string, staffCount: 1 | 2) => setCart(current => current.map(line => line.key === key ? { ...line, staffCount, ...(staffCount === 1 ? { coStaffId: undefined, coStaffName: undefined, coStaffCommission: 0, thirdStaffId: undefined, thirdStaffName: undefined, thirdStaffCommission: 0 } : {}) } : line));
  const toggleThirdStaff = (key: string) => setCart(current => current.map(line => line.key === key ? line.thirdStaffId !== undefined ? { ...line, thirdStaffId: undefined, thirdStaffName: undefined, thirdStaffCommission: 0 } : { ...line, thirdStaffId: '' } : line));
  const setManualAmount = (key: string, field: 'primaryCommission' | 'coStaffCommission' | 'thirdStaffCommission', value: number) => setCart(current => current.map(line => line.key === key ? { ...line, [field]: Math.max(0, value) } : line));
  const setAssistantPayment = (key: string, assistantPayment: number) => setCart(current => current.map(line => line.key === key ? { ...line, assistantPayment: Math.max(0, assistantPayment) } : line));
  const setLineHelper = (key: string, helperStaffId: string) => {
    const helper = staff.find(x => x.id === helperStaffId);
    setCart(c => c.map(l => l.key === key ? { ...l, helperStaffId: helper?.id, helperStaffName: helper?.name, assistantPayment: 0 } : l));
  };

  const customerOptions = currentStaffId ? servingClients : customers;
  const selectedCustomer = customerOptions.find(c => c.id === customerId);
  const nairobiToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const validPromo = promoCode.trim() ? promotions.find(promotion => promotion.active && promotion.approved
    && promotion.code.toUpperCase() === promoCode.trim().toUpperCase()
    && (!promotion.startDate || promotion.startDate <= nairobiToday)
    && (!promotion.endDate || promotion.endDate >= nairobiToday)) : undefined;
  const activeMembership = Boolean(selectedCustomer?.membershipTier && selectedCustomer.membershipTier !== 'none'
    && (!selectedCustomer.membershipExpiry || Number(selectedCustomer.membershipExpiry) >= Date.now()));
  const membershipDiscount = activeMembership
    ? Number(membershipPlans.find(plan => plan.id === selectedCustomer?.membershipPlanId || plan.name === selectedCustomer?.membershipTier)?.discountPct || 0)
    : 0;
  const effectiveDiscountPct = Math.max(discountPct, Number(validPromo?.discountPct || 0), membershipDiscount);
  const defaultCommissionForLine = (line: CartLine) => {
    const lineRevenue = Math.round(line.price * line.qty * (1 - effectiveDiscountPct / 100));
    const commissionBase = Math.max(0, lineRevenue - Number(line.assistantPayment || 0));
    return commissionBase * Number(line.commissionPct || 50) / 100;
  };
  const currencies = Array.from(new Set(cart.map(l => l.currency)));
  const subtotalByCurrency: Record<string, number> = {};
  for (const l of cart) subtotalByCurrency[l.currency] = (subtotalByCurrency[l.currency] || 0) + l.price * l.qty;
  const totalByCurrency: Record<string, number> = {};
  for (const cur of currencies) totalByCurrency[cur] = Math.round((subtotalByCurrency[cur] || 0) * (1 - effectiveDiscountPct / 100));
  const pointsToRedeem = Math.max(0, Math.min(Math.floor(Number(redeemPoints) || 0), Number(selectedCustomer?.loyaltyPoints || 0), Number(totalByCurrency.KES || 0)));
  if (totalByCurrency.KES !== undefined) totalByCurrency.KES = Math.max(0, totalByCurrency.KES - pointsToRedeem);
  const serviceTotal = cart.filter(line => line.type === 'service').reduce((sum, line) => sum + line.price * line.qty, 0);
  const serviceTotalAfterDiscount = Math.round(serviceTotal * (1 - effectiveDiscountPct / 100));
  const assistantTotal = cart
    .filter(line => line.type === 'service' && line.helperStaffId)
    .reduce((sum, line) => sum + Number(line.assistantPayment || 0), 0);
  const expectedIncome = cart.reduce((sum, line) => {
    const lineRevenue = Math.round(line.price * line.qty * (1 - effectiveDiscountPct / 100));
    const commissionBase = Math.max(0, lineRevenue - Number(line.assistantPayment || 0));
    const defaultCommission = commissionBase * Number(line.commissionPct || 50) / 100;
    const primary = line.primaryCommission ?? defaultCommission;
    const coStaff = line.coStaffId ? line.coStaffCommission ?? defaultCommission : 0;
    const thirdStaff = line.thirdStaffId ? line.thirdStaffCommission ?? defaultCommission : 0;
    return sum + Number(primary || 0) + Number(coStaff || 0) + Number(thirdStaff || 0) + Number(line.assistantPayment || 0);
  }, 0);

  const applyDraft = (draft: Record<string, any>) => {
    setCart(draft.cart as CartLine[]); setCustomerId(String(draft.customerId || '')); setDiscountPct(Number(draft.discountPct || 0)); setPromoCode(String(draft.promoCode || '')); setRedeemPoints(Number(draft.redeemPoints || 0)); setPaymentMethod(String(draft.paymentMethod || 'M-Pesa'));
  };
  const saveDraft = async () => {
    if (!cart.length) { toast('Add a service or product before saving a draft.', 'error'); return; }
    try {
      await PosDraftsApi.save({ appointmentId: appointment?.id || '', cart, customerId, discountPct, promoCode, redeemPoints, paymentMethod });
      setHasDraft(true);
      toast('POS draft saved.', 'success');
    } catch (cause: any) {
      toast(cause?.message || 'Could not save the POS draft.', 'error');
    }
  };
  const restoreDraft = async () => {
    try {
      const draft = await PosDraftsApi.load(appointment?.id);
      if (!draft || !Array.isArray(draft.cart) || !draft.cart.length) { toast('No saved draft was found.', 'error'); return; }
      applyDraft(draft);
      toast('POS draft restored.', 'success');
    } catch (cause: any) {
      toast(cause?.message || 'Could not restore the POS draft.', 'error');
    }
  };

  const doCheckout = async (mpesaReceiptNumber?: string) => {
    setCheckingOut(true);
    try {
      const { data } = await OrdersApi.checkout({
        customerId: selectedCustomer?.id || null,
        customerName: selectedCustomer?.name || 'Walk-in Customer',
          items: cart.map(l => ({
            type: l.type,
            refId: l.refId,
            name: l.name,
            price: l.price,
            currency: l.currency,
            qty: l.qty,
            staffCount: l.staffCount || 1, commissionPct: l.commissionPct || 50, staffId: l.staffId || null, staffName: l.staffName || null, coStaffId: l.staffCount === 2 ? l.coStaffId || null : null, coStaffName: l.staffCount === 2 ? l.coStaffName || null : null, thirdStaffId: l.thirdStaffId || null, thirdStaffName: l.thirdStaffName || null, helperStaffId: l.helperStaffId || null, helperStaffName: l.helperStaffName || null, assistantPayment: Number(l.assistantPayment || 0), primaryCommission: l.primaryCommission, coStaffCommission: l.coStaffCommission, thirdStaffCommission: l.thirdStaffCommission,
          })),
        discountPct, paymentMethod, promoCode: promoCode.trim() || undefined, redeemPoints: redeemPoints || undefined, mpesaReceiptNumber, appointmentId: appointment?.id,
        mpesaReferenceId: paymentReferenceRef.current || undefined,
      });
      setReceipt({ ...data, customerName: selectedCustomer?.name || 'Walk-in Customer', items: cart, paymentMethod });
      setCart([]); setDiscountPct(0); setCustomerId(''); setPromoCode(''); setRedeemPoints(0); setShowPay(false); paymentReferenceRef.current = '';
      PosDraftsApi.clear(appointment?.id).catch(() => undefined); setHasDraft(false);
      window.dispatchEvent(new CustomEvent('braidys:appointment-completed', {
        detail: { appointmentId: appointment?.id || null },
      }));
      onSaleComplete();
    } catch (err: any) {
      console.error('Checkout error:', err);
      const msg = err?.message || 'Checkout failed. Please try again.';
      toast(msg, 'error');
      setShowPay(false);
    } finally {
      setCheckingOut(false);
    }
  };

  const checkout = () => {
    if (cart.length === 0) { toast('Cart is empty.', 'error'); return; }
    if (promoCode.trim() && !validPromo) { toast('That promo code is invalid or expired.', 'error'); return; }
    if (currentStaffId && !customerId) { toast('Please select a client you are serving.', 'error'); return; }
    const missingStaff = cart.find(l => !l.staffId);
    if (missingStaff) { toast('Assign a staff member to every service before checkout.', 'error'); return; }
    const missingCoStaff = cart.find(l => l.staffCount === 2 && !l.coStaffId);
    if (missingCoStaff) { toast(`Assign the co-staff member for ${missingCoStaff.name}.`, 'error'); return; }
    const missingThirdStaff = cart.find(l => l.thirdStaffId !== undefined && !l.thirdStaffId);
    if (missingThirdStaff) { toast(`Assign the third staff member for ${missingThirdStaff.name}.`, 'error'); return; }
    const missingAssistantFee = cart.find(l => l.helperStaffId && Number(l.assistantPayment || 0) <= 0);
    if (missingAssistantFee) { toast(`Enter the assistant fee for ${missingAssistantFee.name} before checkout.`, 'error'); return; }
    const invalidSplit = cart.find(line => {
      const commissionBase = Math.max(0, Math.round(line.price * line.qty * (1 - discountPct / 100)) - Number(line.assistantPayment || 0));
      const hasCoStaff = Boolean(line.coStaffId);
      const hasThirdStaff = Boolean(line.thirdStaffId);
      if (!hasCoStaff && !hasThirdStaff) return false;
      const defaultCommission = commissionBase * Number(line.commissionPct || 50) / 100;
      const splitTotal = Number(line.primaryCommission ?? defaultCommission)
        + (hasCoStaff ? Number(line.coStaffCommission ?? defaultCommission) : 0)
        + (hasThirdStaff ? Number(line.thirdStaffCommission ?? defaultCommission) : 0);
      return !Number.isFinite(splitTotal) || splitTotal < 0 || splitTotal > commissionBase;
    });
    if (invalidSplit) { toast(`Enter each staff member's earnings for ${invalidSplit.name}, keeping the total within the service balance.`, 'error'); return; }
    const kesDue = totalByCurrency.KES || 0;
    if (paymentMethod === 'M-Pesa' && kesDue > 0) {
      paymentReferenceRef.current = `pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      setShowPay(true);
    } else {
      doCheckout();
    }
  };

  const searchTerm = serviceSearch.trim().toLowerCase();
  const visibleServices = services.filter(service => !searchTerm
    || service.name.toLowerCase().includes(searchTerm)
    || service.category.toLowerCase().includes(searchTerm));
  const categories = Array.from(new Set(visibleServices.map(service => service.category)));
  const assignableStaff = staff.filter(member => member.employmentStatus !== 'laid-off' && member.status !== 'off');

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2"><ShoppingCart size={20} aria-hidden="true" />{appointment ? `Complete ${appointment.customerName}'s appointment` : 'Point of Sale'}</h1><p className="text-sm text-[#6E6E73]">{appointment ? 'Review the exact total and record payment to complete the appointment.' : 'Build a cart, assign staff, and take payment in KES or USD. Add multiple services from different staff for joint work.'}</p></div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Services</h2>
            <div className="flex items-center gap-2">
              {serviceSearchOpen && <Input autoFocus aria-label="Search services" placeholder="Search services" value={serviceSearch} onChange={event => setServiceSearch(event.target.value)} className="w-48" />}
              <Button type="button" size="sm" variant="secondary" aria-label={serviceSearchOpen ? 'Close service search' : 'Search services'} title={serviceSearchOpen ? 'Close service search' : 'Search services'} aria-expanded={serviceSearchOpen} onClick={() => {
                setServiceSearchOpen(open => !open);
                if (serviceSearchOpen) setServiceSearch('');
              }}>{serviceSearchOpen ? <X size={15} aria-hidden="true" /> : <Search size={15} aria-hidden="true" />}</Button>
            </div>
          </div>
          <div className="space-y-5">
              {categories.length === 0 ? <p className="text-sm text-[#6E6E73]">No services match your search.</p> : categories.map(cat => (
                <div key={cat}>
                  <h3 className="text-xs font-semibold text-[#6E6E73] uppercase tracking-wide mb-2">{cat}</h3>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {visibleServices.filter(service => service.category === cat).map(s => (
                      <button key={s.id} onClick={() => addService(s)} className={`text-left rounded-2xl border p-3 hover:border-[#0071e3]/40 hover:shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3] ${s.commissionPct === 40 ? 'border-amber-300 bg-amber-50/40' : s.commissionPct === 50 ? 'border-blue-300 bg-blue-50/40' : 'border-black/5 bg-white'}`}>
                        <div className="flex items-center justify-between gap-2"><p className="font-medium text-sm">{s.name}</p>{s.commissionPct === 40 ? <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">40%</span> : s.commissionPct === 50 ? <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800">50%</span> : null}</div>
                        <p className="text-xs text-[#6E6E73]">{fmtMoney(s.price, s.currency)} · {s.durationMin} min</p>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        </div>

        <Card className="p-5 h-fit sticky top-24">
          <h2 className="font-semibold mb-1">Cart</h2>
          <p className="text-xs text-[#6E6E73] mb-3">Assign each service to the staff member who performed it. Multiple services from different staff = joint work.</p>
          {cart.length === 0 ? <p className="text-sm text-[#6E6E73]">Add services to get started.</p> : (
            <div className="space-y-3 mb-4">
              {cart.map(l => (
                <div key={l.key} className="border-b border-black/5 pb-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-sm font-medium">{l.name}</p>
                      <p className="text-xs text-[#6E6E73]">{fmtMoney(l.price, l.currency)} × {l.qty}</p>
                      <p className="text-xs text-[#6E6E73]">{l.staffCount || 1} staff · {l.commissionPct || 50}% commission{l.staffName ? ` · ${l.staffName}` : ''}</p>
                    </div>
                    <button onClick={() => removeLine(l.key)} aria-label={`Remove ${l.name} from cart`} className="text-xs text-[#FF3B30] hover:underline">Remove</button>
                  </div>
                  <div className="mt-1 space-y-1.5">
                      <Select aria-label={`Assign staff for ${l.name}`} className="text-xs py-1.5" value={l.staffId || ''} onChange={e => setLineStaff(l.key, e.target.value)}>
                        <option value="">Assign staff…</option>
                        {assignableStaff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </Select>
                      <div className="flex gap-2"><Button size="sm" variant="secondary" onClick={() => setStaffCount(l.key, l.staffCount === 2 ? 1 : 2)}>{l.staffCount === 2 ? 'Use single staff' : 'Split with co-staff'}</Button>{l.staffCount === 2 && <Button size="sm" variant="secondary" onClick={() => toggleThirdStaff(l.key)}>{l.thirdStaffId !== undefined ? 'Remove third staff' : 'Add third staff'}</Button>}</div>
                      {l.staffCount === 2 && <Select aria-label={`Assign co-staff for ${l.name}`} className="text-xs py-1.5" value={l.coStaffId || ''} onChange={e => setLineCoStaff(l.key, e.target.value)}>
                        <option value="">Assign co-staff...</option>
                        {assignableStaff.filter(s => s.id !== l.staffId).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </Select>}
                      {l.thirdStaffId !== undefined && <Select aria-label={`Assign third staff for ${l.name}`} className="text-xs py-1.5" value={l.thirdStaffId} onChange={e => setLineThirdStaff(l.key, e.target.value)}><option value="">Assign third staff...</option>{assignableStaff.filter(s => s.id !== l.staffId && s.id !== l.coStaffId).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>}
                      <Select aria-label={`Assign assistant for ${l.name}`} className="text-xs py-1.5" value={l.helperStaffId || ''} onChange={e => setLineHelper(l.key, e.target.value)}>
                        <option value="">No assistant</option>
                        {assignableStaff.filter(s => s.id !== l.staffId).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </Select>
                      {(l.staffCount === 2 || l.thirdStaffId !== undefined || l.helperStaffId) && <div className="grid grid-cols-2 gap-2">
                        <Field label="Primary earns (KES)" htmlFor={`primary-commission-${l.key}`}><Input id={`primary-commission-${l.key}`} type="number" min={0} value={l.primaryCommission ?? defaultCommissionForLine(l)} onChange={e => setManualAmount(l.key, 'primaryCommission', Number(e.target.value))} className="py-1.5 text-xs" /></Field>
                        {l.staffCount === 2 && <Field label="Co-staff earns (KES)" htmlFor={`co-commission-${l.key}`}><Input id={`co-commission-${l.key}`} type="number" min={0} value={l.coStaffCommission ?? defaultCommissionForLine(l)} onChange={e => setManualAmount(l.key, 'coStaffCommission', Number(e.target.value))} className="py-1.5 text-xs" /></Field>}
                        {l.thirdStaffId !== undefined && <Field label="Third staff earns (KES)" htmlFor={`third-commission-${l.key}`}><Input id={`third-commission-${l.key}`} type="number" min={0} value={l.thirdStaffCommission ?? defaultCommissionForLine(l)} onChange={e => setManualAmount(l.key, 'thirdStaffCommission', Number(e.target.value))} className="py-1.5 text-xs" /></Field>}
                        {l.helperStaffId && <Field label="Assistant fee (KES)" htmlFor={`assistant-fee-${l.key}`}><Input id={`assistant-fee-${l.key}`} type="number" min={0} value={l.assistantPayment ?? 0} onChange={e => setAssistantPayment(l.key, Number(e.target.value))} className="py-1.5 text-xs" /></Field>}
                      </div>}
                      {(l.staffCount === 2 || l.thirdStaffId) && <p className="text-xs text-[#6E6E73]">Earnings default to the service commission rate; adjust the split if needed.</p>}
                      {l.helperStaffId && <p className="text-xs text-[#6E6E73]">Enter the assistant's agreed fee before payment.</p>}
                    </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-3">
            <Field label={`Customer${currentStaffId ? ' (required)' : ''}`} htmlFor="pos-customer">
              <Select id="pos-customer" value={customerId} onChange={e => setCustomerId(e.target.value)} className={currentStaffId && !customerId ? 'border-red-500' : ''}>
                {!currentStaffId && <option value="">Walk-in Customer</option>}
                {currentStaffId && !customerId && <option value="">Select a client...</option>}
                {customerOptions.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>

            {(() => {
              const servicesByStaff = new Map<string, { name: string; items: CartLine[]; total: number }>();
              for (const line of cart.filter(l => l.type === 'service')) {
                const staffId = line.staffId || 'unassigned';
                const staffName = line.staffName || 'Unassigned';
                const entry = servicesByStaff.get(staffId) || { name: staffName, items: [], total: 0 };
                entry.items.push(line);
                entry.total += line.price * line.qty;
                servicesByStaff.set(staffId, entry);
              }
              const multiStaff = servicesByStaff.size > 1;
              if (multiStaff && cart.some(l => l.type === 'service')) {
                return (
                  <div className="rounded-xl bg-blue-50 border border-blue-200 p-3">
                    <p className="text-xs font-semibold text-blue-900 mb-2">👥 Joint Work Breakdown</p>
                    <div className="space-y-2">
                      {Array.from(servicesByStaff.values()).map(entry => (
                        <div key={entry.name} className="text-xs">
                          <p className="font-medium text-blue-800">{entry.name}</p>
                          <ul className="ml-2 text-blue-700 space-y-0.5">
                            {entry.items.map(item => (
                              <li key={item.key}>
                                · {item.name} {item.qty > 1 ? `× ${item.qty}` : ''} — {fmtMoney(item.price * item.qty, item.currency)}
                              </li>
                            ))}
                          </ul>
                          <p className="font-semibold text-blue-900 mt-1">Subtotal: {fmtMoney(entry.total, 'KES')}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              }
              return null;
            })()}
            
            <Field label="Discount %" htmlFor="pos-discount"><Input id="pos-discount" type="number" min={0} max={100} value={discountPct} onChange={e => setDiscountPct(Number(e.target.value))} /></Field>
            <Field label="Promo code (optional)" htmlFor="pos-promo"><Input id="pos-promo" value={promoCode} onChange={e => setPromoCode(e.target.value.toUpperCase())} placeholder="e.g. TUESDAY15" /></Field>
            {customerId && (selectedCustomer?.loyaltyPoints || 0) > 0 && (
              <Field label={`Redeem loyalty points (has ${selectedCustomer?.loyaltyPoints})`} htmlFor="pos-points"><Input id="pos-points" type="number" min={0} max={selectedCustomer?.loyaltyPoints || 0} value={redeemPoints} onChange={e => setRedeemPoints(Number(e.target.value))} /></Field>
            )}
            <Field label="Payment method" htmlFor="pos-payment">
              <Select id="pos-payment" value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)}>
                <option>M-Pesa</option><option>Cash</option><option>Card</option>
              </Select>
            </Field>
            {appointment && paymentMethod !== 'M-Pesa' && <p className="rounded-xl bg-[#0071e3]/10 px-3 py-2 text-sm text-[#0058b0]">{paymentMethod === 'Cash' ? 'Ask the client to pay the receptionist in cash.' : 'Ask the client to present their card to the receptionist.'}</p>}
          </div>

          <div className="border-t border-black/5 mt-4 pt-4 space-y-1 text-sm">
            {appointment && <>
              <div className="flex justify-between"><span>Service fee total</span><span>{fmtMoney(serviceTotal, 'KES')}</span></div>
              <div className="flex justify-between"><span>Service total after discount</span><span>{fmtMoney(serviceTotalAfterDiscount, 'KES')}</span></div>
              <div className="flex justify-between"><span>Assistant compensation</span><span>-{fmtMoney(assistantTotal, 'KES')}</span></div>
              <div className="flex justify-between font-medium"><span>Expected staff earnings</span><span>{fmtMoney(expectedIncome, 'KES')}</span></div>
            </>}
            {currencies.length === 0 ? (
              <div className="flex justify-between font-semibold text-base"><span>Total</span><span>{fmtMoney(0, 'KES')}</span></div>
            ) : currencies.map(cur => (
              <div key={cur} className="flex justify-between font-semibold text-base"><span>Total ({cur})</span><span>{fmtMoney(totalByCurrency[cur], cur)}</span></div>
            ))}
          </div>
          <div className="mt-4 flex gap-2"><Button className="flex-1" variant="secondary" onClick={saveDraft} disabled={checkingOut || cart.length === 0}>Save draft</Button>{hasDraft && <Button className="flex-1" variant="secondary" onClick={restoreDraft} disabled={checkingOut}>Restore draft</Button>}</div>
          <Button className="w-full mt-2" onClick={checkout} disabled={checkingOut || cart.length === 0 || (currentStaffId && !customerId)}>{checkingOut ? 'Processing…' : paymentMethod === 'M-Pesa' && (totalByCurrency.KES || 0) > 0 ? 'Pay with M-Pesa' : 'Charge'}</Button>
        </Card>
      </div>

      {showPay && (
        <MpesaPayModal
          amountKES={totalByCurrency.KES || 0}
          purpose="pos_sale"
          referenceId={paymentReferenceRef.current}
          initialPhone={selectedCustomer?.phone}
          onClose={() => setShowPay(false)}
          onSuccess={(receipt) => doCheckout(receipt)}
        />
      )}

      {receipt && (
        <Modal title="Payment Successful" onClose={() => setReceipt(null)} footer={<Button onClick={() => setReceipt(null)}>Done</Button>}>
          <div className="space-y-3 text-sm">
            <p className="text-[#6E6E73]">Receipt #{receipt.id?.slice(0, 8)} · {receipt.paymentMethod}</p>
            <p className="font-medium">{receipt.customerName}</p>
            
            {(() => {
              const itemsByStaff = new Map<string, CartLine[]>();
              for (const item of receipt.items) {
                const staffKey = item.staffName || 'No staff assigned';
                const items = itemsByStaff.get(staffKey) || [];
                items.push(item);
                itemsByStaff.set(staffKey, items);
              }
              if (itemsByStaff.size > 1 && receipt.items.some((i: CartLine) => i.type === 'service')) {
                return (
                  <div className="rounded-lg bg-blue-50 border border-blue-200 p-2">
                    <p className="text-xs font-semibold text-blue-900 mb-2">👥 Joint Work Summary</p>
                    <ul className="space-y-1 text-xs">
                      {Array.from(itemsByStaff.entries()).map(([staff, items]) => (
                        <li key={staff}>
                          <p className="font-medium text-blue-800">{staff}</p>
                          <ul className="ml-2 text-blue-700">
                            {items.filter(i => i.type === 'service').map((item, idx) => (
                              <li key={idx}>· {item.name} {item.qty > 1 ? `× ${item.qty}` : ''} — {fmtMoney(item.price * item.qty, item.currency)}</li>
                            ))}
                          </ul>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              }
              return null;
            })()}
            
            <ul className="divide-y divide-black/5">
              {receipt.items.map((l: CartLine) => (
                <li key={l.key} className="py-2 flex justify-between"><span>{l.name} × {l.qty}</span><span>{fmtMoney(l.price * l.qty, l.currency)}</span></li>
              ))}
            </ul>
            <div className="border-t border-black/5 pt-3 space-y-1">
              {Object.keys(receipt.totalByCurrency || {}).map(cur => (
                <div key={cur} className="flex justify-between font-semibold"><span>Total Paid ({cur})</span><span>{fmtMoney(receipt.totalByCurrency[cur], cur)}</span></div>
              ))}
            </div>
            {receipt.discountSource && receipt.discountSource !== 'none' && <p className="text-xs text-[#6E6E73]">Discount applied via {receipt.discountSource}.</p>}
            {receipt.pointsRedeemed > 0 && <p className="text-xs text-[#6E6E73]">{receipt.pointsRedeemed} loyalty points redeemed.</p>}
          </div>
        </Modal>
      )}
    </div>
  );
}

export default POS;
