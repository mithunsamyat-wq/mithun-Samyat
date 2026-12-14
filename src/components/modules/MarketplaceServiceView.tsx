import React, { useCallback, useRef, useState } from 'react';
import {
  ArrowRight,
  MapPin,
  Navigation,
  Package,
  Plus,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  DeliveryMapWorkspace,
  type DeliveryMapExternalSelection,
  type DeliveryRoutePlan,
} from '../maps/DeliveryMapWorkspace';
import {
  type DeliveryTravelMode,
  formatDeliveryStatusLabel,
  getNextDeliveryStatus,
} from '../../utils/deliveryRouteRules';
import { parsePersonalAiPrefs } from '../../utils/olymgateAiConfig';

const LISTING_TYPES = [
  { id: 'all', label: 'All' },
  { id: 'textbook', label: 'Textbooks' },
  { id: 'senior_notes', label: 'Senior Notes' },
  { id: 'printing', label: 'Printing & Binding' },
  { id: 'bookstore', label: 'Bookstores' },
];

export const MarketplaceServiceView: React.FC = () => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const [filterType, setFilterType] = useState('all');
  const [showPublish, setShowPublish] = useState(false);

  const [title, setTitle] = useState('');
  const [listingType, setListingType] = useState('textbook');
  const [priceDisplay, setPriceDisplay] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [academicIntegrityConfirmed, setAcademicIntegrityConfirmed] = useState(false);

  const [quoteListingId, setQuoteListingId] = useState<number | null>(null);
  const [deliveryMode, setDeliveryMode] = useState<'pickup' | 'local_delivery'>('local_delivery');
  const [quotationNote, setQuotationNote] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const [routePlan, setRoutePlan] = useState<DeliveryRoutePlan>({
    pickupAddress: '',
    pickupPlaceId: '',
    dropoffAddress: '',
    dropoffPlaceId: '',
    travelMode: 'DRIVING',
    estimatedDistanceText: '',
    estimatedDurationText: '',
  });
  const [mapSelection, setMapSelection] = useState<DeliveryMapExternalSelection | null>(null);
  const mapSectionRef = useRef<HTMLDivElement | null>(null);

  const handleRoutePlanChange = useCallback((plan: DeliveryRoutePlan) => {
    setRoutePlan(plan);
  }, []);

  if (!data) return null;

  const appearance = parsePersonalAiPrefs(data.profile?.themePreset).appearance;

  const filtered = data.marketplaceListings.filter((item) =>
    filterType === 'all' ? true : item.listingType === filterType
  );

  const handlePublishListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/marketplace', {
        method: 'POST',
        body: JSON.stringify({
          title,
          listingType,
          priceDisplay,
          location,
          description,
          academicIntegrityConfirmed,
        }),
      });
      setTitle('');
      setPriceDisplay('');
      setLocation('');
      setDescription('');
      setAcademicIntegrityConfirmed(false);
      setShowPublish(false);
      setFeedback({ type: 'success', text: 'Listing published to OlymGate Marketplace.' });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to publish listing.',
      });
    }
  };

  const handleRequestQuote = async (e: React.FormEvent, listingId: number) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/service-orders', {
        method: 'POST',
        body: JSON.stringify({
          listingId,
          deliveryMode,
          quotationNote,
          ...(deliveryMode === 'local_delivery'
            ? {
                pickupAddress: routePlan.pickupAddress,
                pickupPlaceId: routePlan.pickupPlaceId,
                dropoffAddress: routePlan.dropoffAddress,
                dropoffPlaceId: routePlan.dropoffPlaceId,
                travelMode: routePlan.travelMode,
                estimatedDistanceText: routePlan.estimatedDistanceText,
                estimatedDurationText: routePlan.estimatedDurationText,
              }
            : {}),
        }),
      });
      setQuoteListingId(null);
      setQuotationNote('');
      setFeedback({
        type: 'success',
        text:
          deliveryMode === 'local_delivery' && routePlan.dropoffAddress
            ? 'Delivery route & quotation request saved to your orders.'
            : 'Quotation request saved to your orders.',
      });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not submit quotation request.',
      });
    }
  };

  const handleAdvanceDeliveryStatus = async (orderId: number, currentStatus: string) => {
    const nextStatus = getNextDeliveryStatus(currentStatus);
    if (!nextStatus) return;
    setUpdatingOrderId(orderId);
    setFeedback(null);
    try {
      await apiFetch(`/api/service-orders/${orderId}`, {
        method: 'PATCH',
        body: JSON.stringify({ deliveryStatus: nextStatus }),
      });
      setFeedback({
        type: 'success',
        text: `Delivery status updated to ${formatDeliveryStatusLabel(nextStatus)}.`,
      });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update delivery status.',
      });
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const focusMapForDelivery = (selection: Omit<DeliveryMapExternalSelection, 'requestId'>) => {
    setMapSelection({ ...selection, requestId: Date.now() });
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6">
      {/* Clean Gemini-style Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--og-text-strong)]">
            Marketplace &amp; Live Maps
          </h1>
          <p className="text-sm text-[var(--og-muted)] max-w-2xl">
            Browse campus textbooks, notes, and print shops with real-time Google Maps delivery routing.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowPublish((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[var(--og-text-strong)] text-[var(--og-bg)] text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showPublish ? 'Close Form' : 'Publish Listing'}</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Live Google Maps Delivery & Nearby Store Workspace */}
      <div ref={mapSectionRef}>
        <DeliveryMapWorkspace
          appearance={appearance}
          externalSelection={mapSelection}
          onRoutePlanChange={handleRoutePlanChange}
        />
      </div>

      {/* Publish Listing Form (Disclosed on demand) */}
      {showPublish && (
        <form
          onSubmit={handlePublishListing}
          className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 sm:p-6 space-y-5"
        >
          <h2 className="font-display text-lg font-semibold text-[var(--og-text-strong)]">
            Publish a Marketplace Listing
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="mkt-title" className="block text-xs font-medium text-[var(--og-muted)] mb-1.5">
                Item or Service Title
              </label>
              <input
                id="mkt-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Organic Chemistry Textbook or Spiral Binding"
                className="galaxy-input"
              />
            </div>
            <div>
              <label htmlFor="mkt-type" className="block text-xs font-medium text-[var(--og-muted)] mb-1.5">
                Category
              </label>
              <select
                id="mkt-type"
                value={listingType}
                onChange={(e) => setListingType(e.target.value)}
                className="galaxy-input"
              >
                <option value="textbook">Used Textbook / Book</option>
                <option value="senior_notes">Original Senior Study Notes</option>
                <option value="printing">Printing, Binding &amp; Formatting</option>
                <option value="bookstore">Bookstore &amp; Stationery</option>
                <option value="delivery_service">Independent Local Delivery Partner</option>
              </select>
            </div>
            <div>
              <label htmlFor="mkt-price" className="block text-xs font-medium text-[var(--og-muted)] mb-1.5">
                Indicative Price
              </label>
              <input
                id="mkt-price"
                type="text"
                value={priceDisplay}
                onChange={(e) => setPriceDisplay(e.target.value)}
                placeholder="e.g., $20 (Pickup) or $0.10/page quote"
                className="galaxy-input"
              />
            </div>
            <div>
              <label htmlFor="mkt-location" className="block text-xs font-medium text-[var(--og-muted)] mb-1.5">
                Campus / Service Area
              </label>
              <input
                id="mkt-location"
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., West Library Plaza"
                className="galaxy-input"
              />
            </div>
          </div>

          <div>
            <label htmlFor="mkt-desc" className="block text-xs font-medium text-[var(--og-muted)] mb-1.5">
              Details &amp; Turnaround
            </label>
            <textarea
              id="mkt-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Condition, edition, print specs, or turnaround schedule..."
              className="galaxy-input"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[var(--og-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={academicIntegrityConfirmed}
              onChange={(e) => setAcademicIntegrityConfirmed(e.target.checked)}
              className="mt-0.5 accent-[#ff6b00]"
            />
            <span>
              I confirm this listing respects copyright law and academic integrity (no unauthorized
              book scans or assessed-work cheating).
            </span>
          </label>

          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowPublish(false)}
              className="galaxy-btn text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="galaxy-btn-primary text-xs">
              Publish Listing
            </button>
          </div>
        </form>
      )}

      {/* Calm Filter Bar + Subtle Payment Notice */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap gap-1.5">
          {LISTING_TYPES.map((t) => {
            const active = filterType === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterType(t.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[var(--og-text-strong)] text-[var(--og-bg)]'
                    : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-hover)]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <p className="inline-flex items-center gap-1.5 text-xs text-[var(--og-muted)]">
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--og-accent)] shrink-0" />
          <span>Direct campus pickup &amp; quote coordination</span>
        </p>
      </div>

      {/* Listings Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((item) => (
          <article
            key={item.id}
            className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] hover:border-[var(--og-border-strong)] p-5 flex flex-col justify-between space-y-4 transition-colors"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--og-muted)]">
                <span className="capitalize truncate">
                  {item.listingType.replace(/_/g, ' ')} · {item.location}
                </span>
                <span className="font-semibold text-[var(--og-text-strong)] tabular-nums shrink-0">
                  {item.priceDisplay}
                </span>
              </div>
              <h2 className="font-display text-lg font-semibold text-[var(--og-text-strong)] leading-snug">
                {item.title}
              </h2>
              <p className="text-xs text-[var(--og-muted)]">By {item.sellerName}</p>
              <p className="text-sm text-[var(--og-text)] leading-relaxed">{item.description}</p>
            </div>

            {quoteListingId === item.id ? (
              <form
                onSubmit={(e) => handleRequestQuote(e, item.id)}
                className="space-y-3 border-t border-[var(--og-border)] pt-4"
              >
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('pickup')}
                    className={`py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                      deliveryMode === 'pickup'
                        ? 'border-[var(--og-accent)] bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                        : 'border-[var(--og-border)] bg-[var(--og-bg)] text-[var(--og-muted)]'
                    }`}
                  >
                    Self Pickup
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryMode('local_delivery')}
                    className={`py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                      deliveryMode === 'local_delivery'
                        ? 'border-[var(--og-accent)] bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                        : 'border-[var(--og-border)] bg-[var(--og-bg)] text-[var(--og-muted)]'
                    }`}
                  >
                    Local Delivery
                  </button>
                </div>

                {deliveryMode === 'local_delivery' && (
                  <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3 space-y-1 text-xs">
                    {routePlan.pickupAddress || routePlan.dropoffAddress ? (
                      <>
                        <p className="text-[11px] font-medium text-emerald-400">
                          Attached Map Route
                        </p>
                        <p className="text-[var(--og-text)] truncate">
                          From: {routePlan.pickupAddress || item.location}
                        </p>
                        <p className="text-[var(--og-text)] truncate">
                          To: {routePlan.dropoffAddress || 'Select drop-off in map above'}
                        </p>
                        {(routePlan.estimatedDistanceText || routePlan.estimatedDurationText) && (
                          <p className="text-[11px] text-[var(--og-accent)] tabular-nums">
                            {routePlan.estimatedDistanceText}
                            {routePlan.estimatedDurationText
                              ? ` · ${routePlan.estimatedDurationText} (${routePlan.travelMode.toLowerCase()})`
                              : ''}
                          </p>
                        )}
                      </>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[var(--og-muted)]">
                          Plan pickup &amp; drop-off on the map to attach ETA.
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            focusMapForDelivery({
                              label: item.title,
                              pickupAddress: item.location,
                            })
                          }
                          className="shrink-0 text-[var(--og-accent)] underline font-medium cursor-pointer"
                        >
                          Set on Map
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <input
                  type="text"
                  value={quotationNote}
                  onChange={(e) => setQuotationNote(e.target.value)}
                  placeholder="Page count, delivery instructions, or pickup window..."
                  className="galaxy-input text-xs"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setQuoteListingId(null)}
                    className="galaxy-btn px-3 py-2 text-xs"
                  >
                    Cancel
                  </button>
                  <button type="submit" className="galaxy-btn-primary flex-1 py-2 text-xs">
                    Submit Request
                  </button>
                </div>
              </form>
            ) : (
              <div className="pt-3.5 border-t border-[var(--og-border)] flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() =>
                    focusMapForDelivery({
                      label: item.title,
                      pickupAddress: item.location,
                    })
                  }
                  className="text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] inline-flex items-center gap-1.5 font-medium transition-colors cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                  <span>Plan Route</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuoteListingId(item.id);
                    setQuotationNote('');
                  }}
                  className="galaxy-btn px-3.5 py-1.5 text-xs whitespace-nowrap"
                >
                  Request Quote
                </button>
              </div>
            )}
          </article>
        ))}
      </div>

      {/* Service & Delivery Order Tracker */}
      <section className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-[var(--og-text-strong)] flex items-center gap-2">
            <Package className="w-4 h-4 text-[var(--og-accent)]" />
            <span>Orders &amp; Delivery Tracker ({data.serviceOrders.length})</span>
          </h2>
          <span className="text-xs text-[var(--og-muted)] flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5 text-[var(--og-accent)]" />
            <span>Click View Map to focus any active route</span>
          </span>
        </div>

        {data.serviceOrders.length === 0 ? (
          <p className="text-sm text-[var(--og-muted)]">
            No active requests yet. Select any listing above to coordinate campus pickup or local
            delivery.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--og-border)] text-[var(--og-muted)] uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="py-2.5 pr-4 font-medium">Item / Service</th>
                  <th className="py-2.5 pr-4 font-medium">Route &amp; Estimate</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--og-border)]">
                {data.serviceOrders.map((ord) => {
                  const nextStage =
                    ord.deliveryMode === 'local_delivery'
                      ? getNextDeliveryStatus(ord.deliveryStatus)
                      : null;
                  const hasRoute = Boolean(ord.pickupAddress || ord.dropoffAddress);

                  return (
                    <tr key={ord.id}>
                      <td className="py-3.5 pr-4 align-top">
                        <p className="font-medium text-[var(--og-text-strong)]">
                          {ord.listingTitle}
                        </p>
                        <p className="text-[11px] text-[var(--og-muted)] capitalize mt-0.5">
                          {ord.deliveryMode.replace(/_/g, ' ')}
                          {ord.quotationNote ? ` · ${ord.quotationNote}` : ''}
                        </p>
                      </td>
                      <td className="py-3.5 pr-4 align-top">
                        {hasRoute ? (
                          <div className="space-y-0.5 max-w-xs">
                            <p className="text-[var(--og-text)] flex items-center gap-1 truncate">
                              <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
                              <span className="truncate">
                                {ord.pickupAddress || 'Campus Pickup'}
                              </span>
                            </p>
                            {ord.dropoffAddress && (
                              <p className="text-[var(--og-muted)] flex items-center gap-1 truncate">
                                <ArrowRight className="w-3 h-3 text-[var(--og-accent)] shrink-0" />
                                <span className="truncate">{ord.dropoffAddress}</span>
                              </p>
                            )}
                            {(ord.estimatedDistanceText || ord.estimatedDurationText) && (
                              <p className="text-[11px] text-[var(--og-accent)] tabular-nums">
                                {ord.estimatedDistanceText}
                                {ord.estimatedDurationText ? ` · ${ord.estimatedDurationText}` : ''}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="text-[var(--og-muted)]">No route attached</span>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 align-top">
                        <span
                          className={`inline-block text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                            ord.deliveryStatus === 'delivered'
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                              : ord.deliveryStatus === 'in_transit'
                                ? 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                                : 'bg-[var(--og-surface-2)] text-[var(--og-text)] border-[var(--og-border)]'
                          }`}
                        >
                          {formatDeliveryStatusLabel(ord.deliveryStatus)}
                        </span>
                      </td>
                      <td className="py-3.5 align-top text-right whitespace-nowrap space-x-2">
                        {hasRoute && (
                          <button
                            type="button"
                            onClick={() =>
                              focusMapForDelivery({
                                label: ord.listingTitle,
                                pickupAddress: ord.pickupAddress,
                                pickupPlaceId: ord.pickupPlaceId,
                                dropoffAddress: ord.dropoffAddress,
                                dropoffPlaceId: ord.dropoffPlaceId,
                                travelMode: (['DRIVING', 'BICYCLING', 'WALKING'].includes(
                                  ord.travelMode
                                )
                                  ? ord.travelMode
                                  : 'DRIVING') as DeliveryTravelMode,
                              })
                            }
                            className="galaxy-btn px-2.5 py-1 text-[11px]"
                          >
                            View Map
                          </button>
                        )}
                        {nextStage && (
                          <button
                            type="button"
                            disabled={updatingOrderId === ord.id}
                            onClick={() =>
                              void handleAdvanceDeliveryStatus(ord.id, ord.deliveryStatus)
                            }
                            className="galaxy-btn-primary px-2.5 py-1 text-[11px] disabled:opacity-50"
                          >
                            {updatingOrderId === ord.id
                              ? 'Updating...'
                              : `Mark ${formatDeliveryStatusLabel(nextStage)}`}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
