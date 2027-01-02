const db = require('../models');
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const { Op } = require('sequelize');
const logger = require('../utils/logger');
const { formatIDR } = require('../utils/whatsapp');

const Invoice = db.Invoice;
const Order = db.Order;
const Product = db.Product;
const User = db.User;
const PublicOrder = db.PublicOrder;
const invoiceStatuses = ['unpaid', 'partial', 'paid', 'refunded'];

const getOrderContext = async (orderIdentifier) => {
  const identifier = String(orderIdentifier);
  if (/^HB-\d{6}-\d{4}$/.test(identifier)) {
    const order = await PublicOrder.findOne({ where: { order_number: identifier } });
    if (!order) throw new Error('Order tidak ditemukan');
    const items = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
    return {
      order,
      isPublic: true,
      invoiceWhere: { public_order_id: order.id },
      orderNumber: order.order_number,
      customerName: order.customer_name,
      customerEmail: '',
      customerPhone: order.customer_phone || '',
      customerAddress: order.delivery_address || '',
      deliveryDate: order.delivery_date,
      deliverySlot: order.delivery_slot,
      total: Number(order.total_price),
      paid: Number(order.paid_amount || 0),
      status: invoiceStatuses.includes(order.payment_status) ? order.payment_status : 'unpaid',
      items: Array.isArray(items) ? items.map((item) => {
        const quantity = Number(item.qty || item.quantity || 1);
        const unitPrice = Number(item.price || item.unit_price || 0);
        const variants = item.variants && typeof item.variants === 'object'
          ? Object.entries(item.variants).map(([name, value]) => `${name}: ${value}`).join(', ')
          : '';
        return {
          name: item.name || item.product_name || 'Produk',
          detail: variants,
          quantity,
          unitPrice,
          subtotal: Number(item.subtotal || unitPrice * quantity),
        };
      }) : [],
    };
  }

  if (!/^\d+$/.test(identifier) || Number(identifier) <= 0) throw new Error('Order tidak ditemukan');
  const order = await Order.findByPk(Number(identifier), {
    include: [
      { model: Product, as: 'product' },
      { model: User, as: 'customer', attributes: ['id', 'name', 'email', 'phone'] },
    ],
  });

  if (!order) {
    throw new Error('Order tidak ditemukan');
  }

  const total = Number(order.total_price);
  const status = order.payment_status === 'paid' ? 'paid' : 'unpaid';
  const unitPrice = order.order_type === 'reseller' && order.reseller_price
    ? Number(order.reseller_price)
    : total / Number(order.quantity || 1);
  return {
    order,
    isPublic: false,
    invoiceWhere: { order_id: order.id },
    orderNumber: order.order_code,
    customerName: order.order_type === 'reseller' ? order.client_name : order.customer?.name,
    customerEmail: order.order_type === 'reseller' ? '' : order.customer?.email,
    customerPhone: order.order_type === 'reseller' ? order.client_phone : order.customer?.phone,
    customerAddress: order.order_type === 'reseller' ? order.client_address : '',
    deliveryDate: null,
    deliverySlot: null,
    total,
    paid: status === 'paid' ? total : 0,
    status,
    items: [{
      name: order.product?.name || 'Produk',
      detail: '',
      quantity: Number(order.quantity || 1),
      unitPrice,
      subtotal: total,
    }],
  };
};

const statusLabels = {
  unpaid: 'BELUM LUNAS',
  partial: 'DP DITERIMA · BELUM LUNAS',
  paid: 'LUNAS',
  refunded: 'DANA DIKEMBALIKAN',
};

const dateLabel = (date) => new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
}).format(date);

