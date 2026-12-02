import React from 'react';
import { MapPin, Mic, Pencil, Plus, Square, X } from 'lucide-react';
import { HondaTechLogo } from './HondaTechLogo.jsx';
import { formatINR, roundCurrency } from '../utils/formatters.js';

function MicButton({ isListening, disabled, onClick, title, size = 'md' }) {
  const sizeClass = size === 'sm' ? 'w-7 h-7' : size === 'row' ? 'w-8 h-8' : 'w-9 h-9';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className={`no-print shrink-0 ${sizeClass} rounded-lg border flex items-center justify-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
        isListening
          ? 'mic-listening'
          : 'bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-amber-400 border-slate-700'
      }`}
    >
      {isListening ? (
        <Square className="w-3.5 h-3.5 fill-current" />
      ) : (
        <Mic className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
      )}
    </button>
  );
}

export function InvoiceCard({
  settings,
  onUpdateLogo,
  onOpenSettings,
  invoiceNo,
  onInvoiceNoChange,
  billDate,
  onBillDateChange,
  customer,
  onCustomerChange,
  errors,
  items,
  onItemChange,
  onAddBlankRow,
  onDeleteRow,
  discount,
  onDiscountChange,
  totals,
  activeTarget,
  isVoiceSupported,
  onDictateField,
  onSmartVoiceAdd,
}) {
  return (
    <div className="a4-invoice-sheet bg-slate-900 rounded-2xl p-4 sm:p-8 shadow-2xl border border-slate-800">
      {/* Workshop Brand Header */}
      <div className="print-header-divider border-b-2 border-slate-700 pb-5 mb-6 flex flex-col md:flex-row justify-between items-center md:items-start gap-5">
        {/* Left: Logo + Shop Title & Address */}
        <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-5 text-center sm:text-left w-full md:w-auto">
          <HondaTechLogo
            customLogoData={settings.customLogoData}
            shopName={settings.shopName}
            onLogoChange={onUpdateLogo}
            interactive
          />

          <div className="min-w-0">
            {settings.badgeText && (
              <div className="no-print inline-flex items-center gap-2 bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full mb-1.5 uppercase tracking-widest">
                <span>{settings.badgeText}</span>
              </div>
            )}

            <h1 className="print-text-dark font-banner text-3xl sm:text-4xl font-extrabold text-white uppercase tracking-wide leading-none break-words">
              {settings.shopName}
            </h1>
            <h2 className="print-text-dark text-sm sm:text-base font-extrabold text-amber-400 uppercase tracking-widest mt-1">
              {settings.shopSubtitle}
            </h2>
            <p className="print-subtext text-xs sm:text-sm text-slate-300 mt-1.5 font-semibold flex items-center justify-center sm:justify-start gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-red-500 no-print shrink-0" />
              <span>{settings.shopAddress}</span>
            </p>
            <div className="print-subtext text-xs sm:text-sm font-bold text-slate-300 mt-1 flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span>
                Mob: <span className="text-amber-300 print-text-dark">{settings.shopPhone}</span>
              </span>
              <button
                type="button"
                onClick={onOpenSettings}
                className="no-print inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-amber-300 bg-slate-800 px-2 py-0.5 rounded border border-slate-700 cursor-pointer transition"
              >
                <Pencil className="w-2.5 h-2.5" />
                <span>Edit Shop Info</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Invoice Number & Date Box */}
        <div className="print-box bg-slate-950 p-4 rounded-xl border border-slate-800 w-full md:w-auto text-center md:text-right shrink-0">
          <div className="text-xs font-extrabold text-amber-400 print-text-dark uppercase tracking-wider">
            Service / Cash Invoice
          </div>
          <div className="text-sm font-bold text-slate-200 print-text-dark mt-2 flex justify-center md:justify-end items-center gap-2">
            <label htmlFor="invoiceNoInput" className="text-slate-400 print-subtext">
              Bill No:
            </label>
            <input
              id="invoiceNoInput"
              type="text"
              value={invoiceNo}
              onChange={(e) => onInvoiceNoChange(e.target.value)}
              className="font-extrabold text-amber-400 print-text-dark w-32 text-center md:text-right bg-slate-900 px-2 py-1 rounded border border-slate-700 focus:outline-none focus:border-amber-500"
            />
          </div>
          {errors.invoiceNo && (
            <p className="no-print text-[11px] text-red-400 mt-1">{errors.invoiceNo}</p>
          )}

          <div className="text-xs text-slate-300 print-subtext mt-2 flex justify-center md:justify-end items-center gap-2">
            <label htmlFor="billDateInput" className="text-slate-400 print-subtext">
              Date:
            </label>
            <input
              id="billDateInput"
              type="date"
              value={billDate}
              onChange={(e) => onBillDateChange(e.target.value)}
              className="font-bold text-slate-200 print-text-dark bg-slate-900 px-2 py-1 rounded border border-slate-700 focus:outline-none focus:border-amber-500"
            />
          </div>
          {errors.billDate && (
            <p className="no-print text-[11px] text-red-400 mt-1">{errors.billDate}</p>
          )}
        </div>
      </div>

      {/* Customer & Vehicle Details Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mb-6 print-avoid-break">
        {/* Customer Name */}
        <div className="print-box bg-slate-950/90 p-3 rounded-xl border border-slate-800">
          <label
            htmlFor="custNameInput"
            className="block text-[11px] font-extrabold text-amber-400/90 print-subtext uppercase tracking-wider mb-1.5"
          >
            Customer Name <span className="text-red-400 no-print">*</span>
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id="custNameInput"
              type="text"
              value={customer.custName}
              onChange={(e) => onCustomerChange('custName', e.target.value)}
              placeholder="Speak or type name"
              className={`w-full bg-slate-900 px-3 py-2 rounded-lg border text-sm font-bold text-white focus:outline-none focus:border-amber-500 ${
                errors.custName ? 'border-red-500' : 'border-slate-700'
              }`}
            />
            <MicButton
              isListening={activeTarget === 'custName'}
              disabled={!isVoiceSupported}
              onClick={() =>
                onDictateField({
                  targetKey: 'custName',
                  fieldType: 'text',
                  promptLabel: 'Listening for Customer Name...',
                  onValue: (val) => onCustomerChange('custName', val),
                })
              }
              title="Speak Customer Name"
            />
          </div>
          {errors.custName && (
            <p className="no-print text-[11px] text-red-400 font-medium mt-1">{errors.custName}</p>
          )}
        </div>

        {/* Vehicle Registration No */}
        <div className="print-box bg-slate-950/90 p-3 rounded-xl border border-slate-800">
          <label
            htmlFor="vehNoInput"
            className="block text-[11px] font-extrabold text-amber-400/90 print-subtext uppercase tracking-wider mb-1.5"
          >
            Vehicle Reg No.
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id="vehNoInput"
              type="text"
              value={customer.vehNo}
              onChange={(e) => onCustomerChange('vehNo', e.target.value.toUpperCase())}
              placeholder="e.g. KL 03 AB 1234"
              className={`w-full bg-slate-900 px-3 py-2 rounded-lg border text-sm font-extrabold uppercase text-amber-300 focus:outline-none focus:border-amber-500 ${
                errors.vehNo ? 'border-red-500' : 'border-slate-700'
              }`}
            />
            <MicButton
              isListening={activeTarget === 'vehNo'}
              disabled={!isVoiceSupported}
              onClick={() =>
                onDictateField({
                  targetKey: 'vehNo',
                  fieldType: 'vehno',
                  promptLabel: 'Listening for Vehicle Registration Number...',
                  onValue: (val) => onCustomerChange('vehNo', val),
                })
              }
              title="Speak Vehicle Registration Number"
            />
          </div>
          {errors.vehNo && (
            <p className="no-print text-[11px] text-red-400 font-medium mt-1">{errors.vehNo}</p>
          )}
        </div>

        {/* Bike / Scooter Model */}
        <div className="print-box bg-slate-950/90 p-3 rounded-xl border border-slate-800">
          <label
            htmlFor="vehModelInput"
            className="block text-[11px] font-extrabold text-amber-400/90 print-subtext uppercase tracking-wider mb-1.5"
          >
            Scooter / Bike Model
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id="vehModelInput"
              type="text"
              value={customer.vehModel}
              onChange={(e) => onCustomerChange('vehModel', e.target.value)}
              placeholder="e.g. Activa, Dio, Shine"
              className="w-full bg-slate-900 px-3 py-2 rounded-lg border border-slate-700 text-sm font-bold text-white focus:outline-none focus:border-amber-500"
            />
            <MicButton
              isListening={activeTarget === 'vehModel'}
              disabled={!isVoiceSupported}
              onClick={() =>
                onDictateField({
                  targetKey: 'vehModel',
                  fieldType: 'text',
                  promptLabel: 'Listening for Scooter / Bike Model...',
                  onValue: (val) => onCustomerChange('vehModel', val),
                })
              }
              title="Speak Vehicle Model"
            />
          </div>
        </div>

        {/* Customer Mobile Number */}
        <div className="print-box bg-slate-950/90 p-3 rounded-xl border border-slate-800">
          <label
            htmlFor="custPhoneInput"
            className="block text-[11px] font-extrabold text-amber-400/90 print-subtext uppercase tracking-wider mb-1.5"
          >
            Customer Mobile
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id="custPhoneInput"
              type="tel"
              inputMode="tel"
              value={customer.custPhone}
              onChange={(e) => onCustomerChange('custPhone', e.target.value)}
              placeholder="10-digit mobile"
              className={`w-full bg-slate-900 px-3 py-2 rounded-lg border text-sm font-bold text-white focus:outline-none focus:border-amber-500 ${
                errors.custPhone ? 'border-red-500' : 'border-slate-700'
              }`}
            />
            <MicButton
              isListening={activeTarget === 'custPhone'}
              disabled={!isVoiceSupported}
              onClick={() =>
                onDictateField({
                  targetKey: 'custPhone',
                  fieldType: 'phone',
                  promptLabel: 'Listening for Customer Mobile Number...',
                  onValue: (val) => onCustomerChange('custPhone', val),
                })
              }
              title="Speak Customer Mobile Number"
            />
          </div>
          {errors.custPhone && (
            <p className="no-print text-[11px] text-red-400 font-medium mt-1">{errors.custPhone}</p>
          )}
        </div>
      </div>

      {/* Item validation alert */}
      {errors.items && (
        <div className="no-print mb-3 px-3.5 py-2.5 rounded-xl bg-red-950/60 border border-red-700/60 text-red-200 text-xs sm:text-sm font-semibold">
          {errors.items}
        </div>
      )}

      {/* Desktop & Print Billing Table (hidden on narrow mobile screens, always shown on sm+ and print) */}
      <div className="hidden sm:block print-only-block mb-6">
        <table className="w-full border-collapse border border-slate-700 rounded-xl overflow-hidden">
          <thead>
            <tr className="bg-slate-950 text-amber-400 text-xs sm:text-sm uppercase tracking-wider">
              <th className="border border-slate-800 py-3 px-2 text-center w-12">Sl.</th>
              <th className="border border-slate-800 py-3 px-3 text-left">
                Particulars (Service / Spare Parts)
              </th>
              <th className="border border-slate-800 py-3 px-2 text-center w-24">Qty</th>
              <th className="border border-slate-800 py-3 px-2 text-right w-40">Rate (₹)</th>
              <th className="border border-slate-800 py-3 px-3 text-right w-36">Amount (₹)</th>
              <th className="no-print border border-slate-800 py-3 px-2 text-center w-12">Del</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800 text-sm">
            {items.map((item, idx) => {
              const rowQty = Number(item.qty) > 0 ? Number(item.qty) : 0;
              const rowRate = Number(item.rate) >= 0 ? Number(item.rate) : 0;
              const lineAmount = roundCurrency(rowQty * rowRate);

              return (
                <tr key={item.id} className="hover:bg-slate-800/40 transition">
                  <td className="border border-slate-800 py-2 px-2 text-center font-extrabold text-slate-400">
                    {idx + 1}
                  </td>
                  <td className="border border-slate-800 py-2 px-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={item.desc}
                        onChange={(e) => onItemChange(item.id, 'desc', e.target.value)}
                        placeholder="Speak or type service / spare part..."
                        className="w-full bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800 font-bold text-white focus:outline-none focus:border-amber-500"
                      />
                      <MicButton
                        size="row"
                        isListening={activeTarget === `desc:${item.id}`}
                        disabled={!isVoiceSupported}
                        onClick={() =>
                          onDictateField({
                            targetKey: `desc:${item.id}`,
                            fieldType: 'text',
                            promptLabel: `Listening for Row ${idx + 1} Item Name...`,
                            onValue: (val) => onItemChange(item.id, 'desc', val),
                          })
                        }
                        title="Speak Item Name"
                      />
                    </div>
                  </td>
                  <td className="border border-slate-800 py-2 px-2">
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      value={item.qty}
                      onChange={(e) => onItemChange(item.id, 'qty', e.target.value)}
                      className="w-full text-center bg-slate-950 px-2 py-1.5 rounded-lg border border-slate-800 font-extrabold text-white focus:outline-none focus:border-amber-500"
                    />
                  </td>
                  <td className="border border-slate-800 py-2 px-2">
                    <div className="flex items-center justify-end gap-1">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={item.rate}
                        onChange={(e) => onItemChange(item.id, 'rate', e.target.value)}
                        placeholder="0"
                        className="w-full text-right bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-800 font-extrabold text-amber-400 focus:outline-none focus:border-amber-500"
                      />
                      <MicButton
                        size="row"
                        isListening={activeTarget === `rate:${item.id}`}
                        disabled={!isVoiceSupported}
                        onClick={() =>
                          onDictateField({
                            targetKey: `rate:${item.id}`,
                            fieldType: 'number',
                            promptLabel: `Listening for Row ${idx + 1} Price...`,
                            onValue: (val) => onItemChange(item.id, 'rate', val),
                          })
                        }
                        title="Speak Item Price"
                      />
                    </div>
                  </td>
                  <td className="border border-slate-800 py-2 px-3 text-right font-black text-white">
                    {formatINR(lineAmount)}
                  </td>
                  <td className="no-print border border-slate-800 py-2 px-2 text-center">
                    <button
                      type="button"
                      onClick={() => onDeleteRow(item.id)}
                      className="w-7 h-7 rounded-lg bg-red-950/60 hover:bg-red-600 text-red-400 hover:text-white inline-flex items-center justify-center transition cursor-pointer"
                      title="Remove Row"
                      aria-label={`Remove row ${idx + 1}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Billing Cards (shown only on < sm screens, hidden on print) */}
      <div className="sm:hidden no-print space-y-3 mb-6">
        {items.map((item, idx) => {
          const rowQty = Number(item.qty) > 0 ? Number(item.qty) : 0;
          const rowRate = Number(item.rate) >= 0 ? Number(item.rate) : 0;
          const lineAmount = roundCurrency(rowQty * rowRate);

          return (
            <div
              key={item.id}
              className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-amber-400">Item #{idx + 1}</span>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-black text-white">₹ {formatINR(lineAmount)}</span>
                  <button
                    type="button"
                    onClick={() => onDeleteRow(item.id)}
                    className="w-7 h-7 rounded-lg bg-red-950/60 hover:bg-red-600 text-red-400 hover:text-white inline-flex items-center justify-center transition cursor-pointer"
                    aria-label={`Remove item ${idx + 1}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={item.desc}
                  onChange={(e) => onItemChange(item.id, 'desc', e.target.value)}
                  placeholder="Service / spare part..."
                  className="w-full bg-slate-900 px-3 py-2 rounded-lg border border-slate-700 text-sm font-bold text-white focus:outline-none focus:border-amber-500"
                />
                <MicButton
                  isListening={activeTarget === `desc:${item.id}`}
                  disabled={!isVoiceSupported}
                  onClick={() =>
                    onDictateField({
                      targetKey: `desc:${item.id}`,
                      fieldType: 'text',
                      promptLabel: `Listening for Item ${idx + 1} Name...`,
                      onValue: (val) => onItemChange(item.id, 'desc', val),
                    })
                  }
                  title="Speak Item Name"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Qty
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={item.qty}
                    onChange={(e) => onItemChange(item.id, 'qty', e.target.value)}
                    className="w-full text-center bg-slate-900 px-2.5 py-2 rounded-lg border border-slate-700 text-sm font-extrabold text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Rate (₹)
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={item.rate}
                      onChange={(e) => onItemChange(item.id, 'rate', e.target.value)}
                      placeholder="0"
                      className="w-full text-right bg-slate-900 px-2.5 py-2 rounded-lg border border-slate-700 text-sm font-extrabold text-amber-400 focus:outline-none focus:border-amber-500"
                    />
                    <MicButton
                      isListening={activeTarget === `rate:${item.id}`}
                      disabled={!isVoiceSupported}
                      onClick={() =>
                        onDictateField({
                          targetKey: `rate:${item.id}`,
                          fieldType: 'number',
                          promptLabel: `Listening for Item ${idx + 1} Price...`,
                          onValue: (val) => onItemChange(item.id, 'rate', val),
                        })
                      }
                      title="Speak Item Price"
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Row Button & Totals Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start gap-6 border-t border-slate-800 pt-5 print-avoid-break">
        {/* Left Actions (Hidden on Print) */}
        <div className="no-print flex flex-wrap gap-3 w-full sm:w-auto">
          <button
            type="button"
            onClick={onAddBlankRow}
            className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-bold px-4 py-2.5 rounded-xl shadow-sm transition cursor-pointer text-sm"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            <span>Add Blank Row</span>
          </button>

          <button
            type="button"
            onClick={onSmartVoiceAdd}
            disabled={!isVoiceSupported}
            className="flex items-center gap-2 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 font-bold px-4 py-2.5 rounded-xl transition cursor-pointer text-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Mic className="w-4 h-4 text-amber-400" />
            <span>Voice Add Row</span>
          </button>
        </div>

        {/* Right Totals Summary */}
        <div className="w-full sm:w-80 ml-auto space-y-2.5 text-sm">
          <div className="flex justify-between items-center text-slate-300 print-subtext px-2">
            <span className="font-semibold">Subtotal:</span>
            <span className="font-extrabold text-white print-text-dark">
              ₹ {formatINR(totals.subtotal)}
            </span>
          </div>

          <div className="flex justify-between items-center text-slate-300 print-subtext px-2">
            <span className="font-semibold">Discount (₹):</span>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min="0"
                step="any"
                value={discount}
                onChange={(e) => onDiscountChange(e.target.value)}
                className="w-24 text-right bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 font-bold text-white focus:outline-none focus:border-amber-500"
              />
              <MicButton
                size="sm"
                isListening={activeTarget === 'discount'}
                disabled={!isVoiceSupported}
                onClick={() =>
                  onDictateField({
                    targetKey: 'discount',
                    fieldType: 'number',
                    promptLabel: 'Listening for Discount amount...',
                    onValue: (val) => onDiscountChange(val),
                  })
                }
                title="Speak Discount Amount"
              />
            </div>
          </div>

          {totals.discountExceedsSubtotal && (
            <p className="no-print text-[11px] text-amber-400 text-right px-2">
              Discount capped at Subtotal (₹ {formatINR(totals.subtotal)}).
            </p>
          )}

          <div className="grand-total-print flex justify-between items-center bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 px-4 py-3.5 rounded-xl text-base sm:text-lg font-black shadow-lg">
            <span>GRAND TOTAL:</span>
            <span>₹ {formatINR(totals.grandTotal)}</span>
          </div>
        </div>
      </div>

      {/* Print-Only Signatures Footer */}
      <div className="print-only-flex hidden justify-between items-end mt-14 pt-8 border-t border-slate-400 text-xs font-bold text-slate-800 print-avoid-break">
        <div className="text-center">
          <div className="w-40 border-b border-slate-500 mb-1" />
          <span>Customer Signature</span>
        </div>
        <div className="text-center text-slate-600 font-semibold px-3">
          {settings.shopName} • {settings.shopAddress} | Thank You &amp; Ride Safely!
        </div>
        <div className="text-center">
          <div className="w-48 border-b border-slate-500 mb-1" />
          <span>For {settings.shopName} (Authorized Signatory)</span>
        </div>
      </div>
    </div>
  );
}
