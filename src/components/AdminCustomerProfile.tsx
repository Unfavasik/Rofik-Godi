import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowDownUp,
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Crown,
  Eye,
  FileText,
  Globe2,
  IndianRupee,
  List,
  Mail,
  Moon,
  Package,
  Pencil,
  Phone,
  RefreshCw,
  Send,
  ShoppingBag,
  Tag,
  Trash2,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import type { AdminCustomer } from '../lib/supabaseAdmin';
import { addAdminCustomerNoteAndNotify, loadAdminJsonSetting, saveAdminJsonSetting } from '../lib/supabaseAdmin';
import { matchesAdminOrderToCustomer, type AdminOrderRecord } from '../lib/supabaseAdminOrders';
import { PRODUCTS } from '../data/products';
import type { Product } from '../types';
import { readSwrCache, writeSwrCache } from '../lib/swrCache';
import { subscribePullToRefresh } from '../lib/pullToRefresh';
import { generateSecureToken } from '../lib/security';
import { loadLinkOsCustomerInsights, type LinkOsCustomerInsights } from '../lib/linkosCustomerInsights';

type CustomerProfileTab = 'orders' | 'details' | 'notes';
type CustomerNoteCategory = 'Important' | 'Delivery' | 'Payment' | 'Call' | 'General';
type CustomerNote = {
  id: string;
  category: CustomerNoteCategory;
  content: string;
  createdAt: string;
  author: string;
  customerNotifiedAt?: string;
};
type NotesByCustomer = Record<string, CustomerNote[]>;

const noteCategories: Array<{ label: CustomerNoteCategory; icon: LucideIcon; squircleBg: string }> = [
  { label: 'Important', icon: Crown, squircleBg: 'bg-[#FF3B30]' },
  { label: 'Delivery', icon: Package, squircleBg: 'bg-[#007AFF]' },
  { label: 'Payment', icon: IndianRupee, squircleBg: 'bg-[#34C759]' },
  { label: 'Call', icon: Phone, squircleBg: 'bg-[#007AFF]' },
  { label: 'General', icon: Tag, squircleBg: 'bg-[#8E8E93]' },
];

const categoryClasses: Record<CustomerNoteCategory, string> = {
  Important: 'bg-[#FF3B30]/10 text-[#FF3B30] ring-[#FF3B30]/20',
  Delivery: 'bg-[#007AFF]/10 text-[#007AFF] ring-[#007AFF]/20',
  Payment: 'bg-[#34C759]/12 text-[#248A3D] ring-[#34C759]/25',
  Call: 'bg-[#5856D6]/10 text-[#5856D6] ring-[#5856D6]/20',
  General: 'bg-[#F2F2F7] text-[#6E6E73] ring-black/[0.06]',
};

const money = (value: number) => `₹${Number(value || 0).toLocaleString('en-IN')}`;

function dateLabel(value: string | null, includeTime = true) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(
    'en-IN',
    includeTime
      ? { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }
      : { day: '2-digit', month: 'short', year: 'numeric' },
  );
}

function isNoteCategory(value: unknown): value is CustomerNoteCategory {
  return noteCategories.some((category) => category.label === value);
}

function isCustomerNote(value: unknown): value is CustomerNote {
  if (!value || typeof value !== 'object') return false;
  const note = value as Partial<CustomerNote>;
  return (
    typeof note.id === 'string' &&
    isNoteCategory(note.category) &&
    typeof note.content === 'string' &&
    typeof note.createdAt === 'string' &&
    typeof note.author === 'string' &&
    (note.customerNotifiedAt === undefined || typeof note.customerNotifiedAt === 'string')
  );
}

function normalizeNotes(value: unknown): NotesByCustomer {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).map(([customerId, entries]) => [
      customerId,
      Array.isArray(entries) ? entries.filter(isCustomerNote) : [],
    ]),
  );
}

function findProductImage(item: AdminOrderRecord['items'][number], products: Product[]) {
  const catalog = [...products, ...PRODUCTS];
  const byId = item.product_id
    ? catalog.find((product) => product.id === item.product_id)
    : undefined;
  const normalizedName = item.product_name?.trim().toLowerCase();
  const byName = normalizedName
    ? catalog.find((product) => product.title.trim().toLowerCase() === normalizedName)
    : undefined;
  return byId?.image || byName?.image || '';
}

function StatusPill({ status }: { status: string }) {
  const normalized = status.toUpperCase();
  const style =
    normalized === 'COMPLETED' || normalized === 'PICKED_UP'
      ? 'bg-[#34C759]/12 text-[#248A3D]'
      : normalized === 'CANCELLED'
        ? 'bg-[#FF3B30]/10 text-[#FF3B30]'
        : normalized === 'NEW'
          ? 'bg-[#007AFF]/10 text-[#007AFF]'
          : 'bg-[#FF9500]/12 text-[#B25000]';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold ${style}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status.replaceAll('_', ' ')}
    </span>
  );
}

