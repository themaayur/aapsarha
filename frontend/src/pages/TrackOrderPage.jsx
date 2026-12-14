import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Truck } from 'lucide-react';
import { api } from '../lib/api';
import { usePageMeta } from '../lib/usePageMeta';
import { useAuthStore } from '../store/useAuthStore';

export default function TrackOrderPage() {
  usePageMeta({
    title: 'Track Your Order · Aapsarha',
    description: 'Check live order status and delivery updates for your Aapsarha Jewelry order.'
  });
  const [searchParams] = useSearchParams();
  const token = useAuthStore((s) => s.token);
  const [orderId, setOrderId] = useState(searchParams.get('orderId') || '');
  const [orderKey, setOrderKey] = useState(searchParams.get('orderKey') || '');
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const lookup = useCallback(async (id, key = orderKey) => {
    if (!id.trim()) return;
    setLoading(true);
    setError('');
    setOrder(null);
    try {
      const res = await api.getOrder(id.trim(), { orderKey: key.trim(), token: token || '' });
      setOrder(res.order);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [orderKey, token]);

  useEffect(() => {
    const initial = searchParams.get('orderId');
    const initialKey = searchParams.get('orderKey') || '';
    if (initial) lookup(initial, initialKey);
  }, [searchParams, lookup]);

  return (
    <div className="max-w-2xl mx-auto px-4 py-12 space-y-6">
      <div className="space-y-1 border-b border-[#E8E3D8] pb-4">
        <span className="text-[11px] font-bold uppercase tracking-widest text-[#C5A87E]">
          Order Status
        </span>
        <h1 className="font-serif-luxury text-3xl text-[#111111]">Track Your Order</h1>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          lookup(orderId, orderKey);
        }}
        className="flex flex-col sm:flex-row gap-2"
      >
        <input
          type="text"
          value={orderId}
          onChange={(e) => setOrderId(e.target.value)}
          placeholder="Order ID (e.g. AAP-202601)"
          className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
        />
        {!token && (
          <input
            type="text"
            value={orderKey}
            onChange={(e) => setOrderKey(e.target.value)}
            placeholder="Order Key (from receipt)"
            className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-[#E8E3D8] rounded focus:outline-none focus:border-[#111111]"
          />
        )}
        <button
          type="submit"
          disabled={loading}
          className="px-6 py-2.5 bg-[#111111] text-[#F8F6F0] text-xs font-bold uppercase tracking-wider rounded"
        >
          {loading ? 'Checking...' : 'Track'}
        </button>
      </form>

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      {order && (
        <div className="bg-white p-6 rounded-2xl border border-[#E8E3D8] space-y-3 text-xs">
          <div className="flex justify-between items-center border-b border-[#E8E3D8] pb-3">
            <span className="font-bold text-sm text-[#111111]">{order.orderId}</span>
            <span className="px-2.5 py-0.5 rounded bg-[#FAF8F5] border border-[#E8E3D8] text-[#A68758] font-bold uppercase">
              {order.status}
            </span>
          </div>
          <p>
            <strong>Customer:</strong> {order.customer.fullName} ({order.customer.city},{' '}
            {order.customer.pincode})
          </p>
          <p>
            <strong>Payment:</strong> <span className="uppercase">{order.paymentMethod}</span> · Total: ₹
            {order.total}
          </p>
          {(order.tracking?.awbNumber || order.tracking?.courierName || order.tracking?.trackingUrl) && (
            <div className="bg-[#FAF8F5] border border-[#E8E3D8] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#A68758] flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5" />
                  Shipment Tracking
                </p>
                <p className="text-xs text-[#111111]">
                  {order.tracking.courierName && (
                    <span className="font-semibold">{order.tracking.courierName}</span>
                  )}
                  {order.tracking.courierName && order.tracking.awbNumber && ' · '}
                  {order.tracking.awbNumber && (
                    <span className="text-[#6B6560]">
                      AWB: <code className="font-mono text-[#111111]">{order.tracking.awbNumber}</code>
                    </span>
                  )}
                </p>
              </div>
              {order.tracking.trackingUrl && (
                <a
                  href={order.tracking.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-[#111111] text-[#F8F6F0] hover:bg-[#2A2825] text-[11px] font-bold uppercase tracking-wider transition-colors"
                >
                  Track Shipment →
                </a>
              )}
            </div>
          )}
          <div className="pt-2 border-t border-[#E8E3D8] space-y-1">
            {order.items.map((item) => (
              <div key={`${item.id}-${item.color}`} className="flex justify-between">
                <span>
                  {item.title} ({item.color}) × {item.quantity}
                </span>
                <span className="font-semibold">₹{item.lineTotal}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
