const crypto = require('crypto');
const db = require('../src/models');
const publicOrderService = require('../src/services/publicOrderService');
const orderService = require('../src/services/orderService');

describe('Detail pembayaran pesanan publik', () => {
  afterEach(() => jest.restoreAllMocks());

  it('menjumlahkan semua refund tanpa menghitung transaksi pembayaran sebagai refund', async () => {
    const details = await publicOrderService.paymentDetails({
      status: 'cancelled',
      payment_status: 'refunded',
      payment_method_id: 'manual',
      payment_method_name: 'Manual',
      commerce: {
        payment_kind: 'manual',
        payments: [
          { type: 'refund', amount: 12000 },
          { type: 'dp', amount: 100000 },
          { type: 'refund', amount: '8000' },
        ],
      },
      amount_due_now: 0,
      remaining_amount: 0,
      subtotal_price: 120000,
    });

    expect(details.refund_amount).toBe(20000);
  });

  it('tidak mengganti rekening order lama tanpa fingerprint rekening yang disimpan', async () => {
    const row = { bank_name: 'Bank Uji', account_number: '00123456', account_holder: 'Toko Uji' };
    const id = crypto.createHash('sha256')
      .update(JSON.stringify({ account_holder: row.account_holder, account_number: row.account_number, bank_name: row.bank_name }))
      .digest('hex');
    jest.spyOn(db.StoreSetting, 'findOne').mockResolvedValue({
      value: JSON.stringify([row]),
    });
    const order = {
      status: 'pending_payment',
      payment_status: 'unpaid',
      payment_method_id: 'transfer',
      payment_method_name: 'Transfer',
      channel: 'Web',
      amount_due_now: 50000,
      remaining_amount: 50000,
      subtotal_price: 100000,
      notes: 'Preferensi metode: Bank Uji',
      commerce: { payment_kind: 'transfer' },
    };

    expect((await publicOrderService.paymentDetails(order)).bank_account).toBeUndefined();
    expect((await publicOrderService.paymentDetails({
      ...order,
      commerce: { ...order.commerce, bank_id: id },
    })).bank_account).toMatchObject(row);
  });

  it('menyertakan timestamp server dan jumlah kumulatif refund pada detail admin', async () => {
    const updatedAt = new Date('2027-01-02T10:00:00.000Z');
    jest.spyOn(db.PublicOrder, 'findOne').mockResolvedValue({
      order_number: 'HB-270102-1234',
      status: 'cancelled',
      payment_status: 'refunded',
      items: [],
      createdAt: new Date('2027-01-02T08:00:00.000Z'),
      updatedAt,
      commerce: {
        payments: [
          { type: 'refund', amount: 12000 },
          { type: 'dp', amount: 100000 },
          { type: 'refund', amount: '8000' },
          { type: 'refund', amount: 'not-a-number' },
        ],
      },
    });

    const detail = await orderService.getOrderById('HB-270102-1234');

    expect(detail.updatedAt).toBe(updatedAt);
    expect(detail.refund_amount).toBe(20000);
  });
});
