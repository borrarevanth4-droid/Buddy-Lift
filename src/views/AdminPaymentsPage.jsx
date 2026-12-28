import { useEffect, useState } from 'react';
import { CreditCard, Ticket } from 'lucide-react';
import PaymentsSection from '@/components/admin/PaymentsSection';
import CouponsSection from '@/components/admin/CouponsSection';
import { SectionTabs } from '@/components/admin/ui';

const TABS = [
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'coupons', label: 'Coupons', icon: Ticket },
];

/** Admin money page (bottom bar "Payments"): every payment, and coupons with who used them. */
export default function AdminPaymentsPage() {
  const [tab, setTab] = useState('payments');
  useEffect(() => { if (window.location.hash === '#coupons') setTab('coupons'); }, []);
  const go = (id) => { setTab(id); window.history.replaceState(null, '', `#${id}`); };
  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="font-display font-bold text-xl sm:text-2xl lg:text-3xl flex items-center gap-2.5 text-charcoal dark:text-dk-text">
        <CreditCard className="text-forest" size={26} /> Payments
      </h1>
      <SectionTabs tabs={TABS} value={tab} onChange={go} />
      <div className="mt-2">{tab === 'payments' ? <PaymentsSection /> : <CouponsSection />}</div>
    </div>
  );
}