const renderInvoicePdf = async (context, invoice, filePath) => {
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  try {
    await new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 48 });
      const stream = fs.createWriteStream(temporaryPath);
      let settled = false;
      const fail = (error) => {
        if (!settled) {
          settled = true;
          reject(error);
        }
      };
      doc.on('error', fail);
      stream.on('error', fail);
      stream.on('finish', () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      });
      doc.pipe(stream);

      const pageWidth = doc.page.width;
      const margin = 48;
      const contentWidth = pageWidth - margin * 2;
      const invoiceTitle = context.status === 'paid' ? 'BUKTI PEMBAYARAN' : 'TAGIHAN PESANAN';
      doc.rect(0, 0, pageWidth, 154).fill('#181818');
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(21).text('HAPPY BOUQUET', margin, 36);
      doc.fillColor('#E6C45A').font('Helvetica-Bold').fontSize(10).text(invoiceTitle, margin, 68);
      doc.fillColor('#E7E3D8').font('Helvetica').fontSize(8.5)
        .text('Kp Cibeber 4, Cibeber II, Leuwiliang, Bogor, Jawa Barat 16640', margin, 94)
        .text('+62 851-5057-3089  ·  sales@happybouquet.web.id', margin, 109);
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(9).text(invoice.invoice_number, pageWidth - 205, 38, {
        width: 157,
        align: 'right',
      });
      doc.fillColor('#E7E3D8').font('Helvetica').fontSize(9).text(`Terbit ${dateLabel(invoice.issued_at)}`, pageWidth - 205, 56, {
        width: 157,
        align: 'right',
      });
      const statusColor = context.status === 'paid' ? '#1E6B4B'
        : context.status === 'refunded' ? '#9E2A2B' : '#85600E';
      doc.roundedRect(pageWidth - 205, 80, 157, 26, 6).fill(statusColor);
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8).text(statusLabels[context.status], pageWidth - 198, 89, {
        width: 143,
        align: 'center',
      });

      let y = 177;
      doc.fillColor('#1A1916').font('Helvetica-Bold').fontSize(10).text('DITAGIHKAN KEPADA', margin, y);
      doc.fillColor('#1A1916').font('Helvetica-Bold').fontSize(12).text(context.customerName || 'Pelanggan', margin, y + 20);
      doc.fillColor('#57534B').font('Helvetica').fontSize(9);
      let customerY = y + 39;
      for (const value of [context.customerEmail, context.customerPhone, context.customerAddress]) {
        if (value) {
          doc.text(String(value), margin, customerY, { width: contentWidth * 0.6 });
          customerY = doc.y + 2;
        }
      }

      const orderInfoX = pageWidth - 230;
      doc.fillColor('#57534B').font('Helvetica').fontSize(9)
        .text('Nomor pesanan', orderInfoX, y)
        .text('Tanggal pesanan', orderInfoX, y + 33);
      doc.fillColor('#1A1916').font('Helvetica-Bold').fontSize(9)
        .text(context.orderNumber, orderInfoX, y + 13, { width: 180 })
        .text(dateLabel(context.order.createdAt || context.order.created_at || invoice.issued_at), orderInfoX, y + 46);
      if (context.deliveryDate) {
        doc.fillColor('#57534B').font('Helvetica').text('Jadwal pengiriman', orderInfoX, y + 66);
        doc.fillColor('#1A1916').font('Helvetica-Bold')
          .text(`${context.deliveryDate}${context.deliverySlot ? ` · ${context.deliverySlot} WIB` : ''}`, orderInfoX, y + 79, { width: 180 });
      }

      let tableY = Math.max(customerY + 16, y + 101);
      const drawTableHeader = (top) => {
        doc.rect(margin, top, contentWidth, 26).fill('#F3EFE6');
        doc.fillColor('#57534B').font('Helvetica-Bold').fontSize(8)
          .text('PRODUK', margin + 9, top + 9, { width: 228 })
          .text('QTY', margin + 244, top + 9, { width: 35, align: 'right' })
          .text('HARGA', margin + 286, top + 9, { width: 92, align: 'right' })
          .text('SUBTOTAL', margin + 384, top + 9, { width: contentWidth - 393, align: 'right' });
      };
      drawTableHeader(tableY);
      tableY += 26;

      const lineItems = context.items.length ? context.items : [{
        name: 'Pesanan',
        detail: '',
        quantity: 1,
        unitPrice: context.total,
        subtotal: context.total,
      }];
      for (const item of lineItems) {
        const label = [item.name, item.detail].filter(Boolean).join('\n');
        const itemHeight = Math.max(34, doc.heightOfString(label, { width: 220, fontSize: 9 }) + 16);
        if (tableY + itemHeight > doc.page.height - 155) {
          doc.addPage();
          tableY = 58;
          drawTableHeader(tableY);
          tableY += 26;
        }
        doc.fillColor('#1A1916').font('Helvetica').fontSize(9)
          .text(label, margin + 9, tableY + 8, { width: 220 });
        doc.text(String(item.quantity), margin + 244, tableY + 8, { width: 35, align: 'right' });
        doc.text(`Rp ${formatIDR(item.unitPrice)}`, margin + 286, tableY + 8, { width: 92, align: 'right' });
        doc.text(`Rp ${formatIDR(item.subtotal)}`, margin + 384, tableY + 8, {
          width: contentWidth - 393,
          align: 'right',
        });
        doc.moveTo(margin, tableY + itemHeight).lineTo(pageWidth - margin, tableY + itemHeight)
          .strokeColor('#E5DFD3').lineWidth(0.6).stroke();
        tableY += itemHeight;
      }

      if (tableY + 255 > doc.page.height - 40) {
        doc.addPage();
        tableY = 60;
      } else {
        tableY += 18;
      }
      const summaryX = pageWidth - margin - 215;
      const outstanding = Math.max(0, context.total - context.paid);
      const summary = [
        ...(context.isPublic ? [
          ['Subtotal barang',Number(context.order.subtotal_price)],
          ['Ongkir',Number(context.order.shipping_cost)],
          ['Potongan promo',-Number(context.order.commerce?.promo?.discount || 0) || 0],
        ] : []),
        ['Total pesanan', context.total],
        ['Sudah dibayar', context.paid],
        ...(context.status === 'refunded' ? [
          ['Dana dikembalikan',(context.order.commerce?.payments || [])
            .filter(payment => payment.type === 'refund')
            .reduce((sum, payment) => sum + Number(payment.amount || 0), 0)],
        ] : []),
        ['Sisa pembayaran', context.order.status === 'cancelled' ? 0 : outstanding],
      ];
      summary.forEach(([label, amount], index) => {
        const lineY = tableY + index * 23;
        doc.fillColor(index === summary.length - 1 ? '#1A1916' : '#57534B')
          .font(index === summary.length - 1 ? 'Helvetica-Bold' : 'Helvetica').fontSize(index === summary.length - 1 ? 10 : 9)
          .text(label, summaryX, lineY, { width: 112 });
        doc.fillColor('#1A1916').font('Helvetica-Bold').fontSize(index === summary.length - 1 ? 10 : 9)
          .text(`Rp ${formatIDR(amount)}`, summaryX + 115, lineY, { width: 100, align: 'right' });
      });

      const footerY = Math.min(doc.page.height - 52, tableY + summary.length * 23 + 25);
      doc.moveTo(margin, footerY - 12).lineTo(pageWidth - margin, footerY - 12)
        .strokeColor('#D4AF37').lineWidth(1).stroke();
      doc.fillColor('#57534B').font('Helvetica').fontSize(8)
        .text('Terima kasih telah mempercayakan momen istimewa Anda kepada Happy Bouquet.', margin, footerY, {
          width: contentWidth,
          align: 'center',
        })
        .text('Dokumen ini merupakan invoice/bukti pembayaran dan bukan Faktur Pajak.', margin, footerY + 14, {
          width: contentWidth,
          align: 'center',
        });
      doc.end();
    });
    await fs.promises.rename(temporaryPath, filePath);
  } catch (error) {
    try {
      await fs.promises.unlink(temporaryPath);
    } catch (cleanupError) {
      if (cleanupError.code !== 'ENOENT') logger.warn('Gagal membersihkan PDF invoice sementara', { error: cleanupError });
    }
    throw error;
  }
};

