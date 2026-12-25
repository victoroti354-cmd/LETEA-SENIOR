import LivePortalShell from '@/components/live/LivePortalShell';
import LiveRecordsView, { type LiveTableName } from '@/components/live/LiveRecordsView';
import FeePaymentForm from '@/components/finance/FeePaymentForm';
import { Landmark, ReceiptText, WalletCards } from 'lucide-react';

export default async function FinanceModulePage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const tableMap: Record<string, LiveTableName> = {
    accounts: 'fee_accounts',
    structures: 'fee_structures',
    payments: 'fee_payments',
    receipts: 'fee_payments',
  };
  const table = tableMap[section];
  if (table) return <LiveRecordsView
    role="finance_admin"
    title={`Finance · ${section.replaceAll('-', ' ')}`}
    table={table}
    backHref="/finance-admin"
    beforeTable={section === 'payments' ? <FeePaymentForm /> : undefined}
  />;
  return <LivePortalShell role="finance_admin" title="Finance Admin" subtitle={`Module: ${section.replaceAll('-', ' ')}`} navigation={[
    { title: 'Overview', href: '/finance-admin' },
    { title: 'Fee accounts', href: '/finance-admin/accounts', icon: WalletCards },
    { title: 'Fee structures', href: '/finance-admin/structures', icon: Landmark },
    { title: 'Payments', href: '/finance-admin/payments', icon: ReceiptText },
    { title: 'Receipts', href: '/finance-admin/receipts', icon: ReceiptText },
  ]} metrics={[{ label: 'Fee accounts', table: 'fee_accounts' }, { label: 'Fee structures', table: 'fee_structures' }, { label: 'Payments', table: 'fee_payments' }]} />;
}
