import { fetchContact, fetchContactPrefill } from '../api';
import { type CustomerFields, customerOf } from './editor';

/**
 * A CoreUp shop as the customer form shows it. The shop's contact, when one exists, wins (it carries the tax id,
 * branch and contact person the team typed once); empty address / phone / email fall back to what the shop record has.
 * `contactId` lets the document be saved against that contact instead of creating a duplicate.
 */
export async function fetchShopCustomer(
  tenantId: string,
): Promise<{ contactId: string | null; customer: CustomerFields }> {
  const p = await fetchContactPrefill(tenantId);
  const shop = customerOf({
    name: p.name,
    taxId: null,
    branchCode: null,
    address: p.address,
    contactPerson: null,
    phone: p.phone,
    email: p.email,
  });
  if (!p.existingContactId) return { contactId: null, customer: shop };
  const c = customerOf(await fetchContact(p.existingContactId));
  return {
    contactId: p.existingContactId,
    customer: {
      ...c,
      address: c.address || shop.address,
      phone: c.phone || shop.phone,
      email: c.email || shop.email,
    },
  };
}