function SummaryTile({
  icon: Icon,
  label,
  value,
  iconBg = 'bg-[#007AFF]',
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  iconBg?: string;
}) {
  return (
    <article className="min-w-0 rounded-2xl bg-white p-3.5 text-center ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <span
        className={`ios-icon-tile mx-auto inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-white ${iconBg}`}
      >
        <Icon className="h-[18px] w-[18px] stroke-[2]" />
      </span>
      <p
        className="mt-2 truncate text-sm font-bold tracking-tight text-[#1C1C1E] sm:text-base"
        title={value}
      >
        {value}
      </p>
      <p className="mt-0.5 text-[11px] font-medium text-[#6E6E73]">{label}</p>
    </article>
  );
}

function DetailRow({
  icon: Icon,
  label,
  value,
  iconBg = 'bg-[#007AFF]',
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  iconBg?: string;
}) {
  return (
    <div className="flex flex-wrap items-start gap-3 border-t border-[#E5E5EA] py-3 first:border-t-0 sm:grid sm:grid-cols-[36px_minmax(115px,.8fr)_minmax(0,1.3fr)] sm:items-center sm:gap-3">
      <span
        className={`ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-white ${iconBg}`}
      >
        <Icon className="h-[18px] w-[18px] stroke-[2]" />
      </span>
      <span className="min-w-0 pt-1 text-[12px] font-medium text-[#6E6E73] sm:pt-0">{label}</span>
      <span className="w-full min-w-0 break-words pl-[44px] text-[13px] font-semibold text-[#1C1C1E] sm:w-auto sm:pl-0">
        {value || 'Not available'}
      </span>
    </div>
  );
}

export interface AdminCustomerProfileProps {
  customer: AdminCustomer | null;
  customerId: string;
  avatarUrl: string | null;
  orders: AdminOrderRecord[];
  products: Product[];
  isLoading: boolean;
  onBack: () => void;
  onOpenOrder: (order: AdminOrderRecord) => void;
}

