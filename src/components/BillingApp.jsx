'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { BottomActionBar } from './BottomActionBar.jsx';
import { ConfirmModal } from './ConfirmModal.jsx';
import { InvoiceCard } from './InvoiceCard.jsx';
import { QuickAddServices } from './QuickAddServices.jsx';
import { ReceiptPrintView } from './ReceiptPrintView.jsx';
import { VoiceControlBar } from './VoiceControlBar.jsx';
import {
  bootstrapBillingData,
  saveCounterBill,
  saveLocalBillFallback,
} from '../lib/dataService.js';
import { DEFAULT_SERVICES, DEFAULT_WORKSHOP_SETTINGS } from '../constants/defaults.js';
import { useSpeechInput } from '../hooks/useSpeechInput.js';
import {
  calculateInvoiceTotals,
  formatINR,
  formatInvoiceNumber,
  getTodayDateString,
} from '../utils/formatters.js';
import { validateBillForSave } from '../utils/validators.js';
import { findMatchingBillRows } from '../utils/voiceParser.js';

let localRowCounter = 1;
function createBlankRow(desc = '', qty = 1, rate = '', serviceId = null) {
  localRowCounter += 1;
  return {
    id: `row-${Date.now()}-${localRowCounter}`,
    serviceId,
    desc,
    qty,
    rate,
  };
}

function createInitialRows() {
  return [createBlankRow(), createBlankRow(), createBlankRow()];
}

