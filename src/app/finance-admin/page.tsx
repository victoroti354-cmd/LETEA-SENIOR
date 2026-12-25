import type { Metadata } from 'next';
import LivePortalShell from '@/components/live/LivePortalShell';
import { Landmark, ReceiptText, WalletCards } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Finance Admin',
  robots: { index: false, follow: false },
};

export default function FinanceAdminPage() {
  return (
    <LivePortalShell
      role="finance_admin"
      title="Finance Admin"
      subtitle="Fee accounts, authorised payments, balances, statements and financial audit records."
      navigation={[
        { title: 'Overview', href: '/finance-admin' },
        { title: 'Fee accounts', href: '/finance-admin/accounts', icon: WalletCards },
        { title: 'Fee structures', href: '/finance-admin/structures', icon: Landmark },
        { title: 'Payments', href: '/finance-admin/payments', icon: ReceiptText },
        { title: 'Receipts', href: '/finance-admin/receipts', icon: ReceiptText },
      ]}
      metrics={[
        { label: 'Fee accounts', table: 'fee_accounts' },
        { label: 'Fee structures', table: 'fee_structures' },
        { label: 'Payments', table: 'fee_payments' },
      ]}
    />
  );
}
