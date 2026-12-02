import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomActionBar } from './components/BottomActionBar.jsx';
import { ConfirmModal } from './components/ConfirmModal.jsx';
import { HistoryModal } from './components/HistoryModal.jsx';
import { InvoiceCard } from './components/InvoiceCard.jsx';
import { QuickAddServices } from './components/QuickAddServices.jsx';
import { ReceiptPrintView } from './components/ReceiptPrintView.jsx';
import { SettingsModal } from './components/SettingsModal.jsx';
import { VoiceControlBar } from './components/VoiceControlBar.jsx';
import { useSpeechInput } from './hooks/useSpeechInput.js';
import {
  calculateInvoiceTotals,
  formatINR,
  formatInvoiceNumber,
  getTodayDateString,
  roundCurrency,
} from './utils/formatters.js';
import {
  loadSavedBills,
  loadServices,
  loadWorkshopSettings,
  parseBillsBackupJSON,
  saveBillsList,
  saveServices,
  saveWorkshopSettings,
} from './utils/storage.js';
import { findDuplicateBill, validateBillForSave } from './utils/validators.js';

let localRowCounter = 1;
function createBlankRow(desc = '', qty = 1, rate = '') {
  localRowCounter += 1;
  return {
    id: `row-${Date.now()}-${localRowCounter}`,
    desc,
    qty,
    rate,
  };
}

function createInitialRows() {
  return [createBlankRow(), createBlankRow(), createBlankRow()];
}

