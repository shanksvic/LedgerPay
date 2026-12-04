import { jsPDF } from 'jspdf';
import { fromSubunits, type CurrencyCode, type InvoiceDTO } from '../types/invoice.ts';

function formatPdfMoney(subunitAmount: number, currency: CurrencyCode): string {
  const major = fromSubunits(subunitAmount);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(major);
  return `${currency} ${formatted}`;
}

export function downloadInvoicePdf(invoice: InvoiceDTO) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;
  const contentWidth = pageWidth - margin * 2;
  let y = 52;

  // Header band: Business Info (left) + Invoice Title & Status (right)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  doc.text(invoice.businessName || 'LedgerPay Merchant', margin, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42);
  doc.text(invoice.status === 'Paid' ? 'RECEIPT' : 'INVOICE', pageWidth - margin, y, {
    align: 'right',
  });

  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(invoice.businessEmail, margin, y);

  doc.setFont('courier', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(invoice.invoiceNumber, pageWidth - margin, y, { align: 'right' });

  y += 14;
  if (invoice.businessAddress) {
    const addrLines = doc.splitTextToSize(invoice.businessAddress, 240);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(addrLines, margin, y);
    y += addrLines.length * 12;
  } else {
    y += 6;
  }

  // Status Stamp if Paid
  if (invoice.status === 'Paid') {
    doc.setDrawColor(5, 150, 105);
    doc.setFillColor(236, 253, 245);
    doc.roundedRect(pageWidth - margin - 86, 76, 86, 24, 3, 3, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(5, 150, 105);
    doc.text('PAID', pageWidth - margin - 43, 92, { align: 'center' });
  }

  y = Math.max(y + 18, 128);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 24;

  // Bill To & Metadata Columns
  const colRightX = margin + contentWidth * 0.56;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('BILL TO', margin, y);
  doc.text('INVOICE DETAILS', colRightX, y);

  y += 15;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(invoice.clientName, margin, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Status: ${invoice.status}`, colRightX, y);

  y += 15;
  doc.text(invoice.clientEmail, margin, y);
  doc.text(`Issue Date: ${invoice.issueDate}`, colRightX, y);

  y += 14;
  if (invoice.clientPhone) {
    doc.text(invoice.clientPhone, margin, y);
  }
  doc.text(`Due Date: ${invoice.dueDate}`, colRightX, y);

  if (invoice.paystackRequestCode) {
    y += 14;
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    doc.text(`Paystack Ref: ${invoice.paystackRequestCode}`, colRightX, y);
  }

  y += 28;

  // Table Header
  doc.setFillColor(248, 250, 252);
  doc.rect(margin, y, contentWidth, 26, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  doc.line(margin, y + 26, pageWidth - margin, y + 26);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('ITEM DESCRIPTION', margin + 10, y + 16);
  doc.text('QTY', margin + contentWidth * 0.58, y + 16, { align: 'right' });
  doc.text('UNIT PRICE', margin + contentWidth * 0.78, y + 16, { align: 'right' });
  doc.text('AMOUNT', pageWidth - margin - 10, y + 16, { align: 'right' });

  y += 26;

  // Line Items
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  for (const item of invoice.lineItems) {
    if (y > 700) {
      doc.addPage();
      y = 50;
    }

    const nameLines = doc.splitTextToSize(item.name, contentWidth * 0.46);
    const rowHeight = Math.max(28, nameLines.length * 13 + 14);

    doc.setTextColor(15, 23, 42);
    doc.text(nameLines, margin + 10, y + 17);

    doc.setFont('courier', 'normal');
    doc.text(String(item.quantity), margin + contentWidth * 0.58, y + 17, { align: 'right' });
    doc.text(
      formatPdfMoney(item.unitPriceSubunit, invoice.currency),
      margin + contentWidth * 0.78,
      y + 17,
      { align: 'right' },
    );
    doc.setFont('courier', 'bold');
    doc.text(
      formatPdfMoney(item.lineTotalSubunit, invoice.currency),
      pageWidth - margin - 10,
      y + 17,
      { align: 'right' },
    );

    doc.setFont('helvetica', 'normal');
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);
    y += rowHeight;
  }

  y += 20;

  // Totals Block (Right-aligned)
  const labelX = margin + contentWidth * 0.56;
  const valX = pageWidth - margin - 10;

  const drawTotalRow = (label: string, value: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 11 : 9.5);
    doc.setTextColor(bold ? 15 : 71, bold ? 23 : 85, bold ? 42 : 105);
    doc.text(label, labelX, y);
    doc.setFont('courier', bold ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(value, valX, y, { align: 'right' });
    y += bold ? 22 : 18;
  };

  drawTotalRow('Subtotal', formatPdfMoney(invoice.subtotalSubunit, invoice.currency));

  if (invoice.discountSubunit > 0) {
    drawTotalRow(
      invoice.discountType === 'percent'
        ? `Discount (${invoice.discountValue}%)`
        : 'Discount',
      `-${formatPdfMoney(invoice.discountSubunit, invoice.currency)}`,
    );
  }

  if (invoice.taxSubunit > 0) {
    drawTotalRow(
      `Tax (${invoice.taxRatePercent}%)`,
      formatPdfMoney(invoice.taxSubunit, invoice.currency),
    );
  }

  doc.setDrawColor(226, 232, 240);
  doc.line(labelX, y - 8, pageWidth - margin, y - 8);
  y += 6;
  drawTotalRow(
    invoice.status === 'Paid' ? 'Total Paid' : 'Total Due',
    formatPdfMoney(invoice.totalSubunit, invoice.currency),
    true,
  );

  // Payment Receipt Info
  if (invoice.status === 'Paid') {
    y += 10;
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.roundedRect(margin, y, contentWidth, 56, 4, 4, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(6, 95, 70);
    doc.text('Payment Receipt Confirmed via Paystack', margin + 14, y + 20);
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    const paidStr = invoice.paidAt
      ? new Date(invoice.paidAt).toLocaleString()
      : 'Confirmed';
    doc.text(
      `Transaction Ref: ${invoice.paystackTransactionRef || invoice.paystackRequestCode || 'Verified'}  |  Paid At: ${paidStr}`,
      margin + 14,
      y + 39,
    );
    y += 72;
  }

  // Notes / Terms
  if (invoice.notes) {
    y += 12;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('NOTES & TERMS', margin, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    const noteLines = doc.splitTextToSize(invoice.notes, contentWidth);
    doc.text(noteLines, margin, y);
  }

  doc.save(`${invoice.invoiceNumber}.pdf`);
}
