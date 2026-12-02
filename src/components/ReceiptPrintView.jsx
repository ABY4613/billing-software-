import React from 'react';
import { formatINR, roundCurrency } from '../utils/formatters.js';

export function ReceiptPrintView({ settings, invoiceNo, billDate, customer, items, totals }) {
  const printableItems = items.filter(
    (item) => String(item.desc || '').trim() !== '' || Number(item.rate) > 0
  );

  return (
    <div className="receipt-print-sheet hidden bg-white text-black">
      {/* Receipt Header */}
      <div className="text-center border-b border-dashed border-black pb-2 mb-2">
        <div className="font-black text-base uppercase tracking-wide">{settings.shopName}</div>
        <div className="text-[10px] font-bold uppercase">{settings.shopSubtitle}</div>
        <div className="text-[10px] mt-0.5">{settings.shopAddress}</div>
        <div className="text-[10px] font-semibold">Mob: {settings.shopPhone}</div>
      </div>

      {/* Invoice Metadata */}
      <div className="border-b border-dashed border-black pb-2 mb-2 text-[10px] space-y-0.5">
        <div className="flex justify-between">
          <span>
            <strong>Bill No:</strong> {invoiceNo}
          </span>
          <span>
            <strong>Date:</strong> {billDate}
          </span>
        </div>
        <div>
          <strong>Customer:</strong> {customer.custName || 'Walk-in Customer'}
        </div>
        {customer.custPhone && (
          <div>
            <strong>Mobile:</strong> {customer.custPhone}
          </div>
        )}
        {(customer.vehNo || customer.vehModel) && (
          <div className="flex justify-between gap-2">
            <span>
              <strong>Reg:</strong> {customer.vehNo || '-'}
            </span>
            <span>
              <strong>Model:</strong> {customer.vehModel || '-'}
            </span>
          </div>
        )}
      </div>

      {/* Items Table */}
      <table className="w-full text-[10px] border-collapse mb-2">
        <thead>
          <tr className="border-b border-black">
            <th className="text-left py-1 pr-1">Item</th>
            <th className="text-center py-1 px-1">Qty</th>
            <th className="text-right py-1 px-1">Rate</th>
            <th className="text-right py-1 pl-1">Amt</th>
          </tr>
        </thead>
        <tbody>
          {printableItems.map((item, index) => {
            const qty = Number(item.qty) > 0 ? Number(item.qty) : 0;
            const rate = Number(item.rate) >= 0 ? Number(item.rate) : 0;
            const amount = roundCurrency(qty * rate);
            return (
              <tr key={item.id || index} className="border-b border-dotted border-gray-400">
                <td className="py-1 pr-1 align-top">{item.desc || 'Service Work'}</td>
                <td className="py-1 px-1 text-center align-top">{qty}</td>
                <td className="py-1 px-1 text-right align-top">{roundCurrency(rate)}</td>
                <td className="py-1 pl-1 text-right font-bold align-top">{formatINR(amount)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Totals */}
      <div className="border-t border-dashed border-black pt-1.5 text-[11px] space-y-1">
        <div className="flex justify-between">
          <span>Subtotal:</span>
          <span>₹ {formatINR(totals.subtotal)}</span>
        </div>
        {totals.appliedDiscount > 0 && (
          <div className="flex justify-between">
            <span>Discount:</span>
            <span>- ₹ {formatINR(totals.appliedDiscount)}</span>
          </div>
        )}
        <div className="flex justify-between font-black text-sm border-t border-b border-black py-1 mt-1">
          <span>GRAND TOTAL</span>
          <span>₹ {formatINR(totals.grandTotal)}</span>
        </div>
      </div>

      {/* Signatures & Footer */}
      <div className="mt-5 pt-2 flex justify-between text-[9px] font-semibold">
        <div className="text-center">
          <div className="w-20 border-b border-black mb-0.5" />
          <span>Customer</span>
        </div>
        <div className="text-center">
          <div className="w-24 border-b border-black mb-0.5" />
          <span>For {settings.shopName}</span>
        </div>
      </div>
      <div className="text-center text-[9px] mt-3 font-medium">
        Thank You! Ride Safely.
      </div>
    </div>
  );
}
