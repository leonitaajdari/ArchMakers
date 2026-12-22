// Stands in for a payment provider, which isn't chosen yet (docs/stack.md).
// Development only: no money moves, and no card data is asked for or stored.
// In production there is no provider, so nobody can get Pro without paying.
import { env } from '../../config/env.js';

export const isPaymentAvailable = () => !env.isProduction;

/** @returns {boolean} did the payment go through? */
export function chargeTestPayment({ outcome }) {
  if (!isPaymentAvailable()) return false;
  return outcome !== 'fail';
}
