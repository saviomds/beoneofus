  const sampleHTML = document.getElementById('items').innerHTML;
  const invoiceStorageKey = 'beoneofus-invoice-state';
  let savedInvoices = [];
  let topClients = [];
  let currentSavedInvoiceId = null;
  let currentInvoiceStatus = 'draft';
  let invoiceConfirmationTrigger = null;
  let pendingInvoiceAction = null;
  const invoiceConfirmation = document.getElementById('invoiceConfirmation');

  function showInvoiceConfirmation({ title, message, confirmLabel, destructive = false, action }) {
    invoiceConfirmationTrigger = document.activeElement;
    pendingInvoiceAction = action;
    document.getElementById('invoiceConfirmationTitle').textContent = title;
    document.getElementById('invoiceConfirmationMessage').textContent = message;
    const confirmButton = document.getElementById('confirmInvoiceActionButton');
    confirmButton.textContent = confirmLabel;
    confirmButton.classList.toggle('danger', destructive);
    invoiceConfirmation.hidden = false;
    document.getElementById('cancelInvoiceActionButton').focus();
  }

  function closeInvoiceConfirmation() {
    invoiceConfirmation.hidden = true;
    pendingInvoiceAction = null;
    if (invoiceConfirmationTrigger?.isConnected) invoiceConfirmationTrigger.focus();
  }

  async function confirmInvoiceAction() {
    const action = pendingInvoiceAction;
    closeInvoiceConfirmation();
    if (action) await action();
  }

  function handleInvoiceConfirmationKeydown(event) {
    if (invoiceConfirmation.hidden) return;
    if (event.key === 'Escape') {
      closeInvoiceConfirmation();
      return;
    }
    if (event.key !== 'Tab') return;

    const buttons = [...invoiceConfirmation.querySelectorAll('button:not(:disabled)')];
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function setStorageStatus(message, state = '') {
    const status = document.getElementById('storageStatus');
    status.textContent = message;
    status.dataset.state = state;
  }

  function localDateString(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function isISODate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }

  function addDays(value, days) {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(year, month - 1, day + days);
    return localDateString(date);
  }

  function saveInvoiceState(state) {
    localStorage.setItem(invoiceStorageKey, JSON.stringify(state));
  }

  function readInvoiceState() {
    const saved = localStorage.getItem(invoiceStorageKey);
    if (saved === null) {
      const today = localDateString(new Date());
      const year = Number(today.slice(0, 4));
      const initialState = {
        year,
        currentSequence: 1,
        nextSequence: 2,
        issueDate: today,
        dueDate: addDays(today, 7)
      };
      saveInvoiceState(initialState);
      return initialState;
    }

    const state = JSON.parse(saved);
    if (!Number.isInteger(state.year) ||
        !Number.isInteger(state.currentSequence) || state.currentSequence < 1 ||
        !Number.isInteger(state.nextSequence) || state.nextSequence <= state.currentSequence ||
        !isISODate(state.issueDate) || !isISODate(state.dueDate)) {
      throw new Error('Saved invoice numbering or dates are invalid.');
    }
    return state;
  }

  function renderInvoiceState(state) {
    document.getElementById('invoiceNumber').textContent =
      `B1-${state.year}-${String(state.currentSequence).padStart(3, '0')}`;
    document.getElementById('issueDate').value = state.issueDate;
    document.getElementById('dueDate').value = state.dueDate;
  }

  function initializeInvoice() {
    try {
      renderInvoiceState(readInvoiceState());
    } catch (error) {
      console.error('Unable to load invoice numbering and dates.', error);
      alert('Unable to load saved invoice numbering and dates. Check browser storage and try again.');
    }
    refreshSavedInvoices();
    document.getElementById('invoiceArchive').addEventListener('change', updateArchiveButtons);
  }

  function updateArchiveButtons() {
    const selected = savedInvoices.find(
      (invoice) => invoice.id === document.getElementById('invoiceArchive').value,
    );
    const hasSelection = Boolean(selected);
    document.getElementById('loadSavedInvoiceButton').disabled = !hasSelection;
    document.getElementById('deleteSavedInvoiceButton').disabled =
      !hasSelection || selected.status === 'paid';
  }

  function setInvoiceWorkflow(invoice = null) {
    currentInvoiceStatus = invoice?.status || 'draft';
    const label = document.getElementById('invoiceState');
    const statusLabels = { draft: 'Draft · not sent', sent: 'Sent to client', paid: 'Paid' };
    label.textContent = statusLabels[currentInvoiceStatus] || 'Draft · not sent';
    label.dataset.state = currentInvoiceStatus;

    const paid = currentInvoiceStatus === 'paid';
    document.getElementById('sendInvoiceButton').disabled = !currentSavedInvoiceId || paid;
    document.getElementById('markPaidButton').disabled = !currentSavedInvoiceId || paid;
    document.getElementById('saveInvoiceButton').disabled = paid;
    document.querySelectorAll('.invoice [data-invoice-field]').forEach((element) => {
      element.contentEditable = String(!paid);
    });
    document.querySelectorAll('.invoice input, .invoice textarea, .invoice select, .invoice button')
      .forEach((element) => {
        element.disabled = paid;
      });
  }

  function renderSavedInvoiceOptions(selectedId = '') {
    const select = document.getElementById('invoiceArchive');
    select.replaceChildren();

    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = savedInvoices.length ? 'Select a saved invoice' : 'No saved invoices';
    select.appendChild(placeholder);

    savedInvoices.forEach((invoice) => {
      const option = document.createElement('option');
      option.value = invoice.id;
      const amount = new Intl.NumberFormat('en-US', {
        minimumFractionDigits: invoice.currency === 'RWF' ? 0 : 2,
        maximumFractionDigits: invoice.currency === 'RWF' ? 0 : 2,
      }).format(Number(invoice.total) || 0);
      const status = invoice.status === 'paid' ? 'Paid' : invoice.status === 'sent' ? 'Sent' : 'Draft';
      option.textContent = `${invoice.invoice_number} · ${invoice.bill_to_name || 'No client'} · ${invoice.currency} ${amount} · ${status}`;
      select.appendChild(option);
    });

    select.value = selectedId;
    updateArchiveButtons();
  }

  async function refreshSavedInvoices(selectedId = '') {
    try {
      const response = await fetch('/api/admin/invoices', { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to load saved invoices.');
      savedInvoices = result.invoices || [];
      topClients = result.topClients || [];
      renderSavedInvoiceOptions(selectedId);
      renderTopClients();
      if (currentSavedInvoiceId) {
        const current = savedInvoices.find((invoice) => invoice.id === currentSavedInvoiceId);
        if (current) setInvoiceWorkflow(current);
      }
      setStorageStatus(`Connected to Supabase · ${savedInvoices.length} saved invoice${savedInvoices.length === 1 ? '' : 's'}.`, 'success');
      return true;
    } catch (error) {
      console.error('Unable to load saved invoices.', error);
      document.getElementById('invoiceArchive').replaceChildren(
        new Option('Unable to load saved invoices', ''),
      );
      updateArchiveButtons();
      document.getElementById('topClientsList').textContent = 'Unable to load top clients.';
      setStorageStatus(error.message || 'Unable to load saved invoices from Supabase.', 'error');
      return false;
    }
  }

  function renderTopClients() {
    const container = document.getElementById('topClientsList');
    container.className = 'top-clients-list';
    container.replaceChildren();
    if (!topClients.length) {
      container.textContent = 'No paid invoices with client email addresses yet.';
      return;
    }

    const byCurrency = new Map();
    topClients.forEach((client) => {
      if (!byCurrency.has(client.currency)) byCurrency.set(client.currency, []);
      byCurrency.get(client.currency).push(client);
    });

    [...byCurrency.entries()].sort(([currencyA], [currencyB]) =>
      currencyA.localeCompare(currencyB),
    ).forEach(([currency, clients]) => {
      const group = document.createElement('section');
      group.className = 'top-client-currency';
      const heading = document.createElement('h3');
      heading.textContent = currency;
      group.appendChild(heading);

      clients
        .sort((clientA, clientB) => Number(clientB.total_paid) - Number(clientA.total_paid))
        .slice(0, 10)
        .forEach((client, index) => {
          const row = document.createElement('div');
          row.className = 'top-client-row';
          const details = document.createElement('div');
          const name = document.createElement('strong');
          name.textContent = `${index + 1}. ${client.client_name || client.client_email}`;
          const meta = document.createElement('div');
          meta.className = 'top-client-meta';
          meta.textContent = `${client.client_email} · ${client.paid_invoice_count} paid invoice${client.paid_invoice_count === 1 ? '' : 's'}`;
          details.append(name, meta);

          const total = document.createElement('div');
          total.className = 'top-client-total';
          const decimals = currency === 'RWF' ? 0 : 2;
          total.textContent = `${currency} ${Number(client.total_paid || 0).toLocaleString('en-US', {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
          })}`;
          row.append(details, total);
          group.appendChild(row);
        });
      container.appendChild(group);
    });
  }

  function collectInvoiceData() {
    const text = {};
    document.querySelectorAll('[data-invoice-field]').forEach((element) => {
      text[element.dataset.invoiceField] = element.innerText;
    });

    return {
      text,
      items: [...document.querySelectorAll('.item-row')].map((row) => ({
        name: row.querySelector('.item-name').value,
        description: row.querySelector('.item-desc').value,
        price: Number(row.querySelector('.price-input').value),
        quantity: Number(row.querySelector('.qty-input').value),
      })),
      currency: document.getElementById('currency').value,
      billToEmail: document.getElementById('billToEmail').value.trim(),
      issueDate: document.getElementById('issueDate').value,
      dueDate: document.getElementById('dueDate').value,
      taxRate: Number(document.getElementById('taxRate').value),
      discountRate: Number(document.getElementById('discountRate').value),
    };
  }

  async function saveInvoice() {
    setStorageStatus('Saving invoice…');
    try {
      const response = await fetch('/api/admin/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: currentSavedInvoiceId, data: collectInvoiceData() }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to save invoice.');

      currentSavedInvoiceId = result.invoice.id;
      currentInvoiceStatus = result.invoice.status || 'draft';
      document.getElementById('invoiceNumber').textContent = result.invoice.invoice_number;
      setInvoiceWorkflow(result.invoice);
      const archiveRefreshed = await refreshSavedInvoices(currentSavedInvoiceId);
      setStorageStatus(
        archiveRefreshed
          ? `Saved ${result.invoice.invoice_number} to Supabase.`
          : `Saved ${result.invoice.invoice_number}, but the archive list could not be refreshed.`,
        archiveRefreshed ? 'success' : 'error',
      );
      return result.invoice;
    } catch (error) {
      console.error('Unable to save invoice.', error);
      setStorageStatus(error.message || 'Unable to save invoice to Supabase.', 'error');
      return null;
    }
  }

  async function sendInvoice() {
    if (currentInvoiceStatus === 'paid') return;
    const emailInput = document.getElementById('billToEmail');
    emailInput.value = emailInput.value.trim();
    if (!emailInput.value || !emailInput.checkValidity()) {
      setStorageStatus('Enter a client email address before sending the invoice.', 'error');
      emailInput.focus();
      return;
    }
    const invoice = await saveInvoice();
    if (!invoice) return;

    showInvoiceConfirmation({
      title: `Email ${invoice.invoice_number} to the client?`,
      message: 'The saved invoice will be emailed to the client. Every administrator will also receive an email notification.',
      confirmLabel: 'Send invoice',
      action: () => sendSavedInvoiceEmail(invoice.id),
    });
  }

  async function sendSavedInvoiceEmail(invoiceId) {
    const invoice = await saveInvoice();
    if (!invoice) return;
    setStorageStatus(`Sending ${invoice.invoice_number}…`);
    try {
      const response = await fetch('/api/admin/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', id: invoiceId }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const noticeFailures = result.adminEmailFailures
          ? ` ${result.adminEmailFailures} admin notification(s) also failed.`
          : '';
        throw new Error(`${result.error || 'Unable to send invoice.'}${noticeFailures}`);
      }

      setInvoiceWorkflow(result.invoice);
      const archiveRefreshed = await refreshSavedInvoices(invoiceId);
      const failures = result.adminEmailFailures || 0;
      setStorageStatus(
        [
          failures
            ? `Invoice emailed to the client, but ${failures} admin notification(s) failed.`
            : `Invoice emailed to the client; ${result.adminEmailsSent} administrator(s) notified.`,
          archiveRefreshed ? '' : 'The invoice archive could not be refreshed.',
        ].filter(Boolean).join(' '),
        failures || !archiveRefreshed ? 'error' : 'success',
      );
    } catch (error) {
      console.error('Unable to send invoice email.', error);
      setStorageStatus(error.message || 'Unable to send invoice email.', 'error');
    }
  }

  async function markInvoicePaid() {
    if (!currentSavedInvoiceId || currentInvoiceStatus === 'paid') return;
    const invoice = await saveInvoice();
    if (!invoice) return;

    showInvoiceConfirmation({
      title: `Record ${invoice.invoice_number} as paid?`,
      message: 'This records the payment permanently and locks the invoice from edits or deletion. A client receipt and administrator notifications will be emailed when email is configured.',
      confirmLabel: 'Record payment',
      action: () => saveInvoicePayment(invoice.id, invoice.invoice_number),
    });
  }

  async function saveInvoicePayment(invoiceId, invoiceNumber) {
    const latestInvoice = await saveInvoice();
    if (!latestInvoice) return;
    setStorageStatus(`Recording payment for ${invoiceNumber}…`);
    try {
      const response = await fetch('/api/admin/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'mark_paid',
          id: invoiceId,
          paymentReference: document.getElementById('paymentReference').value.trim(),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to record payment.');

      setInvoiceWorkflow(result.invoice);
      const archiveRefreshed = await refreshSavedInvoices(invoiceId);
      const warnings = [
        ...(result.warnings || []),
        ...(archiveRefreshed ? [] : ['The invoice archive could not be refreshed.']),
      ];
      setStorageStatus(
        warnings.length
          ? `Payment recorded. ${warnings.join(' ')}`
          : `Payment recorded for ${invoiceNumber}; client receipt and admin notifications sent.`,
        warnings.length ? 'error' : 'success',
      );
    } catch (error) {
      console.error('Unable to record invoice payment.', error);
      setStorageStatus(error.message || 'Unable to record invoice payment.', 'error');
    }
  }

  function createItemRow(item = {}) {
    const row = document.createElement('tr');
    row.className = 'item-row';
    row.innerHTML = `
      <td><input class="item-name" aria-label="Item name"><textarea class="item-desc" aria-label="Item description" placeholder="Add a short description"></textarea></td>
      <td><input class="num-input price-input" type="number" min="0" step="0.01" aria-label="Unit price"></td>
      <td><input class="num-input qty-input" type="number" min="0" step="1" aria-label="Quantity"></td>
      <td class="amount">RWF 0</td>
      <td class="remove-cell"><button class="remove-item" type="button" onclick="removeItem(this)" aria-label="Remove item">×</button></td>`;
    row.querySelector('.item-name').value = item.name ?? 'New service or item';
    row.querySelector('.item-desc').value = item.description ?? '';
    row.querySelector('.price-input').value = item.price ?? 0;
    row.querySelector('.qty-input').value = item.quantity ?? 1;
    row.querySelector('.price-input').addEventListener('input', updateTotals);
    row.querySelector('.qty-input').addEventListener('input', updateTotals);
    return row;
  }

  function loadSavedInvoice() {
    const invoice = savedInvoices.find((saved) => saved.id === document.getElementById('invoiceArchive').value);
    if (!invoice) return;

    const { data } = invoice;
    currentSavedInvoiceId = invoice.id;
    document.getElementById('invoiceNumber').textContent = invoice.invoice_number;
    document.getElementById('billToEmail').value = data.billToEmail || invoice.bill_to_email || '';
    document.getElementById('issueDate').value = invoice.issue_date;
    document.getElementById('dueDate').value = invoice.due_date;
    document.getElementById('currency').value = data.currency;
    document.getElementById('taxRate').value = data.taxRate;
    document.getElementById('discountRate').value = data.discountRate;
    Object.entries(data.text).forEach(([field, value]) => {
      const element = document.querySelector(`[data-invoice-field="${field}"]`);
      if (element) element.textContent = value;
    });
    document.getElementById('items').replaceChildren(...data.items.map(createItemRow));
    document.getElementById('paymentReference').value = invoice.payment_reference || '';
    setInvoiceWorkflow(invoice);
    updateTotals();
    setStorageStatus(`Loaded ${invoice.invoice_number} from Supabase.`, 'success');
  }

  async function deleteSavedInvoice() {
    const invoiceId = document.getElementById('invoiceArchive').value;
    const invoice = savedInvoices.find((saved) => saved.id === invoiceId);
    if (!invoice) return;
    if (invoice.status === 'paid') {
      setStorageStatus('Paid invoices are retained as payment records and cannot be deleted.', 'error');
      return;
    }

    showInvoiceConfirmation({
      title: `Delete ${invoice.invoice_number}?`,
      message: 'This permanently deletes the saved invoice from Supabase and cannot be undone. Resetting the editor does not delete saved invoices.',
      confirmLabel: 'Delete invoice',
      destructive: true,
      action: () => deleteInvoiceRecord(invoice),
    });
  }

  async function deleteInvoiceRecord(invoice) {
    setStorageStatus(`Deleting ${invoice.invoice_number}…`);
    try {
      const response = await fetch('/api/admin/invoices', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: invoice.id }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Unable to delete saved invoice.');

      if (currentSavedInvoiceId === invoice.id) currentSavedInvoiceId = null;
      const archiveRefreshed = await refreshSavedInvoices();
      setStorageStatus(
        archiveRefreshed
          ? `Deleted ${invoice.invoice_number} from Supabase.`
          : `Deleted ${invoice.invoice_number}, but the archive list could not be refreshed.`,
        archiveRefreshed ? 'success' : 'error',
      );
    } catch (error) {
      console.error('Unable to delete saved invoice.', error);
      setStorageStatus(error.message || 'Unable to delete saved invoice.', 'error');
    }
  }

  function updateIssueDate() {
    const issueDate = document.getElementById('issueDate').value;
    if (!isISODate(issueDate)) return;
    const dueDate = addDays(issueDate, 7);
    document.getElementById('dueDate').value = dueDate;
    saveInvoiceDates();
  }

  function saveInvoiceDates() {
    try {
      const state = readInvoiceState();
      const issueDate = document.getElementById('issueDate').value;
      const dueDate = document.getElementById('dueDate').value;
      if (!isISODate(issueDate) || !isISODate(dueDate)) return;
      saveInvoiceState({ ...state, issueDate, dueDate });
    } catch (error) {
      console.error('Unable to save invoice dates.', error);
      alert('Unable to save invoice dates. Check browser storage and try again.');
    }
  }

  function newInvoice() {
    showInvoiceConfirmation({
      title: 'Start a new invoice?',
      message: 'This clears the current client, line items, and totals. Saved invoices remain in Supabase. Save the current invoice first if you need to keep these edits.',
      confirmLabel: 'New invoice',
      action: createNewInvoice,
    });
  }

  function createNewInvoice() {
    try {
      const today = localDateString(new Date());
      const year = Number(today.slice(0, 4));
      const previousState = readInvoiceState();
      const currentSequence = previousState.year === year ? previousState.nextSequence : 1;
      const state = {
        year,
        currentSequence,
        nextSequence: currentSequence + 1,
        issueDate: today,
        dueDate: addDays(today, 7)
      };
      saveInvoiceState(state);
      renderInvoiceState(state);
      currentSavedInvoiceId = null;
      document.getElementById('invoiceArchive').value = '';
      updateArchiveButtons();

      document.getElementById('items').innerHTML = sampleHTML;
      document.getElementById('taxRate').value = 0;
      document.getElementById('discountRate').value = 0;
      document.getElementById('currency').value = 'RWF';
      document.getElementById('billToName').textContent = 'Client / Applicant Name';
      document.getElementById('billToEmail').value = '';
      document.getElementById('billToDetails').innerHTML = 'Client address<br>Email address<br>Phone number';
      document.getElementById('paymentReference').value = '';
      setInvoiceWorkflow();
      updateTotals();
    } catch (error) {
      console.error('Unable to create a new invoice.', error);
      alert('Unable to create a new invoice. Check browser storage and try again.');
    }
  }

  function money(value) {
    const currency = document.getElementById('currency').value;
    const decimals = currency === 'RWF' ? 0 : 2;
    return currency + ' ' + Number(value || 0).toLocaleString('en-US', {
      minimumFractionDigits: decimals, maximumFractionDigits: decimals
    });
  }

  function updateTotals() {
    const rows = [...document.querySelectorAll('.item-row')];
    let subtotal = 0;
    rows.forEach(row => {
      const price = Math.max(0, Number(row.querySelector('.price-input').value) || 0);
      const qty = Math.max(0, Number(row.querySelector('.qty-input').value) || 0);
      const amount = price * qty;
      subtotal += amount;
      row.querySelector('.amount').textContent = money(amount);
    });

    const taxRate = Math.max(0, Number(document.getElementById('taxRate').value) || 0);
    const discountRate = Math.max(0, Number(document.getElementById('discountRate').value) || 0);
    const discount = subtotal * Math.min(discountRate, 100) / 100;
    const taxable = Math.max(0, subtotal - discount);
    const tax = taxable * Math.min(taxRate, 100) / 100;
    document.getElementById('subtotal').textContent = money(subtotal);
    document.getElementById('discountAmount').textContent = '− ' + money(discount);
    document.getElementById('taxAmount').textContent = money(tax);
    document.getElementById('grandTotal').textContent = money(taxable + tax);
  }

  function addItem() {
    const row = createItemRow();
    document.getElementById('items').appendChild(row);
    updateTotals();
    row.querySelector('.item-name').focus();
  }

  function removeItem(button) {
    const rows = document.querySelectorAll('.item-row');
    if (rows.length <= 1) {
      alert('Keep at least one invoice line item.');
      return;
    }
    button.closest('.item-row').remove();
    updateTotals();
  }

  function resetInvoice() {
    showInvoiceConfirmation({
      title: 'Reset invoice editor?',
      message: 'This resets the line items and calculations to the sample values. Saved invoices in Supabase will not be deleted.',
      confirmLabel: 'Reset editor',
      action: confirmResetInvoice,
    });
  }

  function confirmResetInvoice() {
    currentSavedInvoiceId = null;
    setInvoiceWorkflow();
    document.getElementById('invoiceArchive').value = '';
    updateArchiveButtons();
    document.getElementById('items').innerHTML = sampleHTML;
    document.getElementById('taxRate').value = 0;
    document.getElementById('discountRate').value = 0;
    document.getElementById('currency').value = 'RWF';
    document.getElementById('paymentReference').value = '';
    updateTotals();
    setStorageStatus('Editor reset. Saved invoices in Supabase were kept.');
  }

  document.getElementById('cancelInvoiceActionButton').addEventListener('click', closeInvoiceConfirmation);
  document.getElementById('confirmInvoiceActionButton').addEventListener('click', confirmInvoiceAction);
  document.addEventListener('keydown', handleInvoiceConfirmationKeydown);

  initializeInvoice();
  updateTotals();