export function App() {
  const [settings, setSettings] = useState(() => loadWorkshopSettings());
  const [services, setServices] = useState(() => loadServices());
  const [savedBills, setSavedBills] = useState(() => loadSavedBills());

  const [language, setLanguage] = useState('en-IN');
  const [continuousVoice, setContinuousVoice] = useState(false);
  const [printFormat, setPrintFormat] = useState('a4');

  const [invoiceNo, setInvoiceNo] = useState(() =>
    formatInvoiceNumber(settings.invoicePrefix, settings.nextInvoiceNumber)
  );
  const [billDate, setBillDate] = useState(() => getTodayDateString());
  const [customer, setCustomer] = useState({
    custName: '',
    vehNo: '',
    vehModel: '',
    custPhone: '',
  });
  const [items, setItems] = useState(() => createInitialRows());
  const [discount, setDiscount] = useState('0');
  const [errors, setErrors] = useState({});
  const [loadedBillId, setLoadedBillId] = useState(null);

  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [settingsModal, setSettingsModal] = useState({ open: false, tab: 'workshop' });
  const [confirmState, setConfirmState] = useState({
    open: false,
    variant: 'new-bill',
    title: '',
    message: '',
    actions: [],
  });

  const pendingPrintRef = useRef(false);

  const {
    isSupported: isVoiceSupported,
    activeTarget,
    status,
    notifyStatus,
    startFieldDictation,
    startSmartVoiceAdd,
    stopListening,
  } = useSpeechInput({ language, continuous: continuousVoice });

  const totals = useMemo(() => calculateInvoiceTotals(items, discount), [items, discount]);

  // Sync print body class and @page paper size dynamically for A4 vs 80mm receipt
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

  // Insert into first empty row or append a new row
  const insertOrAppendItem = useCallback(
    (itemName, qty = 1, rate = '') => {
      setErrors((prev) => ({ ...prev, items: undefined }));
      setItems((prev) => {
        const emptyIdx = prev.findIndex(
          (row) => String(row.desc || '').trim() === '' && (!row.rate || Number(row.rate) === 0)
        );
        if (emptyIdx !== -1) {
          const updated = [...prev];
          updated[emptyIdx] = {
            ...updated[emptyIdx],
            desc: itemName,
            qty,
            rate: rate === '' ? '' : String(rate),
          };
          return updated;
        }
        return [...prev, createBlankRow(itemName, qty, rate === '' ? '' : String(rate))];
      });
    },
    []
  );

  const handleSelectQuickService = useCallback(
    (service) => {
      insertOrAppendItem(service.name, 1, service.rate);
      notifyStatus(`Added "${service.name}" (₹${service.rate})`, 'success');
    },
    [insertOrAppendItem, notifyStatus]
  );

  const handleAddQuickServicePreset = useCallback(
    ({ name, rate }) => {
      const next = [...services, { id: `svc-${Date.now()}`, name, rate }];
      setServices(next);
      saveServices(next);
      notifyStatus(`Saved new quick-add preset "${name}" (₹${rate})`, 'success');
    },
    [services, notifyStatus]
  );

  const handleSmartVoiceAdd = useCallback(() => {
    startSmartVoiceAdd({
      onParsedItem: (parsed) => {
        insertOrAppendItem(parsed.item, parsed.qty || 1, parsed.price);
      },
    });
  }, [startSmartVoiceAdd, insertOrAppendItem]);

  const handleCustomerChange = useCallback((field, value) => {
    setCustomer((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  }, []);

  const handleItemChange = useCallback((rowId, field, rawValue) => {
    setErrors((prev) => (prev.items ? { ...prev, items: undefined } : prev));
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
    setItems((prev) => {
      const filtered = prev.filter((r) => r.id !== rowId);
      return filtered.length > 0 ? filtered : [createBlankRow()];
    });
  }, []);

  const handleDiscountChange = useCallback((rawValue) => {
    if (rawValue === '') {
      setDiscount('');
      return;
    }
    const num = Number(rawValue);
    if (Number.isNaN(num)) return;
    setDiscount(num < 0 ? '0' : rawValue);
  }, []);

  const persistBills = useCallback(
    (nextBills) => {
      setSavedBills(nextBills);
      const res = saveBillsList(nextBills);
      if (!res.ok) {
        notifyStatus(res.error, 'error');
        return false;
      }
      return true;
    },
    [notifyStatus]
  );

  const buildBillSnapshot = useCallback(
    (validItems, overrideInvoiceNo) => ({
      id: loadedBillId || Date.now(),
      invoiceNo: String(overrideInvoiceNo || invoiceNo).trim(),
      date: billDate,
      custName: customer.custName.trim(),
      vehNo: customer.vehNo.trim() || '-',
      vehModel: customer.vehModel.trim() || '-',
      custPhone: customer.custPhone.trim(),
      discount: totals.appliedDiscount,
      subtotal: totals.subtotal,
      grandTotal: totals.grandTotal.toFixed(2),
      items: validItems.map((i) => ({
        desc: i.desc.trim(),
        qty: roundCurrency(Number(i.qty) || 1),
        rate: roundCurrency(Number(i.rate) || 0),
      })),
      savedAt: new Date().toISOString(),
    }),
    [loadedBillId, invoiceNo, billDate, customer, totals]
  );

  const commitNewBillSave = useCallback(
    (snapshot, { replaceId = null, shouldPrint = false } = {}) => {
      let nextBills;
      if (replaceId !== null) {
        nextBills = savedBills.map((b) =>
          b.id === replaceId ? { ...snapshot, id: replaceId } : b
        );
        setLoadedBillId(replaceId);
      } else {
        const newRecord = { ...snapshot, id: Date.now() };
        nextBills = [newRecord, ...savedBills];
        setLoadedBillId(newRecord.id);

        // Advance nextInvoiceNumber if saved invoice matches current counter
        const expectedCurrent = formatInvoiceNumber(
          settings.invoicePrefix,
          settings.nextInvoiceNumber
        );
        if (snapshot.invoiceNo.toLowerCase() === expectedCurrent.toLowerCase()) {
          const updatedSettings = {
            ...settings,
            nextInvoiceNumber: settings.nextInvoiceNumber + 1,
          };
          setSettings(updatedSettings);
          saveWorkshopSettings(updatedSettings);
        }
      }

      if (persistBills(nextBills)) {
        notifyStatus(
          `Saved Bill ${snapshot.invoiceNo} (${snapshot.custName}) — ₹${formatINR(snapshot.grandTotal)}`,
          'success'
        );
        if (shouldPrint) {
          triggerPrint();
        }
      }
    },
    [savedBills, settings, persistBills, notifyStatus, triggerPrint]
  );

  const attemptSaveBill = useCallback(
    (shouldPrint = false) => {
      pendingPrintRef.current = shouldPrint;
      const validation = validateBillForSave({
        invoiceNo,
        billDate,
        custName: customer.custName,
        custPhone: customer.custPhone,
        vehNo: customer.vehNo,
        items,
      });

      if (!validation.isValid) {
        setErrors(validation.errors);
        const firstErr = Object.values(validation.errors)[0];
        notifyStatus(firstErr || 'Please check highlighted fields before saving.', 'error');
        return;
      }

      setErrors({});
      const snapshot = buildBillSnapshot(validation.activeItems);

      // If editing an already-loaded bill with the same invoice number, update cleanly
      if (loadedBillId !== null) {
        const existingLoaded = savedBills.find((b) => b.id === loadedBillId);
        if (
          existingLoaded &&
          existingLoaded.invoiceNo.toLowerCase() === snapshot.invoiceNo.toLowerCase()
        ) {
          commitNewBillSave(snapshot, { replaceId: loadedBillId, shouldPrint });
          return;
        }
      }

      // Check for accidental duplicate invoice numbers or identical bills
      const duplicate = findDuplicateBill(savedBills, snapshot);
      if (duplicate) {
        const nextInv = formatInvoiceNumber(
          settings.invoicePrefix,
          Math.max(settings.nextInvoiceNumber + 1, settings.nextInvoiceNumber)
        );
        // Ensure nextInv is not already taken
        let candidateCounter = settings.nextInvoiceNumber;
        while (
          savedBills.some(
            (b) =>
              b.invoiceNo.toLowerCase() ===
              formatInvoiceNumber(settings.invoicePrefix, candidateCounter).toLowerCase()
          )
        ) {
          candidateCounter += 1;
        }
        const safeNextInv = formatInvoiceNumber(settings.invoicePrefix, candidateCounter);

        if (duplicate.type === 'invoice_exists') {
          setConfirmState({
            open: true,
            variant: 'warning',
            title: `Bill ${snapshot.invoiceNo} Already Exists`,
            message: `Invoice ${duplicate.existingBill.invoiceNo} for "${duplicate.existingBill.custName}" is already saved. Do you want to update it or save as ${safeNextInv}?`,
            actions: [
              {
                label: 'Update Existing',
                style: 'emerald',
                onClick: () => {
                  setConfirmState((s) => ({ ...s, open: false }));
                  commitNewBillSave(snapshot, {
                    replaceId: duplicate.existingBill.id,
                    shouldPrint,
                  });
                },
              },
              {
                label: `Save as ${safeNextInv}`,
                style: 'primary',
                onClick: () => {
                  setConfirmState((s) => ({ ...s, open: false }));
                  setInvoiceNo(safeNextInv);
                  const nextSettings = { ...settings, nextInvoiceNumber: candidateCounter };
                  setSettings(nextSettings);
                  saveWorkshopSettings(nextSettings);
                  commitNewBillSave(buildBillSnapshot(validation.activeItems, safeNextInv), {
                    shouldPrint,
                  });
                },
              },
              ...(shouldPrint
                ? [
                    {
                      label: 'Print Only',
                      style: 'secondary',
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

        if (duplicate.type === 'identical_content') {
          setConfirmState({
            open: true,
            variant: 'warning',
            title: 'Duplicate Bill Detected',
            message: `An identical bill (${duplicate.existingBill.invoiceNo}) for ${duplicate.existingBill.custName} is already saved. Save another copy anyway?`,
            actions: [
              {
                label: 'Save Copy Anyway',
                style: 'primary',
                onClick: () => {
                  setConfirmState((s) => ({ ...s, open: false }));
                  commitNewBillSave(snapshot, { shouldPrint });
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
      }

      commitNewBillSave(snapshot, { shouldPrint });
    },
    [
      invoiceNo,
      billDate,
      customer,
      items,
      loadedBillId,
      savedBills,
      settings,
      buildBillSnapshot,
      commitNewBillSave,
      notifyStatus,
      triggerPrint,
    ]
  );

  const resetToNewBill = useCallback(() => {
    stopListening(true);
    let targetCounter = settings.nextInvoiceNumber;
    const currentFormatted = formatInvoiceNumber(settings.invoicePrefix, targetCounter);
    if (invoiceNo.toLowerCase() === currentFormatted.toLowerCase() && loadedBillId === null) {
      targetCounter += 1;
    }
    while (
      savedBills.some(
        (b) =>
          b.invoiceNo.toLowerCase() ===
          formatInvoiceNumber(settings.invoicePrefix, targetCounter).toLowerCase()
      )
    ) {
      targetCounter += 1;
    }

    const updatedSettings = { ...settings, nextInvoiceNumber: targetCounter };
    setSettings(updatedSettings);
    saveWorkshopSettings(updatedSettings);

    setInvoiceNo(formatInvoiceNumber(settings.invoicePrefix, targetCounter));
    setBillDate(getTodayDateString());
    setCustomer({ custName: '', vehNo: '', vehModel: '', custPhone: '' });
    setItems(createInitialRows());
    setDiscount('0');
    setErrors({});
    setLoadedBillId(null);
    setConfirmState((s) => ({ ...s, open: false }));
    notifyStatus('New Honda Tech bill ready! Speak or tap to add items.', 'ready');
  }, [stopListening, settings, invoiceNo, loadedBillId, savedBills, notifyStatus]);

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

  const handleLoadBill = useCallback(
    (bill, autoPrint = false) => {
      stopListening(true);
      setInvoiceNo(bill.invoiceNo);
      setBillDate(bill.date || getTodayDateString());
      setCustomer({
        custName: bill.custName === 'Walk-in Customer' ? '' : bill.custName || '',
        vehNo: bill.vehNo === '-' ? '' : bill.vehNo || '',
        vehModel: bill.vehModel === '-' ? '' : bill.vehModel || '',
        custPhone: bill.custPhone || '',
      });
      setDiscount(String(bill.discount ?? 0));
      setItems(
        bill.items && bill.items.length > 0
          ? bill.items.map((it) => createBlankRow(it.desc, it.qty, String(it.rate)))
          : [createBlankRow()]
      );
      setErrors({});
      setLoadedBillId(bill.id);
      setIsHistoryOpen(false);
      notifyStatus(`Loaded bill ${bill.invoiceNo} (${bill.custName})`, 'success');
      if (autoPrint) {
        triggerPrint();
      }
    },
    [stopListening, notifyStatus, triggerPrint]
  );

  const handleDeleteSavedBill = useCallback(
    (billId) => {
      const nextBills = savedBills.filter((b) => b.id !== billId);
      if (persistBills(nextBills)) {
        if (loadedBillId === billId) {
          setLoadedBillId(null);
        }
        notifyStatus('Deleted bill from local history.', 'ready');
      }
    },
    [savedBills, loadedBillId, persistBills, notifyStatus]
  );

  const handleExportBackup = useCallback(() => {
    const payload = {
      app: 'HONDA TECH Billing Software',
      exportedAt: new Date().toISOString(),
      bills: savedBills,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `honda-tech-bills-backup-${getTodayDateString()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    notifyStatus(`Exported ${savedBills.length} saved bills backup JSON.`, 'success');
  }, [savedBills, notifyStatus]);

  const handleImportBackup = useCallback(
    (jsonText) => {
      const imported = parseBillsBackupJSON(jsonText);
      const existingById = new Map(savedBills.map((b) => [String(b.id), b]));
      for (const b of imported) {
        existingById.set(String(b.id), b);
      }
      const merged = Array.from(existingById.values()).sort(
        (a, b) => new Date(b.savedAt || 0).getTime() - new Date(a.savedAt || 0).getTime()
      );
      if (persistBills(merged)) {
        notifyStatus(`Imported and merged ${imported.length} bills into history.`, 'success');
      }
    },
    [savedBills, persistBills, notifyStatus]
  );

  const handleUpdateLogo = useCallback(
    (dataUrl) => {
      const next = { ...settings, customLogoData: dataUrl };
      setSettings(next);
      saveWorkshopSettings(next);
      notifyStatus('Custom HONDA TECH logo image saved!', 'success');
    },
    [settings, notifyStatus]
  );

  const handleSaveWorkshopSettings = useCallback(
    (nextSettings) => {
      setSettings(nextSettings);
      saveWorkshopSettings(nextSettings);
      if (loadedBillId === null) {
        setInvoiceNo(
          formatInvoiceNumber(nextSettings.invoicePrefix, nextSettings.nextInvoiceNumber)
        );
      }
      notifyStatus('Workshop settings saved!', 'success');
    },
    [loadedBillId, notifyStatus]
  );

  const handleSaveWorkshopServices = useCallback(
    (nextServices) => {
      setServices(nextServices);
      saveServices(nextServices);
    },
    []
  );

  return (
    <div className="min-h-screen py-4 sm:py-5 px-3 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        {/* 1. Top Voice Control & Language Bar */}
        <VoiceControlBar
          language={language}
          onLanguageChange={setLanguage}
          continuous={continuousVoice}
          onContinuousChange={setContinuousVoice}
          savedBillsCount={savedBills.length}
          onOpenHistory={() => setIsHistoryOpen(true)}
          onOpenSettings={() => setSettingsModal({ open: true, tab: 'workshop' })}
          onSmartVoiceAdd={handleSmartVoiceAdd}
          activeTarget={activeTarget}
          status={status}
          isVoiceSupported={isVoiceSupported}
        />

        {/* 2. Quick-Add Workshop Services */}
        <QuickAddServices
          services={services}
          onSelectService={handleSelectQuickService}
          onAddService={handleAddQuickServicePreset}
          onOpenSettingsServices={() => setSettingsModal({ open: true, tab: 'services' })}
        />

        {/* 3. Printable A4 Invoice Card */}
        <InvoiceCard
          settings={settings}
          onUpdateLogo={handleUpdateLogo}
          onOpenSettings={() => setSettingsModal({ open: true, tab: 'workshop' })}
          invoiceNo={invoiceNo}
          onInvoiceNoChange={(val) => {
            setInvoiceNo(val);
            if (errors.invoiceNo) setErrors((e) => ({ ...e, invoiceNo: undefined }));
          }}
          billDate={billDate}
          onBillDateChange={(val) => {
            setBillDate(val);
            if (errors.billDate) setErrors((e) => ({ ...e, billDate: undefined }));
          }}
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
          onDictateField={startFieldDictation}
          onSmartVoiceAdd={handleSmartVoiceAdd}
        />

        {/* Dedicated 80mm Thermal Receipt Print Layout */}
        <ReceiptPrintView
          settings={settings}
          invoiceNo={invoiceNo}
          billDate={billDate}
          customer={customer}
          items={items}
          totals={totals}
        />

        {/* 4. Bottom Action Bar */}
        <BottomActionBar
          printFormat={printFormat}
          onPrintFormatChange={setPrintFormat}
          onNewBill={handleOpenNewBillConfirm}
          onSaveBill={() => attemptSaveBill(false)}
          onPrintInvoice={() => attemptSaveBill(true)}
        />
      </div>

      {/* Saved Bills History Modal */}
      <HistoryModal
        isOpen={isHistoryOpen}
        bills={savedBills}
        onClose={() => setIsHistoryOpen(false)}
        onLoadBill={(bill) => handleLoadBill(bill, false)}
        onReprintBill={(bill) => handleLoadBill(bill, true)}
        onDeleteBill={handleDeleteSavedBill}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
      />

      {/* Workshop Settings Modal */}
      <SettingsModal
        isOpen={settingsModal.open}
        initialTab={settingsModal.tab}
        settings={settings}
        services={services}
        onSaveSettings={handleSaveWorkshopSettings}
        onSaveServices={handleSaveWorkshopServices}
        onClose={() => setSettingsModal((s) => ({ ...s, open: false }))}
      />

      {/* Reusable Confirmation / Duplicate Handling Modal */}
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

export default App;
