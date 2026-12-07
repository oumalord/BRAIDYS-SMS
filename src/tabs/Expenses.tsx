import { useEffect, useState } from 'react';
import { Download, Pencil, Plus, ReceiptText, Trash2 } from 'lucide-react';
import { Card, Button, Field, Input, Select, EmptyState, LoadingState, toast } from '../components/ui';
import { downloadCSV, ExpensesApi, fmtMoney } from '../lib/api';
import type { Expense, Role } from '../types';

function todayInNairobi() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const part = (type: string) => parts.find(value => value.type === type)?.value || '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export default function Expenses({ role, branchId }: { role: Role; branchId: string }) {
  const canManage = role === 'owner' || role === 'admin';
  const [items, setItems] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState('');
  const [form, setForm] = useState({ date: todayInNairobi(), category: 'Supplies', amount: '', note: '' });

  const load = () => {
    setLoading(true);
    ExpensesApi.list(branchId)
      .then(setItems)
      .catch((cause: any) => toast(cause?.message || 'Could not load expenses.', 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (canManage) load();
  }, [branchId, canManage]);

  const openNewExpense = () => {
    setEditingId(null);
    setSaveError('');
    setForm({ date: todayInNairobi(), category: 'Supplies', amount: '', note: '' });
    setOpen(true);
  };

  const editExpense = (expense: Expense) => {
    setEditingId(expense.id);
    setSaveError('');
    setForm({ date: expense.date, category: expense.category, amount: String(expense.amount), note: expense.note || expense.description || '' });
    setOpen(true);
  };

  const closeForm = () => {
    setOpen(false);
    setEditingId(null);
    setSaveError('');
  };

  const save = async () => {
    setSaveError('');
    const amount = Number(form.amount);
    if (!form.date || !Number.isFinite(amount) || amount <= 0) {
      const message = 'Choose a date and enter an amount greater than zero.';
      setSaveError(message);
      toast(message, 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = { ...form, amount, description: form.note.trim() || form.category, branchId };
      if (editingId) {
        await ExpensesApi.update(editingId, payload);
        toast('Expense updated.', 'success');
      } else {
        await ExpensesApi.create(payload);
        toast('Expense recorded.', 'success');
      }
      closeForm();
      setForm({ date: todayInNairobi(), category: 'Supplies', amount: '', note: '' });
      load();
    } catch (cause: any) {
      const message = cause?.message || 'Could not record expense.';
      setSaveError(message);
      toast(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (expense: Expense) => {
    if (!window.confirm(`Delete ${fmtMoney(expense.amount, 'KES')} expense for ${expense.category}?`)) return;
    try {
      await ExpensesApi.remove(expense.id);
      toast('Expense deleted.', 'success');
      load();
    } catch (cause: any) {
      toast(cause?.message || 'Could not delete expense.', 'error');
    }
  };

  const total = items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const thisWeekStart = (() => {
    const [year, month, day] = todayInNairobi().split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    date.setUTCDate(date.getUTCDate() - date.getUTCDay());
    return date.toISOString().slice(0, 10);
  })();
  const weekTotal = items.filter(item => item.date >= thisWeekStart).reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const exportExpenses = () => {
    const rows: (string | number)[][] = [
      ['Date', 'Category', 'Note', 'Amount (KES)'],
      ...[...items].sort((first, second) => first.date.localeCompare(second.date)).map(item => [
        item.date, item.category, item.note || item.description || '', item.amount,
      ]),
      ['TOTAL', '', '', total],
    ];
    downloadCSV(`braidy-salon-expenses-${todayInNairobi()}.csv`, rows);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><h1 className="text-2xl font-semibold tracking-tight">Expenses</h1><p className="text-sm text-[#6E6E73]">Record daily costs and keep branch spending accurate.</p></div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={exportExpenses} disabled={!items.length}><Download size={16} aria-hidden="true" />Download CSV</Button>
          {canManage && <Button onClick={openNewExpense}><Plus size={16} aria-hidden="true" />Add Expense</Button>}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-5"><p className="text-xs text-[#6E6E73]">This week</p><p className="mt-1 text-2xl font-semibold">{fmtMoney(weekTotal, 'KES')}</p></Card>
        <Card className="p-5"><p className="text-xs text-[#6E6E73]">All recorded expenses</p><p className="mt-1 text-2xl font-semibold">{fmtMoney(total, 'KES')}</p></Card>
      </div>

      <Card className="p-5">
        {loading ? <LoadingState label="Loading expenses…" /> : items.length === 0 ? (
          <EmptyState icon={ReceiptText} title="No expenses recorded" description="Add rent, supplies, utilities or other daily business costs." />
        ) : (
          <ul className="divide-y divide-black/5">
            {[...items].sort((a, b) => b.date.localeCompare(a.date)).map(item => (
              <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0"><p className="font-medium">{item.category}</p><p className="truncate text-xs text-[#6E6E73]">{item.note || item.description || 'No note'} · {item.date}</p></div>
                <div className="flex shrink-0 items-center gap-2"><p className="font-semibold">{fmtMoney(item.amount, 'KES')}</p>{canManage && <><button type="button" aria-label={`Edit ${item.category} expense`} title="Edit expense" onClick={() => editExpense(item)} className="rounded-lg p-2 text-[#2F6BFF] hover:bg-[#2F6BFF]/10"><Pencil size={16} /></button><button type="button" aria-label={`Delete ${item.category} expense`} title="Delete expense" onClick={() => remove(item)} className="rounded-lg p-2 text-[#b0201a] hover:bg-[#b0201a]/10"><Trash2 size={16} /></button></>}</div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {open && <form className="contents" onSubmit={event => { event.preventDefault(); void save(); }}><Card className="p-5"><div className="mb-4"><h2 className="font-semibold">{editingId ? 'Edit Expense' : 'Record Expense'}</h2></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Date" htmlFor="expense-date"><Input id="expense-date" type="date" value={form.date} onChange={event => setForm(current => ({ ...current, date: event.target.value }))} /></Field><Field label="Category" htmlFor="expense-category"><Select id="expense-category" value={form.category} onChange={event => setForm(current => ({ ...current, category: event.target.value }))}><option>Rent</option><option>Utilities</option><option>Supplies</option><option>Salaries</option><option>Marketing</option><option>Repairs</option><option>Transport</option><option>Other</option></Select></Field><Field label="Amount (KES)" htmlFor="expense-amount"><Input id="expense-amount" type="number" min="0" step="0.01" value={form.amount} onChange={event => setForm(current => ({ ...current, amount: event.target.value }))} /></Field><Field label="Note" htmlFor="expense-note"><Input id="expense-note" value={form.note} onChange={event => setForm(current => ({ ...current, note: event.target.value }))} placeholder="Optional description" /></Field></div>{saveError && <p role="alert" className="mt-4 text-sm text-[#b0201a]">{saveError}</p>}<div className="mt-5 flex justify-end gap-2"><Button type="button" variant="secondary" onClick={closeForm}>Cancel</Button><Button type="submit" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save Changes' : 'Save Expense'}</Button></div></Card></form>}
    </div>
  );
}