// Nomor web stabil walau panel belum membuat PDF. Hormati nomor terbitan lama.
function publicInvoiceReference(order, invoice) {
  return {
    invoice_number: invoice?.invoice_number || 'INV-' + order.order_number,
    issued_at: invoice?.issued_at || order.createdAt,
  };
}

async function getPublicInvoiceReference(order) {
  const invoice = await Invoice.findOne({
    where: { public_order_id: order.id }, attributes: ['invoice_number', 'issued_at'],
  });
  return publicInvoiceReference(order, invoice);
}

const createInvoice = async (orderIdentifier) => {
  const context = await getOrderContext(orderIdentifier);
  const existingInvoice = await Invoice.findOne({ where: context.invoiceWhere });
  const now = new Date();
  const reference = context.isPublic ? publicInvoiceReference(context.order, existingInvoice) : existingInvoice;
  const issuedAt = reference?.issued_at || now;
  let invoiceNumber = reference?.invoice_number;

  if (!invoiceNumber) {
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const prefix = `INV-${year}-${month}-`;
    const count = await Invoice.count({
      where: { invoice_number: { [Op.like]: `${prefix}%` } },
    });
    invoiceNumber = `${prefix}${String(count + 1).padStart(4, '0')}`;
  }

  const filename = `${invoiceNumber.replace(/-/g, '_')}.pdf`;
  const relativePath = `storage/invoices/${filename}`;
  const absolutePath = path.join(__dirname, '../../storage/invoices', filename);
  const totalChanged = !existingInvoice || Number(existingInvoice.total_amount) !== context.total;
  const statusChanged = !existingInvoice || existingInvoice.payment_status !== context.status;
  const fileMissing = !fs.existsSync(absolutePath);
  const orderChanged = context.isPublic && !fileMissing && +new Date(context.order.updatedAt) > fs.statSync(absolutePath).mtimeMs;

  if (totalChanged || statusChanged || fileMissing || orderChanged) {
    await renderInvoicePdf(context, {
      invoice_number: invoiceNumber,
      issued_at: issuedAt,
    }, absolutePath);
  }

  const values = {
    invoice_number: invoiceNumber,
    order_id: context.isPublic ? null : context.order.id,
    public_order_id: context.isPublic ? context.order.id : null,
    payment_status: context.status,
    total_amount: context.total,
    pdf_file_path: relativePath,
    issued_at: issuedAt,
  };
  const invoice = existingInvoice
    ? await existingInvoice.update(values)
    : await Invoice.create(values);

  logger.info('Invoice diperbarui', {
    invoiceId: invoice.id,
    invoiceNumber,
    paymentStatus: context.status,
  });
  return invoice;
};

const getInvoiceById = async (id) => {
  return await Invoice.findByPk(id);
};

const getInvoiceByOrderId = createInvoice;

module.exports = {
  createInvoice,
  getPublicInvoiceReference,
  getInvoiceById,
  getInvoiceByOrderId,
};
