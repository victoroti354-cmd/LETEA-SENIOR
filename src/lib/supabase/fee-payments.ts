import type { FeePaymentCommand } from '@/lib/school-domain';
import { requireSchoolRole } from '@/lib/supabase/auth';

export async function recordSchoolFeePayment(command: FeePaymentCommand): Promise<string> {
  if (!Number.isFinite(command.amountKes)
    || command.amountKes <= 0
    || command.amountKes > 9999999999.99
    || Math.round(command.amountKes * 100) / 100 !== command.amountKes) {
    throw new Error('Payment amount must be positive and use no more than two decimal places.');
  }
  if (command.reference && command.reference.length > 100) {
    throw new Error('Payment reference cannot exceed 100 characters.');
  }

  const { supabase } = await requireSchoolRole(['finance_admin', 'principal_admin', 'system_super_admin', 'admin']);
  const { data: receiptNumber, error } = await supabase.rpc('record_fee_payment', {
    target_fee_account_id: command.feeAccountId,
    payment_amount: command.amountKes,
    payment_method: command.method,
    payment_reference: command.reference ?? null,
  });
  if (error) throw new Error(`The fee payment could not be recorded: ${error.message}`);
  if (!receiptNumber) throw new Error('The fee payment was not assigned a receipt number.');
  return receiptNumber;
}
