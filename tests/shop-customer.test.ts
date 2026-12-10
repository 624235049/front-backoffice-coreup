import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ prefill: vi.fn(), contact: vi.fn() }));
vi.mock('@/features/accounting/api', () => ({ fetchContactPrefill: h.prefill, fetchContact: h.contact }));

import { fetchShopCustomer } from '@/features/accounting/lib/shop-customer';

const shop = {
  tenantId: 't1',
  name: 'Softfit Co',
  address: '1 Rd',
  email: 'o@x.co',
  phone: '081',
  existingContactId: null,
};

describe('fetchShopCustomer', () => {
  it('without a contact it fills from the shop record, head office branch', async () => {
    h.prefill.mockResolvedValue(shop);
    expect(await fetchShopCustomer('t1')).toEqual({
      contactId: null,
      customer: {
        name: 'Softfit Co',
        taxId: '',
        branchCode: '00000',
        address: '1 Rd',
        contactPerson: '',
        phone: '081',
        email: 'o@x.co',
      },
    });
  });

  it('with a contact it uses that contact and fills its empty fields from the shop', async () => {
    h.prefill.mockResolvedValue({ ...shop, existingContactId: 'c1' });
    h.contact.mockResolvedValue({
      name: 'Softfit Ltd',
      taxId: '0105500000001',
      branchCode: '00001',
      address: null,
      contactPerson: 'Bo',
      phone: null,
      email: 'acc@x.co',
    });
    const r = await fetchShopCustomer('t1');
    expect(r.contactId).toBe('c1');
    expect(r.customer).toMatchObject({
      name: 'Softfit Ltd',
      taxId: '0105500000001',
      branchCode: '00001',
      address: '1 Rd',
      contactPerson: 'Bo',
      phone: '081',
      email: 'acc@x.co',
    });
  });
});