export function BillingApp() {
  const [settings, setSettings] = useState(DEFAULT_WORKSHOP_SETTINGS);
  const [services, setServices] = useState(
    DEFAULT_SERVICES.map((s, idx) => ({ id: idx + 1, name: s.name, rate: s.rate }))
  );
  const [dbConfigured, setDbConfigured] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savedInvoiceId, setSavedInvoiceId] = useState(null);

  const [language, setLanguage] = useState('en-IN');
  const [continuousVoice, setContinuousVoice] = useState(false);
  const [printFormat, setPrintFormat] = useState('a4');

  const [invoiceNo, setInvoiceNo] = useState(() =>
    formatInvoiceNumber(
      DEFAULT_WORKSHOP_SETTINGS.invoicePrefix,
      DEFAULT_WORKSHOP_SETTINGS.nextInvoiceNumber
    )
  );
  const [billDate, setBillDate] = useState(() => getTodayDateString());
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [customer, setCustomer] = useState({
    custName: '',
    vehNo: '',
    vehModel: '',
    custPhone: '',
  });
  const [items, setItems] = useState(() => createInitialRows());
  const [discount, setDiscount] = useState('0');
  const [errors, setErrors] = useState({});

  const [confirmState, setConfirmState] = useState({
    open: false,
    variant: 'new-bill',
    title: '',
    message: '',
    actions: [],
  });

  const [lastVoiceUndo, setLastVoiceUndo] = useState(null);

  const {
    isSupported: isVoiceSupported,
    isOnline,
    activeTarget,
    remainingSeconds,
    transcriptBox,
    status,
    notifyStatus,
    startFieldDictation,
    startSmartVoiceCommand,
    stopListening,
  } = useSpeechInput({ language, continuous: continuousVoice, services });

  const totals = useMemo(() => calculateInvoiceTotals(items, discount), [items, discount]);

  const totalsRef = useRef(totals);
  const itemsRef = useRef(items);
  const customerRef = useRef(customer);
  const discountRef = useRef(discount);
  useEffect(() => {
    totalsRef.current = totals;
  }, [totals]);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => {
    customerRef.current = customer;
  }, [customer]);
  useEffect(() => {
    discountRef.current = discount;
  }, [discount]);

  const captureUndoSnapshot = useCallback((label) => {
    setLastVoiceUndo({
      label,
      customer: { ...customerRef.current },
      items: itemsRef.current.map((r) => ({ ...r })),
      discount: discountRef.current,
    });
  }, []);

  const handleUndoLastVoice = useCallback(() => {
    if (!lastVoiceUndo) return;
    setCustomer(lastVoiceUndo.customer);
    setItems(lastVoiceUndo.items);
    setDiscount(lastVoiceUndo.discount);
    setSavedInvoiceId(null);
    const label = lastVoiceUndo.label;
    setLastVoiceUndo(null);
    notifyStatus(`Undid last voice action (${label}).`, 'ready');
  }, [lastVoiceUndo, notifyStatus]);

  const loadBootstrap = useCallback(async (updateInvoiceNumber = true) => {
    try {
      const data = await bootstrapBillingData();
      if (data.settings) setSettings(data.settings);
      if (Array.isArray(data.services) && data.services.length > 0) {
        setServices(data.services);
      }
      if (updateInvoiceNumber && data.nextInvoiceNo) {
        setInvoiceNo(data.nextInvoiceNo);
      }
      if (data.settings?.defaultDiscount > 0) {
        setDiscount(String(data.settings.defaultDiscount));
      }
      setDbConfigured(data.cloudReady !== false);
    } catch {
      setDbConfigured(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrap(true);
  }, [loadBootstrap]);

  // Dynamic print CSS classes & @page sizing
  useEffect(() => {
    document.body.classList.remove('print-a4', 'print-receipt');
    document.body.classList.add(printFormat === 'receipt' ? 'print-receipt' : 'print-a4');

    let styleEl = document.getElementById('ht-dynamic-page-style');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'ht-dynamic-page-style';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent =
      printFormat === 'receipt'
        ? '@media print { @page { size: 80mm auto; margin: 3mm; } }'
        : '@media print { @page { size: A4 portrait; margin: 10mm; } }';
  }, [printFormat]);

  const triggerPrint = useCallback(() => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        window.print();
      }, 60);
    });
  }, []);

  const insertManyItems = useCallback((list) => {
    setErrors((prev) => ({ ...prev, items: undefined }));
    setSavedInvoiceId(null);
    setItems((prev) => {
      const updated = prev.map((r) => ({ ...r }));
      for (const entry of list) {
        const emptyIdx = updated.findIndex(
          (row) => String(row.desc || '').trim() === '' && (!row.rate || Number(row.rate) === 0)
        );
        const rateStr = entry.price === '' || entry.price === undefined ? '' : String(entry.price);
        if (emptyIdx !== -1) {
          updated[emptyIdx] = {
            ...updated[emptyIdx],
            serviceId: entry.serviceId || null,
            desc: entry.item,
            qty: entry.qty || 1,
            rate: rateStr,
          };
        } else {
          updated.push(createBlankRow(entry.item, entry.qty || 1, rateStr, entry.serviceId || null));
        }
      }
      return updated;
    });
  }, []);

  const insertOrAppendItem = useCallback(
    (itemName, qty = 1, rate = '', serviceId = null) => {
      insertManyItems([{ item: itemName, qty, price: rate, serviceId }]);
    },
    [insertManyItems]
  );

  const handleSelectQuickService = useCallback(
    (service) => {
      insertOrAppendItem(service.name, 1, service.rate, service.id);
      notifyStatus(`Added "${service.name}" (₹${service.rate})`, 'success');
    },
    [insertOrAppendItem, notifyStatus]
  );

  const handleCustomerChange = useCallback((field, value) => {
    setCustomer((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  }, []);

  const handleItemChange = useCallback((rowId, field, rawValue) => {
    setErrors((prev) => (prev.items ? { ...prev, items: undefined } : prev));
    setSavedInvoiceId(null);
    setItems((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row;
        if (field === 'rate') {
          if (rawValue === '') return { ...row, rate: '' };
          const num = Number(rawValue);
          if (Number.isNaN(num)) return row;
          return { ...row, rate: num < 0 ? '0' : rawValue };
        }
        if (field === 'qty') {
          if (rawValue === '') return { ...row, qty: '' };
          const num = Number(rawValue);
          if (Number.isNaN(num)) return row;
          return { ...row, qty: num < 0 ? '1' : rawValue };
        }
        return { ...row, [field]: rawValue };
      })
    );
  }, []);

  const handleDeleteRow = useCallback((rowId) => {
    setSavedInvoiceId(null);
    setItems((prev) => {
      const filtered = prev.filter((r) => r.id !== rowId);
      return filtered.length > 0 ? filtered : [createBlankRow()];
    });
  }, []);

  const handleDiscountChange = useCallback((rawValue) => {
    setSavedInvoiceId(null);
    if (rawValue === '') {
      setDiscount('');
      return;
    }
    const num = Number(rawValue);
    if (Number.isNaN(num)) return;
    setDiscount(num < 0 ? '0' : rawValue);
  }, []);

  const resetToNewBill = useCallback(async () => {
    stopListening(true);
    setCustomer({ custName: '', vehNo: '', vehModel: '', custPhone: '' });
    setItems(createInitialRows());
    setDiscount(settings.defaultDiscount > 0 ? String(settings.defaultDiscount) : '0');
    setBillDate(getTodayDateString());
    setPaymentMethod('cash');
    setErrors({});
    setSavedInvoiceId(null);
    setConfirmState((s) => ({ ...s, open: false }));
    await loadBootstrap(true);
    notifyStatus('New Honda Tech bill ready! Speak or tap to add items.', 'ready');
  }, [stopListening, settings.defaultDiscount, loadBootstrap, notifyStatus]);

  const handleOpenNewBillConfirm = useCallback(() => {
    setConfirmState({
      open: true,
      variant: 'new-bill',
      title: 'Start a New Bill?',
      message:
        'This will clear the current customer, vehicle details, and line items to prepare the next Honda Tech invoice.',
      actions: [
        {
          label: 'Yes, New Bill',
          style: 'primary',
          onClick: resetToNewBill,
        },
      ],
    });
  }, [resetToNewBill]);

  const saveBillToBackend = useCallback(
    async ({ shouldPrint = false, overrideInvoiceNo = null, walkInFallback = false } = {}) => {
      const targetInvoiceNo = overrideInvoiceNo || invoiceNo;
      const effectiveCustName =
        walkInFallback && !customer.custName.trim() ? 'Walk-in Customer' : customer.custName;

      const validation = validateBillForSave({
        invoiceNo: targetInvoiceNo,
        billDate,
        custName: effectiveCustName,
        custPhone: customer.custPhone,
        vehNo: customer.vehNo,
        items,
      });

      if (!validation.isValid) {
        if (
          shouldPrint &&
          !walkInFallback &&
          validation.errors.custName &&
          Object.keys(validation.errors).length === 1
        ) {
          setConfirmState({
            open: true,
            variant: 'new-bill',
            title: 'Customer Name Not Entered',
            message: 'Print this invoice as "Walk-in Customer", or cancel to type the customer name?',
            actions: [
              {
                label: 'Save & Print (Walk-in)',
                style: 'primary',
                onClick: () => {
                  setConfirmState((s) => ({ ...s, open: false }));
                  setCustomer((prev) => ({ ...prev, custName: 'Walk-in Customer' }));
                  saveBillToBackend({ shouldPrint: true, overrideInvoiceNo, walkInFallback: true });
                },
              },
              {
                label: 'Print Only',
                style: 'emerald',
                onClick: () => {
                  setConfirmState((s) => ({ ...s, open: false }));
                  triggerPrint();
                },
              },
            ],
          });
          return;
        }

        setErrors(validation.errors);
        const firstErr = Object.values(validation.errors)[0];
        notifyStatus(firstErr || 'Please check highlighted fields.', 'error');
        return;
      }

      setErrors({});

      // Already saved unchanged bill: reprint cleanly without creating duplicate DB row
      if (savedInvoiceId && !overrideInvoiceNo) {
        if (shouldPrint) triggerPrint();
        else notifyStatus(`Bill ${targetInvoiceNo} is already saved.`, 'success');
        return;
      }

      const payload = {
        invoiceNo: targetInvoiceNo,
        billDate,
        custName: effectiveCustName,
        custPhone: customer.custPhone,
        vehNo: customer.vehNo,
        vehModel: customer.vehModel,
        paymentMethod,
        discount: Number(discount || 0),
        items: validation.activeItems.map((i) => ({
          serviceId: i.serviceId || '',
          desc: i.desc,
          qty: Number(i.qty) || 1,
          rate: Number(i.rate) || 0,
        })),
      };

      setIsSaving(true);
      try {
        let savedInvoice;
        let savedLocally = false;

        if (dbConfigured) {
          try {
            savedInvoice = await saveCounterBill(payload);
          } catch (cloudErr) {
            if (cloudErr?.code === 'DUPLICATE_INVOICE_NO') {
              throw cloudErr;
            }
            // Fall back to local persistence so Save & Print never fail when Firestore is disabled/offline
            savedInvoice = saveLocalBillFallback(payload, settings.invoicePrefix);
            savedLocally = true;
          }
        } else {
          savedInvoice = saveLocalBillFallback(payload, settings.invoicePrefix);
          savedLocally = true;
        }

        setSavedInvoiceId(savedInvoice.id);
        notifyStatus(
          savedLocally
            ? `Saved Bill ${savedInvoice.invoice_no} locally (₹${formatINR(savedInvoice.grand_total)}). Enable Firestore for cloud sync.`
            : `Saved Bill ${savedInvoice.invoice_no} to Firestore — ₹${formatINR(savedInvoice.grand_total)}`,
          'success'
        );
        if (shouldPrint) {
          triggerPrint();
        }
      } catch (err) {
        if (err?.code === 'DUPLICATE_INVOICE_NO' && err?.suggestedInvoiceNo) {
          setConfirmState({
            open: true,
            variant: 'warning',
            title: `Bill ${targetInvoiceNo} Already Exists`,
            message: `Invoice ${targetInvoiceNo} is already saved. Save using the next available number (${err.suggestedInvoiceNo})?`,
            actions: [
              {
                label: `Save as ${err.suggestedInvoiceNo}`,
                style: 'primary',
                onClick: () => {
                  setConfirmState((s) => ({ ...s, open: false }));
                  setInvoiceNo(err.suggestedInvoiceNo);
                  saveBillToBackend({
                    shouldPrint,
                    overrideInvoiceNo: err.suggestedInvoiceNo,
                    walkInFallback,
                  });
                },
              },
              ...(shouldPrint
                ? [
                    {
                      label: 'Print Without Saving',
                      style: 'emerald',
                      onClick: () => {
                        setConfirmState((s) => ({ ...s, open: false }));
                        triggerPrint();
                      },
                    },
                  ]
                : []),
            ],
          });
          return;
        }
        notifyStatus(err?.message || 'Could not save bill.', 'error');
      } finally {
        setIsSaving(false);
      }
    },
    [
      invoiceNo,
      billDate,
      customer,
      items,
      paymentMethod,
      discount,
      savedInvoiceId,
      dbConfigured,
      settings.invoicePrefix,
      notifyStatus,
      triggerPrint,
    ]
  );

  // Full Voice Command Executor (ADD, MULTI-ADD, CUSTOMER/VEHICLE/MOBILE, EDIT, REMOVE, DISCOUNT, SHOW TOTAL, SAVE, NEW BILL)
  const handleVoiceCommandExecution = useCallback(
    (command) => {
      const currentItems = itemsRef.current;

      switch (command.type) {
        case 'ADD_ITEM': {
          captureUndoSnapshot(`Add ${command.item}`);
          insertOrAppendItem(command.item, command.qty || 1, command.price, command.serviceId || null);
          return {
            tone: 'success',
            message: `Voice Added: "${command.item}" × ${command.qty || 1} — ₹${command.price || 0}`,
          };
        }

        case 'ADD_ITEMS': {
          captureUndoSnapshot(`Add ${command.items.length} items`);
          insertManyItems(command.items);
          const summary = command.items
            .map((it) => `"${it.item}"${it.qty > 1 ? ` ×${it.qty}` : ''} ₹${it.price || 0}`)
            .join(', ');
          return {
            tone: 'success',
            message: `Voice Added (${command.items.length}): ${summary}`,
          };
        }

        case 'SET_CUSTOMER_NAME': {
          captureUndoSnapshot('Customer Name');
          handleCustomerChange('custName', command.value);
          return {
            tone: 'success',
            message: `Customer Name set to "${command.value}"`,
          };
        }

        case 'SET_VEHICLE_NO': {
          captureUndoSnapshot('Vehicle Number');
          handleCustomerChange('vehNo', command.value);
          return {
            tone: 'success',
            message: `Vehicle Reg No. set to "${command.value}"`,
          };
        }

        case 'SET_VEHICLE_MODEL': {
          captureUndoSnapshot('Vehicle Model');
          handleCustomerChange('vehModel', command.value);
          return {
            tone: 'success',
            message: `Vehicle Model set to "${command.value}"`,
          };
        }

        case 'SET_MOBILE': {
          captureUndoSnapshot('Customer Mobile');
          handleCustomerChange('custPhone', command.value);
          return {
            tone: 'success',
            message: `Mobile Number set to "${command.value}"`,
          };
        }

        case 'UPDATE_PRICE': {
          const matches = findMatchingBillRows(currentItems, command.targetItem);
          if (matches.length === 0) {
            return {
              tone: 'warning',
              message: `No item matching "${command.targetItem}" found in bill.`,
            };
          }
          if (matches.length > 1) {
            setConfirmState({
              open: true,
              variant: 'warning',
              title: 'Multiple Matching Items Found',
              message: `"${command.targetItem}" matched ${matches.length} items. Update all matching items to ₹${command.price}?`,
              actions: [
                {
                  label: `Update All (${matches.length})`,
                  style: 'primary',
                  onClick: () => {
                    captureUndoSnapshot(`Update ${matches.length} prices`);
                    const matchIds = new Set(matches.map((m) => m.row.id));
                    setItems((prev) =>
                      prev.map((r) => (matchIds.has(r.id) ? { ...r, rate: String(command.price) } : r))
                    );
                    setSavedInvoiceId(null);
                    setConfirmState((s) => ({ ...s, open: false }));
                    notifyStatus(`Updated ${matches.length} items to ₹${command.price}`, 'success');
                  },
                },
              ],
            });
            return {
              tone: 'warning',
              message: `Multiple items matched "${command.targetItem}". Please confirm update.`,
              allowContinuous: false,
            };
          }
          const targetRow = matches[0].row;
          captureUndoSnapshot(`Update ${targetRow.desc} price`);
          handleItemChange(targetRow.id, 'rate', String(command.price));
          return {
            tone: 'success',
            message: `Updated "${targetRow.desc}" price to ₹${command.price}`,
          };
        }

        case 'UPDATE_QTY': {
          let targetRow = null;
          if (command.targetItem) {
            const matches = findMatchingBillRows(currentItems, command.targetItem);
            if (matches.length === 0) {
              return {
                tone: 'warning',
                message: `No item matching "${command.targetItem}" found.`,
              };
            }
            targetRow = matches[0].row;
          } else {
            const nonEmpty = currentItems.filter((r) => String(r.desc || '').trim() !== '');
            targetRow = nonEmpty[nonEmpty.length - 1] || currentItems[0];
          }
          if (!targetRow) {
            return { tone: 'warning', message: 'No active row to update quantity.' };
          }
          captureUndoSnapshot(`Update ${targetRow.desc || 'item'} qty`);
          handleItemChange(targetRow.id, 'qty', String(command.qty));
          return {
            tone: 'success',
            message: `Updated "${targetRow.desc || 'Item'}" quantity to ${command.qty}`,
          };
        }

        case 'REMOVE_ITEM': {
          const matches = findMatchingBillRows(currentItems, command.targetItem);
          if (matches.length === 0) {
            return {
              tone: 'warning',
              message: `No item matching "${command.targetItem}" found to remove.`,
            };
          }
          if (matches.length > 1) {
            setConfirmState({
              open: true,
              variant: 'warning',
              title: 'Confirm Item Removal',
              message: `"${command.targetItem}" matched ${matches.length} items (${matches.map((m) => m.row.desc).join(', ')}). Remove all of them?`,
              actions: [
                {
                  label: `Remove All (${matches.length})`,
                  style: 'danger',
                  onClick: () => {
                    captureUndoSnapshot(`Remove ${matches.length} items`);
                    const ids = new Set(matches.map((m) => m.row.id));
                    setItems((prev) => {
                      const next = prev.filter((r) => !ids.has(r.id));
                      return next.length > 0 ? next : [createBlankRow()];
                    });
                    setSavedInvoiceId(null);
                    setConfirmState((s) => ({ ...s, open: false }));
                    notifyStatus(`Removed ${matches.length} items.`, 'success');
                  },
                },
              ],
            });
            return {
              tone: 'warning',
              message: `Ambiguous remove command for "${command.targetItem}". Please confirm.`,
              allowContinuous: false,
            };
          }
          const targetRow = matches[0].row;
          captureUndoSnapshot(`Remove ${targetRow.desc}`);
          handleDeleteRow(targetRow.id);
          return {
            tone: 'success',
            message: `Removed "${targetRow.desc}" from bill.`,
          };
        }

        case 'SET_DISCOUNT': {
          captureUndoSnapshot('Set Discount');
          handleDiscountChange(String(command.amount));
          return {
            tone: 'success',
            message: `Discount set to ₹${command.amount}`,
          };
        }

        case 'CLEAR_DISCOUNT': {
          captureUndoSnapshot('Clear Discount');
          handleDiscountChange('0');
          return {
            tone: 'success',
            message: 'Discount cleared (₹0.00).',
          };
        }

        case 'SHOW_TOTAL': {
          const t = totalsRef.current;
          return {
            tone: 'success',
            message: `Subtotal: ₹${formatINR(t.subtotal)} | Discount: ₹${formatINR(t.appliedDiscount)} | GRAND TOTAL: ₹${formatINR(t.grandTotal)}`,
            allowContinuous: false,
          };
        }

        case 'SAVE_BILL': {
          saveBillToBackend({ shouldPrint: false });
          return {
            tone: 'success',
            message: 'Saving bill...',
            allowContinuous: false,
          };
        }

        case 'NEW_BILL':
        case 'CLEAR_BILL': {
          handleOpenNewBillConfirm();
          return {
            tone: 'warning',
            message: 'Confirmation required before clearing current invoice.',
            allowContinuous: false,
          };
        }

        default:
          return {
            tone: 'warning',
            message: 'Command not recognized. Try "Add engine oil 450" or "Discount 50".',
          };
      }
    },
    [
      captureUndoSnapshot,
      insertOrAppendItem,
      insertManyItems,
      handleCustomerChange,
      handleItemChange,
      handleDeleteRow,
      handleDiscountChange,
      saveBillToBackend,
      handleOpenNewBillConfirm,
      notifyStatus,
    ]
  );

  const handleSmartVoiceCommand = useCallback(() => {
    startSmartVoiceCommand({ onCommand: handleVoiceCommandExecution });
  }, [startSmartVoiceCommand, handleVoiceCommandExecution]);

  const handleDictateFieldWithUndo = useCallback(
    (opts) => {
      startFieldDictation({
        ...opts,
        onValue: (val, raw) => {
          captureUndoSnapshot(opts.targetKey);
          opts.onValue(val, raw);
        },
      });
    },
    [startFieldDictation, captureUndoSnapshot]
  );

  return (
    <div className="print-page-shell min-h-screen py-4 sm:py-5 px-3 sm:px-6 lg:px-8">
      <div className="print-page-shell max-w-6xl mx-auto">
        {!dbConfigured && (
          <div className="no-print mb-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 px-4 py-3 text-xs sm:text-sm text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong>Enable Cloud Firestore:</strong> Enable Firestore Database &amp; Email/Password Auth in your free Firebase project (<code className="font-mono">billing-software-c543c</code>) to save bills online.
              </span>
            </div>
            <a
              href="https://console.firebase.google.com/project/billing-software-c543c/firestore"
              target="_blank"
              rel="noreferrer"
              className="text-xs font-extrabold text-amber-300 underline"
            >
              Open Firebase Console →
            </a>
          </div>
        )}

        <VoiceControlBar
          language={language}
          onLanguageChange={setLanguage}
          continuous={continuousVoice}
          onContinuousChange={setContinuousVoice}
          onSmartVoiceCommand={handleSmartVoiceCommand}
          activeTarget={activeTarget}
          remainingSeconds={remainingSeconds}
          transcriptBox={transcriptBox}
          status={status}
          isVoiceSupported={isVoiceSupported}
          isOnline={isOnline}
          canUndoVoice={Boolean(lastVoiceUndo)}
          onUndoLastVoice={handleUndoLastVoice}
        />

        <QuickAddServices services={services} onSelectService={handleSelectQuickService} />

        <InvoiceCard
          settings={settings}
          invoiceNo={invoiceNo}
          onInvoiceNoChange={(val) => {
            setInvoiceNo(val);
            setSavedInvoiceId(null);
            if (errors.invoiceNo) setErrors((e) => ({ ...e, invoiceNo: undefined }));
          }}
          billDate={billDate}
          onBillDateChange={(val) => {
            setBillDate(val);
            setSavedInvoiceId(null);
            if (errors.billDate) setErrors((e) => ({ ...e, billDate: undefined }));
          }}
          paymentMethod={paymentMethod}
          onPaymentMethodChange={setPaymentMethod}
          customer={customer}
          onCustomerChange={handleCustomerChange}
          errors={errors}
          items={items}
          onItemChange={handleItemChange}
          onAddBlankRow={() => setItems((prev) => [...prev, createBlankRow()])}
          onDeleteRow={handleDeleteRow}
          discount={discount}
          onDiscountChange={handleDiscountChange}
          totals={totals}
          activeTarget={activeTarget}
          isVoiceSupported={isVoiceSupported}
          onDictateField={handleDictateFieldWithUndo}
          onSmartVoiceCommand={handleSmartVoiceCommand}
        />

        <ReceiptPrintView
          settings={settings}
          invoiceNo={invoiceNo}
          billDate={billDate}
          customer={customer}
          items={items}
          totals={totals}
        />

        <BottomActionBar
          printFormat={printFormat}
          onPrintFormatChange={setPrintFormat}
          onNewBill={handleOpenNewBillConfirm}
          onSaveBill={() => saveBillToBackend({ shouldPrint: false })}
          onPrintInvoice={() => saveBillToBackend({ shouldPrint: true })}
          isSaving={isSaving}
        />
      </div>

      <ConfirmModal
        isOpen={confirmState.open}
        variant={confirmState.variant}
        title={confirmState.title}
        message={confirmState.message}
        actions={confirmState.actions}
        onClose={() => setConfirmState((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}
