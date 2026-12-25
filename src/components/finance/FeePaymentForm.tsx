'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';

const fieldClass = 'mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-700/10';

export default function FeePaymentForm() {
  const [accounts, setAccounts] = useState<Array<{ id: string; student_id: string; amount_due_kes: number }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState('');

  useEffect(() => {
    let active = true;
    async function loadAccounts() {
      try {
        const supabase = createSupabaseBrowserClient();
        const { data, error: accountError } = await supabase
          .from('fee_accounts')
          .select('id, student_id, amount_due_kes')
          .limit(500);
        if (accountError) throw accountError;
        if (active) setAccounts(data ?? []);
      } catch (accountError) {
        if (active) setError(accountError instanceof Error ? accountError.message : 'Fee accounts could not be loaded.');
      }
    }
    void loadAccounts();
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const accountId = String(values.get('feeAccountId') ?? '').trim();
    const amount = Number(values.get('amount'));
    const method = String(values.get('method') ?? '');
    const reference = String(values.get('reference') ?? '').trim();

    setError('');
    setReceipt('');
    if (!accounts.some((account) => account.id === accountId)) {
      setError('Select a visible fee account.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) / 100 !== amount) {
      setError('Enter a positive payment amount with no more than two decimal places.');
      return;
    }

    setBusy(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error: paymentError } = await supabase.rpc('record_fee_payment', {
        target_fee_account_id: accountId,
        payment_amount: amount,
        payment_method: method,
        payment_reference: reference || null,
      });
      if (paymentError) throw paymentError;
      if (!data) throw new Error('The payment was not assigned a receipt number.');
      form.reset();
      setReceipt(data);
    } catch (paymentError) {
      setError(paymentError instanceof Error ? paymentError.message : 'The fee payment could not be recorded.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mb-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
      <h2 className="text-lg font-bold text-navy">Record fee payment</h2>
      <p className="text-sm leading-6 text-slate-600">The database validates your role, balance and payment details before recording a payment.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-semibold text-slate-700">Fee account ID
          <select className={fieldClass} name="feeAccountId" required defaultValue="" disabled={accounts.length === 0}>
            <option value="" disabled>{accounts.length === 0 ? 'No visible fee accounts' : 'Select a fee account'}</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                Student {account.student_id} · amount due KES {account.amount_due_kes.toLocaleString('en-KE')}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold text-slate-700">Amount (KES)
          <input className={fieldClass} name="amount" type="number" min="0.01" step="0.01" required />
        </label>
        <label className="block text-sm font-semibold text-slate-700">Payment method
          <select className={fieldClass} name="method" defaultValue="cash" required>
            <option value="cash">Cash</option>
            <option value="bank_transfer">Bank transfer</option>
            <option value="cheque">Cheque</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label className="block text-sm font-semibold text-slate-700">Reference (optional)
          <input className={fieldClass} name="reference" maxLength={100} />
        </label>
      </div>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}
      {receipt && <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">Payment recorded. Receipt: <strong>{receipt}</strong></p>}
      <button type="submit" disabled={busy} className="rounded-full bg-gold px-5 py-3 text-sm font-bold text-navy disabled:opacity-60">{busy ? 'Recording…' : 'Record payment'}</button>
    </form>
  );
}