export const AdminCustomerProfile: React.FC<AdminCustomerProfileProps> = ({
  customer,
  customerId,
  avatarUrl,
  orders,
  products,
  isLoading,
  onBack,
  onOpenOrder,
}) => {
  const [activeTab, setActiveTab] = useState<CustomerProfileTab>('orders');
  const [notesByCustomer, setNotesByCustomer] = useState<NotesByCustomer>(
    () => readSwrCache<NotesByCustomer>('admin:customer-notes') ?? {},
  );
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesSaving, setNotesSaving] = useState(false);
  const [notesError, setNotesError] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteCategory, setNoteCategory] = useState<CustomerNoteCategory>('Important');
  const [noteSort, setNoteSort] = useState<'newest' | 'oldest'>('newest');
  const [linkOsInsights, setLinkOsInsights] = useState<LinkOsCustomerInsights | null>(null);
  const [linkOsInsightsLoading, setLinkOsInsightsLoading] = useState(false);
  const [linkOsInsightsError, setLinkOsInsightsError] = useState('');
  const [editNoticeOpen, setEditNoticeOpen] = useState(false);
  const pendingNoteRef = useRef<{
    customerId: string;
    noteId: string;
    category: CustomerNoteCategory;
    content: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const cached = readSwrCache<NotesByCustomer>('admin:customer-notes');
    if (cached !== undefined) {
      setNotesByCustomer(cached);
      setNotesLoading(false);
    } else {
      setNotesLoading(true);
    }
    setNotesError('');
    const fetchNotes = () =>
      loadAdminJsonSetting<unknown>('admin_customer_notes', {})
        .then(({ data, error }) => {
          if (!active) return;
          const normalized = normalizeNotes(data);
          setNotesByCustomer(normalized);
          if (!error) writeSwrCache('admin:customer-notes', normalized);
          setNotesError(error?.message || '');
          setNotesLoading(false);
        })
        .catch((error: unknown) => {
          if (!active) return;
          if (cached === undefined) {
            setNotesError(
              error instanceof Error ? error.message : 'Customer notes could not be loaded.',
            );
          }
          setNotesLoading(false);
        });
    void fetchNotes();
    const unsubscribePtr = subscribePullToRefresh(fetchNotes);
    return () => {
      active = false;
      unsubscribePtr();
    };
  }, [customerId]);

  useEffect(() => {
    let active = true;
    setLinkOsInsights(null);
    setLinkOsInsightsError('');
    if (!customer?.email) {
      setLinkOsInsightsLoading(false);
      return () => {
        active = false;
      };
    }
    setLinkOsInsightsLoading(true);
    void loadLinkOsCustomerInsights(customer.email)
      .then(({ data, error }) => {
        if (!active) return;
        setLinkOsInsights(data);
        setLinkOsInsightsError(error?.message || '');
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLinkOsInsightsError(error instanceof Error ? error.message : 'LinkOS details could not be loaded.');
      })
      .finally(() => {
        if (active) setLinkOsInsightsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [customer?.email]);

  const history = useMemo(
    () =>
      customer
        ? orders
            .filter((order) => matchesAdminOrderToCustomer(order, customer))
            .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
        : [],
    [customer, orders],
  );
  const customerNotes = useMemo(
    () => notesByCustomer[customerId] || [],
    [customerId, notesByCustomer],
  );
  const sortedNotes = useMemo(
    () =>
      [...customerNotes].sort((left, right) => {
        const difference = Date.parse(left.createdAt) - Date.parse(right.createdAt);
        return noteSort === 'newest' ? -difference : difference;
      }),
    [customerNotes, noteSort],
  );

  const saveNotes = async (nextNotesByCustomer: NotesByCustomer) => {
    setNotesSaving(true);
    setNotesError('');
    try {
      const { error } = await saveAdminJsonSetting('admin_customer_notes', nextNotesByCustomer);
      if (error) {
        setNotesError(error.message);
        return false;
      }
      setNotesByCustomer(nextNotesByCustomer);
      writeSwrCache('admin:customer-notes', nextNotesByCustomer);
      return true;
    } catch (error) {
      setNotesError(error instanceof Error ? error.message : 'Customer notes could not be saved.');
      return false;
    } finally {
      setNotesSaving(false);
    }
  };

  const addNote = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = noteText.trim();
    if (!content || !customer) return;
    const pending = pendingNoteRef.current;
    const noteId =
      pending &&
      pending.customerId === customer.id &&
      pending.category === noteCategory &&
      pending.content === content
        ? pending.noteId
        : generateSecureToken('note');
    pendingNoteRef.current = {
      customerId: customer.id,
      noteId,
      category: noteCategory,
      content,
    };
    setNotesSaving(true);
    setNotesError('');
    try {
      const { data, error } = await addAdminCustomerNoteAndNotify({
        customerId: customer.id,
        noteId,
        category: noteCategory,
        content,
      });
      if (error) {
        setNotesError(`Note could not be saved and delivered: ${error.message}`);
        return;
      }
      if (!isCustomerNote(data)) {
        setNotesError('The server did not confirm note delivery. Please retry.');
        return;
      }
      setNotesByCustomer((current) => {
        const next = {
          ...current,
          [customer.id]: [data, ...(current[customer.id] || [])],
        };
        writeSwrCache('admin:customer-notes', next);
        return next;
      });
      setNoteText('');
      pendingNoteRef.current = null;
    } catch (error) {
      setNotesError(
        error instanceof Error
          ? `Note could not be saved and delivered: ${error.message}`
          : 'Note could not be saved and delivered. Please retry.',
      );
    } finally {
      setNotesSaving(false);
    }
  };

  const removeNote = async (noteId: string) => {
    const next = {
      ...notesByCustomer,
      [customerId]: customerNotes.filter((note) => note.id !== noteId),
    };
    await saveNotes(next);
  };

  if (!customer) {
    return (
      <section className="mx-auto max-w-4xl" aria-labelledby="customer-profile-title">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[15px] font-medium text-[#007AFF] ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition active:opacity-70"
        >
          <ChevronLeft className="h-5 w-5 -ml-1 stroke-[2.2]" />
          <span>Back</span>
        </button>
        <div
          className="mt-4 rounded-2xl bg-white p-8 text-center ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
          role={isLoading ? 'status' : 'alert'}
        >
          <span className="ios-icon-tile mx-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#007AFF] text-white">
            <ShoppingBag className="h-[18px] w-[18px] stroke-[2]" />
          </span>
          <h2 id="customer-profile-title" className="mt-4 text-lg font-bold tracking-tight text-[#1C1C1E]">
            {isLoading ? 'Loading customer profile' : 'Customer not found'}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-[13px] leading-5 text-[#6E6E73]">
            {isLoading
              ? 'Loading this customer’s account and order history from the store.'
              : `No customer record is available for ${customerId}. Return to the customer list and try again.`}
          </p>
        </div>
      </section>
    );
  }

  const initials = customer.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
  const completedOrders = history.filter(
    (order) => order.status === 'COMPLETED' || order.status === 'PICKED_UP',
  ).length;
  const newOrders = history.filter((order) => order.status === 'NEW').length;
  const averageOrderValue = customer.orderCount > 0 ? customer.totalSpent / customer.orderCount : 0;
  const tabs: Array<{ id: CustomerProfileTab; label: string; icon: LucideIcon }> = [
    { id: 'orders', label: 'Order history', icon: List },
    { id: 'details', label: 'Details', icon: UserRound },
    { id: 'notes', label: 'Notes', icon: FileText },
  ];

  return (
    <section className="mx-auto w-full max-w-[960px] overflow-x-hidden pb-6" aria-labelledby="customer-profile-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-9 items-center gap-0.5 rounded-full bg-white px-2.5 py-1 text-[15px] font-medium text-[#007AFF] ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition active:opacity-70"
          >
            <ChevronLeft className="h-5 w-5 -ml-1 stroke-[2.2]" />
            <span>Back</span>
          </button>
          <h2
            id="customer-profile-title"
            className="text-[20px] font-bold tracking-[-0.02em] text-[#1C1C1E] sm:text-[22px]"
          >
            Customer profile
          </h2>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="min-h-9 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#007AFF] ring-1 ring-black/[0.06] transition hover:bg-[#F2F2F7]"
        >
          All customers
        </button>
      </div>

      <header className="overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div aria-hidden="true" className="h-14 bg-gradient-to-r from-[#C81E1E] via-[#FF3B30] to-[#FF8A70] sm:h-16" />
        <div className="flex flex-col gap-3.5 p-4 sm:flex-row sm:items-center">
          <div className="relative mx-auto -mt-9 grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-full bg-[#007AFF] text-xl font-bold text-white ring-4 ring-white sm:mx-0 sm:h-20 sm:w-20 sm:text-2xl">
            <span aria-hidden="true">{initials || 'C'}</span>
            {avatarUrl && (
              <img
                src={avatarUrl}
                alt={`${customer.name} profile photo`}
                loading="lazy"
                onError={(event) => {
                  event.currentTarget.style.display = 'none';
                }}
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}
          </div>
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h3 className="max-w-full truncate text-[20px] font-bold tracking-[-0.02em] text-[#1C1C1E] sm:text-[22px]">
                {customer.name}
              </h3>
              <span className="shrink-0 rounded-full bg-[#007AFF]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.04em] text-[#007AFF]">
                {customer.status || 'New'}
              </span>
            </div>
            <div className="mt-2 flex flex-col items-center gap-x-4 gap-y-2 text-[13px] text-[#6E6E73] sm:flex-row sm:flex-wrap sm:items-center">
              {customer.email ? (
                <a
                  href={`mailto:${customer.email}`}
                  className="inline-flex max-w-full min-w-0 items-center gap-2 rounded-xl transition-opacity hover:opacity-80"
                  aria-label={`Email ${customer.name}`}
                >
                  <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#5856D6] text-white">
                    <Mail className="h-[18px] w-[18px] stroke-[2]" />
                  </span>
                  <span className="truncate font-medium text-[#007AFF] underline decoration-[#007AFF]/30 underline-offset-2">{customer.email}</span>
                </a>
              ) : (
                <span className="inline-flex max-w-full min-w-0 items-center gap-2">
                  <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#8E8E93] text-white">
                    <Mail className="h-[18px] w-[18px] stroke-[2]" />
                  </span>
                  <span className="truncate font-medium text-[#8E8E93]">Email not available</span>
                </span>
              )}
              {customer.phone ? (
                <a
                  href={`tel:${customer.phone.replace(/[^+\d]/g, '')}`}
                  className="inline-flex items-center gap-2 rounded-xl tabular-nums transition-opacity hover:opacity-80"
                  aria-label={`Call ${customer.name}`}
                >
                  <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#34C759] text-white">
                    <Phone className="h-[18px] w-[18px] stroke-[2]" />
                  </span>
                  <span className="font-medium text-[#007AFF] underline decoration-[#007AFF]/30 underline-offset-2">{customer.phone}</span>
                </a>
              ) : (
                <span className="inline-flex items-center gap-2">
                  <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#8E8E93] text-white">
                    <Phone className="h-[18px] w-[18px] stroke-[2]" />
                  </span>
                  <span className="font-medium text-[#8E8E93]">Phone not available</span>
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditNoticeOpen(true)}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 self-center rounded-full bg-[#F2F2F7] px-3.5 py-2 text-xs font-semibold text-[#007AFF] ring-1 ring-black/[0.04] transition-colors hover:bg-[#E5E5EA] sm:self-start"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </button>
        </div>
      </header>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <SummaryTile
          icon={ShoppingBag}
          label="Total orders"
          value={Number(customer.orderCount || 0).toLocaleString('en-IN')}
          iconBg="bg-[#007AFF]"
        />
        <SummaryTile
          icon={IndianRupee}
          label="Total spending"
          value={money(customer.totalSpent)}
          iconBg="bg-[#34C759]"
        />
        <SummaryTile
          icon={CalendarDays}
          label="Customer since"
          value={dateLabel(customer.createdAt, false)}
          iconBg="bg-[#FF9500]"
        />
        <SummaryTile
          icon={RefreshCw}
          label="Status"
          value={customer.status || 'New'}
          iconBg="bg-[#30B0C7]"
        />
      </div>

      <section className="mt-3 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[#E5E5EA] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="ios-icon-tile inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#5856D6] text-white">
                <Globe2 className="h-[18px] w-[18px]" />
              </span>
              <div>
                <h3 className="text-[16px] font-bold tracking-[-0.01em] text-[#1C1C1E] sm:text-[17px]">
                  LinkOS account
                </h3>
                <p className="text-[12px] text-[#6E6E73]">Websites and visitor activity matched by email.</p>
              </div>
            </div>
          </div>
          {linkOsInsights?.account.username && (
            <span className="rounded-full bg-[#5856D6]/10 px-2.5 py-1 text-[11px] font-semibold text-[#5856D6]">
              @{linkOsInsights.account.username}
            </span>
          )}
        </div>

        {linkOsInsightsLoading ? (
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4" role="status">
            {[0, 1, 2, 3].map((item) => <div key={item} className="h-[92px] rounded-2xl bg-[#F2F2F7] animate-shimmer" />)}
          </div>
        ) : linkOsInsightsError ? (
          <p className="mt-3 rounded-xl bg-[#FF9500]/10 px-3.5 py-2.5 text-[12px] text-[#9A5B00] ring-1 ring-[#FF9500]/25">
            LinkOS details are unavailable right now. {linkOsInsightsError}
          </p>
        ) : !linkOsInsights ? (
          <p className="mt-3 rounded-xl bg-[#F2F2F7] px-3.5 py-3 text-[12px] text-[#6E6E73]">
            No LinkOS account was found for this customer email.
          </p>
        ) : (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <SummaryTile icon={Globe2} label="Websites" value={linkOsInsights.websiteCount.toLocaleString('en-IN')} iconBg="bg-[#5856D6]" />
              <SummaryTile icon={Eye} label="Total views" value={linkOsInsights.totalViews.toLocaleString('en-IN')} iconBg="bg-[#007AFF]" />
              <SummaryTile icon={Moon} label="Appearance mode" value={linkOsInsights.profile?.themeMode === 'dark' ? 'Dark' : 'Light'} iconBg="bg-[#1C1C1E]" />
              <SummaryTile icon={BarChart3} label="Live / draft" value={`${linkOsInsights.liveWebsiteCount} / ${linkOsInsights.draftWebsiteCount}`} iconBg="bg-[#34C759]" />
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#6E6E73]">
              <span><strong className="text-[#1C1C1E]">Plan:</strong> {linkOsInsights.profile?.plan || 'Free'}</span>
              <span><strong className="text-[#1C1C1E]">Role:</strong> {linkOsInsights.account.role}</span>
              {linkOsInsights.lastActivityAt && <span><strong className="text-[#1C1C1E]">Last activity:</strong> {dateLabel(linkOsInsights.lastActivityAt)}</span>}
            </div>
            {linkOsInsights.websites.length > 0 && (
              <div className="mt-3 overflow-hidden rounded-xl border border-[#E5E5EA]">
                {linkOsInsights.websites.map((site) => (
                  <div key={site.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5EA] px-3 py-2.5 last:border-b-0">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-[#1C1C1E]">{site.name}</p>
                      <p className="truncate text-[11px] text-[#8E8E93]">{site.slug ? `/${site.slug}` : 'No slug'} · {site.status === 'live' ? 'Live' : 'Draft'}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#007AFF]">
                      <Eye className="h-3.5 w-3.5" /> {site.views.toLocaleString('en-IN')} views
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </section>

      <div
        className="mt-3 rounded-[12px] bg-[#E5E5EA]/75 p-1"
        role="tablist"
        aria-label="Customer profile sections"
      >
        <div className="grid grid-cols-3 gap-1">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              id={`customer-profile-tab-${id}`}
              role="tab"
              aria-selected={activeTab === id}
              aria-controls={`customer-profile-panel-${id}`}
              onClick={() => setActiveTab(id)}
              className={`flex min-h-9 min-w-0 items-center justify-center gap-1.5 rounded-[9px] px-2 text-[11px] font-semibold transition sm:gap-1.5 sm:px-3 sm:text-[13px] ${activeTab === id ? 'bg-white text-[#1C1C1E] shadow-[0_1px_3px_rgba(0,0,0,0.08)]' : 'text-[#6E6E73] hover:text-[#1C1C1E]'}`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div
        id="customer-profile-panel-orders"
        role="tabpanel"
        aria-labelledby="customer-profile-tab-orders"
        hidden={activeTab !== 'orders'}
        className="mt-3 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
      >
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-[#E5E5EA] pb-3">
          <div>
            <h3 className="text-[16px] font-bold tracking-[-0.01em] text-[#1C1C1E] sm:text-[17px]">
              Recent order history
            </h3>
            <p className="mt-0.5 text-[12px] leading-snug text-[#6E6E73]">
              Latest orders placed by this customer, with saved product details.
            </p>
          </div>
          <span className="rounded-full bg-[#F2F2F7] px-2.5 py-1 text-[11px] font-semibold text-[#6E6E73]">
            {history.length} {history.length === 1 ? 'order' : 'orders'} loaded
          </span>
        </div>
        <div className="mt-3 divide-y divide-[#E5E5EA] overflow-hidden rounded-2xl bg-white ring-1 ring-black/[0.05]">
          {history.map((order) => {
            const firstItem = order.items[0];
            const firstImage = firstItem ? findProductImage(firstItem, products) : '';
            const visibleItems = order.items.slice(0, 3);
            return (
              <article
                key={order.id}
                className="p-3.5 transition hover:bg-[#F2F2F7]/60"
              >
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenOrder(order)}
                    aria-label={`Open order ${order.orderNumber}`}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#F2F2F7] ring-1 ring-black/[0.05] sm:h-14 sm:w-14">
                      {firstImage ? (
                        <img
                          src={firstImage}
                          alt={firstItem?.product_name || 'Order product'}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white">
                          <Package className="h-[18px] w-[18px] stroke-[2]" />
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-[13px] font-bold text-[#1C1C1E]">
                        {order.orderNumber ? `#${order.orderNumber.replace(/^#/, '')}` : order.id}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-[#6E6E73]">
                        {dateLabel(order.createdAt)}
                      </span>
                      <span className="mt-1.5 block">
                        <StatusPill status={order.status} />
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1.5 text-[14px] font-bold tabular-nums text-[#1C1C1E]">
                      {money(order.amount)}
                      <ChevronRight className="h-4 w-4 text-[#C7C7CC]" />
                    </span>
                  </button>
                </div>
                {order.items.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#E5E5EA] pt-2.5">
                    {visibleItems.map((item, index) => {
                      const image = findProductImage(item, products);
                      return (
                        <span
                          key={`${order.id}-${item.product_id || item.product_name}-${index}`}
                          title={item.product_name || 'Product'}
                          className="grid h-9 w-9 place-items-center overflow-hidden rounded-lg bg-[#F2F2F7] ring-1 ring-black/[0.05]"
                        >
                          {image ? (
                            <img
                              src={image}
                              alt={item.product_name || 'Order item'}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-white">
                              <Package className="h-[18px] w-[18px] stroke-[2]" />
                            </span>
                          )}
                        </span>
                      );
                    })}
                    {order.items.length > visibleItems.length && (
                      <span className="rounded-lg bg-[#F2F2F7] px-2.5 py-2 text-[11px] font-semibold text-[#6E6E73]">
                        +{order.items.length - visibleItems.length} more
                      </span>
                    )}
                    <span className="ml-auto text-[11px] font-medium text-[#8E8E93]">
                      {order.items.reduce((sum, item) => sum + Number(item.quantity || 1), 0)}{' '}
                      {order.items.length === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                )}
              </article>
            );
          })}
          {!history.length && (
            <div className="bg-[#F2F2F7]/50 px-4 py-10 text-center">
              <span className="ios-icon-tile mx-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#007AFF] text-white">
                <ShoppingBag className="h-[18px] w-[18px] stroke-[2]" />
              </span>
              <p className="mt-3 text-[14px] font-semibold text-[#1C1C1E]">No matching order records</p>
              <p className="mt-1 text-[12px] text-[#8E8E93]">
                Orders for this customer will appear here when available.
              </p>
            </div>
          )}
        </div>
      </div>

      <div
        id="customer-profile-panel-details"
        role="tabpanel"
        aria-labelledby="customer-profile-tab-details"
        hidden={activeTab !== 'details'}
        className="mt-3 space-y-3"
      >
        <section className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="mb-2.5">
            <h3 className="text-[16px] font-bold tracking-[-0.01em] text-[#1C1C1E] sm:text-[17px]">
              Customer details
            </h3>
            <p className="mt-0.5 text-[12px] text-[#6E6E73]">
              Basic information associated with this customer account.
            </p>
          </div>
          <DetailRow icon={UserRound} label="Full name" value={customer.name} iconBg="bg-[#007AFF]" />
          <DetailRow icon={Mail} label="Email address" value={customer.email} iconBg="bg-[#5856D6]" />
          <DetailRow icon={Phone} label="Phone number" value={customer.phone} iconBg="bg-[#34C759]" />
          <DetailRow
            icon={UsersRound}
            label="Customer type"
            value={`${customer.status || 'New'} customer`}
            iconBg="bg-[#30B0C7]"
          />
          <DetailRow
            icon={CalendarDays}
            label="Customer since"
            value={dateLabel(customer.createdAt, false)}
            iconBg="bg-[#FF9500]"
          />
          <DetailRow icon={ShoppingBag} label="Last order" value={dateLabel(customer.lastOrder)} iconBg="bg-[#AF52DE]" />
        </section>
        <section className="rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div>
            <h3 className="text-[16px] font-bold tracking-[-0.01em] text-[#1C1C1E] sm:text-[17px]">
              Order insights
            </h3>
            <p className="mt-0.5 text-[12px] text-[#6E6E73]">
              A quick summary of this customer’s order activity.
            </p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <SummaryTile
              icon={ShoppingBag}
              label="Total orders"
              value={Number(customer.orderCount || 0).toLocaleString('en-IN')}
              iconBg="bg-[#007AFF]"
            />
            <SummaryTile
              icon={CheckCircle2}
              label="Completed in history"
              value={completedOrders.toLocaleString('en-IN')}
              iconBg="bg-[#34C759]"
            />
            <SummaryTile
              icon={Clock3}
              label="New in history"
              value={newOrders.toLocaleString('en-IN')}
              iconBg="bg-[#FF9500]"
            />
            <SummaryTile
              icon={BarChart3}
              label="Average order value"
              value={money(averageOrderValue)}
              iconBg="bg-[#5856D6]"
            />
          </div>
          <p className="mt-2.5 text-[11px] text-[#8E8E93]">
            Order-status insights use the latest orders loaded by the admin workspace.
          </p>
        </section>
      </div>

      <div
        id="customer-profile-panel-notes"
        role="tabpanel"
        aria-labelledby="customer-profile-tab-notes"
        hidden={activeTab !== 'notes'}
        className="mt-3 rounded-2xl bg-white p-4 ring-1 ring-black/[0.05] shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
      >
        <div>
          <h3 className="text-[16px] font-bold tracking-[-0.01em] text-[#1C1C1E] sm:text-[17px]">
            Customer notes
          </h3>
          <p className="mt-0.5 text-[12px] text-[#6E6E73]">
            New notes are sent to this customer as in-app notifications. Existing team-only notes are not sent retroactively.
          </p>
        </div>
        <form onSubmit={(event) => void addNote(event)} className="mt-3">
          <label htmlFor="customer-note-content" className="sr-only">
            Write a note to this customer
          </label>
          <div className="relative">
            <FileText className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#8E8E93]" />
            <textarea
              id="customer-note-content"
              value={noteText}
              maxLength={500}
              onChange={(event) => setNoteText(event.target.value)}
              rows={2}
              placeholder="Write a note to share with this customer…"
              className="w-full resize-y rounded-[12px] bg-[#F2F2F7] py-3 pl-10 pr-4 text-base leading-5 text-[#1C1C1E] ring-1 ring-black/[0.05] outline-none transition placeholder:text-[#8E8E93] focus:bg-white focus:ring-2 focus:ring-[#007AFF]/35 sm:text-[13px]"
            />
            <span className="absolute bottom-2.5 right-3 text-[10.5px] font-medium text-[#8E8E93]">
              {noteText.length}/500
            </span>
          </div>
          <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5" aria-label="Note category">
              {noteCategories.map(({ label, icon: Icon }) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={noteCategory === label}
                  onClick={() => setNoteCategory(label)}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ring-1 transition ${noteCategory === label ? categoryClasses[label] : 'bg-white text-[#6E6E73] ring-[#E5E5EA] hover:text-[#1C1C1E]'}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>
            <button
              type="submit"
              disabled={!noteText.trim() || notesSaving}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Send className="h-4 w-4 text-white" />
              <span>{notesSaving ? 'Saving & notifying…' : 'Save & notify'}</span>
            </button>
          </div>
        </form>
        {notesError && (
          <div
            className="mt-3 rounded-xl bg-[#FF9500]/10 px-3.5 py-2.5 text-[12px] leading-5 text-[#9A5B00] ring-1 ring-[#FF9500]/25"
            role="status"
          >
            Note update was not confirmed: {notesError}
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E5E5EA] pt-3">
          <h4 className="text-[13px] font-bold text-[#1C1C1E] sm:text-sm">Notes ({customerNotes.length})</h4>
          <label className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#F2F2F7] px-3 py-1.5 text-base font-semibold text-[#1C1C1E] ring-1 ring-black/[0.05] sm:text-[12px]">
            <ArrowDownUp className="h-3.5 w-3.5 shrink-0 text-[#6E6E73]" />
            <span className="sr-only">Sort notes</span>
            <select
              aria-label="Sort notes"
              value={noteSort}
              onChange={(event) => setNoteSort(event.target.value as 'newest' | 'oldest')}
              className="bg-transparent outline-none"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </label>
        </div>
        <div className="mt-2.5 space-y-2">
          {notesLoading ? (
            <div className="space-y-2" role="status">
              <p className="sr-only">Loading customer notes…</p>
              {[0, 1].map((row) => (
                <div key={row} className="flex items-center gap-3 rounded-2xl bg-[#F2F2F7] p-3">
                  <div className="skeleton-shimmer h-8 w-8 rounded-[8px] bg-black/[0.08]" />
                  <div className="flex-1 space-y-1.5">
                    <div className="skeleton-shimmer h-3 w-28 rounded-full bg-black/[0.08]" />
                    <div className="skeleton-shimmer h-3 w-full rounded-full bg-black/[0.08]" />
                  </div>
                </div>
              ))}
            </div>
          ) : sortedNotes.length ? (
            sortedNotes.map((note) => {
              const catMeta = noteCategories.find((category) => category.label === note.category);
              const Icon = catMeta?.icon || Tag;
              const squircleBg = catMeta?.squircleBg || 'bg-[#8E8E93]';
              return (
                <article
                  key={note.id}
                  className="flex items-start gap-3 rounded-2xl bg-white p-3.5 ring-1 ring-black/[0.05]"
                >
                  <span
                    className={`ios-icon-tile inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-white ${squircleBg}`}
                  >
                    <Icon className="h-[18px] w-[18px] stroke-[2]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${categoryClasses[note.category]}`}
                      >
                        {note.category}
                      </span>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${note.customerNotifiedAt ? 'bg-[#34C759]/12 text-[#248A3D]' : 'bg-[#F2F2F7] text-[#6E6E73]'}`}
                      >
                        {note.customerNotifiedAt ? 'Sent to customer' : 'Team-only'}
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap break-words text-[13px] leading-5 text-[#1C1C1E]">
                      {note.content}
                    </p>
                    <p className="mt-1.5 text-[11px] text-[#8E8E93]">
                      Added by {note.author || 'Admin'} <span className="px-1">·</span>{' '}
                      {dateLabel(note.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeNote(note.id)}
                    disabled={notesSaving}
                    aria-label={`Remove ${note.category.toLowerCase()} note`}
                    title={note.customerNotifiedAt ? 'Remove from admin notes only; the customer notification cannot be recalled.' : 'Remove note'}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[#8E8E93] transition hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </article>
              );
            })
          ) : (
            <div className="rounded-2xl bg-[#F2F2F7] px-4 py-8 text-center">
              <span className="ios-icon-tile mx-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#8E8E93] text-white">
                <FileText className="h-[18px] w-[18px] stroke-[2]" />
              </span>
              <p className="mt-2.5 text-[13px] font-semibold text-[#1C1C1E]">No notes yet</p>
              <p className="mt-1 text-[11px] text-[#8E8E93]">
                Add a note to keep helpful context with this customer profile.
              </p>
            </div>
          )}
        </div>
      </div>

      {editNoticeOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center overflow-hidden bg-black/35 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setEditNoticeOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-edit-notice-title"
            className="max-h-[92dvh] w-full max-w-full overflow-y-auto overflow-x-hidden rounded-t-[20px] bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl sm:max-w-sm sm:rounded-[20px] sm:p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#007AFF]">
                  Customer account
                </p>
                <h3
                  id="customer-edit-notice-title"
                  className="mt-1 text-base font-bold text-[#1C1C1E]"
                >
                  Profile details are read-only
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditNoticeOpen(false)}
                aria-label="Close"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#F2F2F7] text-[#6E6E73]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2.5 text-[13px] leading-5 text-[#6E6E73]">
              Name, email and phone are managed through the customer’s account. This admin workspace
              does not have permission to change those fields.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditNoticeOpen(false);
                setActiveTab('details');
              }}
              className="mt-4 min-h-10 w-full rounded-[14px] bg-[#007AFF] px-4 py-2 text-[14px] font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,122,255,0.45)] transition hover:bg-[#0066D6]"
            >
              View customer details
            </button>
          </section>
        </div>
      )}
    </section>
  );
};
