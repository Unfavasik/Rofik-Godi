import { supabase } from './supabase';
import { Capacitor, registerPlugin } from '@capacitor/core';

type CreateOrderResponse = {
  razorpayOrderId: string;
  keyId: string;
  amount: number;
  currency: 'INR';
  orderNumber: string;
  prefill: { name: string; email: string; contact: string };
};

type VerifyResponse = { verified: true; orderNumber: string; paymentStatus: 'paid' };
type RazorpaySuccess = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill: { name: string; email: string; contact: string };
  theme: { color: string };
  webview_intent?: boolean;
  handler: (response: RazorpaySuccess) => void | Promise<void>;
  modal: { ondismiss: () => void };
};

type RazorpayInstance = {
  open: () => void;
  on: (event: 'payment.failed', callback: (response: { error?: { description?: string } }) => void) => void;
};

type NativeRazorpayPlugin = {
  openCheckout: (options: {
    key: string;
    amount: number;
    currency: string;
    name: string;
    description: string;
    orderId: string;
    email: string;
    contact: string;
    themeColor: string;
  }) => Promise<{
    razorpay_payment_id: string;
    razorpay_order_id: string;
    razorpay_signature: string;
  }>;
};

const NativeRazorpay = registerPlugin<NativeRazorpayPlugin>('NativeRazorpay');

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

let checkoutScriptPromise: Promise<void> | null = null;

export class RazorpayVerificationPendingError extends Error {
  readonly verificationPending = true;
  constructor(message: string) {
    super(message);
    this.name = 'RazorpayVerificationPendingError';
  }
}

function loadCheckoutScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  if (checkoutScriptPromise) return checkoutScriptPromise;

  checkoutScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-razorpay-checkout]');
    if (existing && window.Razorpay) {
      resolve();
      return;
    }
    if (existing) {
      existing.remove();
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpayCheckout = 'true';
    script.onload = () => {
      if (window.Razorpay) {
        resolve();
      } else {
        script.remove();
        reject(new Error('Razorpay Checkout could not be loaded.'));
      }
    };
    script.onerror = () => {
      script.remove();
      reject(new Error('Razorpay Checkout could not be loaded. Check your connection and retry.'));
    };
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    checkoutScriptPromise = null;
    throw error;
  });

  return checkoutScriptPromise!;
}

async function edgeErrorMessage(error: { message: string; context?: unknown }): Promise<string> {
  const context = error.context;
  if (context instanceof Response) {
    try {
      const body = await context.clone().json() as { error?: string; message?: string };
      if (body.error || body.message) return body.error || body.message || error.message;
    } catch {
      // Keep the SDK's safe fallback message when the response is not JSON.
    }
  }
  return error.message || 'Payment could not be verified. Check My Orders before retrying.';
}

export async function openRazorpayCheckout(orderNumber: string): Promise<VerifyResponse> {
  const client = supabase;
  if (!client) throw new Error('Supabase is not configured for this preview.');

  const { data: createData, error: createError } = await client.functions.invoke<CreateOrderResponse>(
    'create-razorpay-order',
    { body: { orderNumber } },
  );
  if (createError) throw new Error(await edgeErrorMessage(createError));
  if (!createData?.razorpayOrderId || !createData.keyId || !createData.amount) {
    throw new Error('Razorpay did not return a valid checkout order.');
  }

  if (Capacitor.isNativePlatform()) {
    const nativeResponse = await NativeRazorpay.openCheckout({
      key: createData.keyId,
      amount: createData.amount,
      currency: createData.currency,
      name: 'Rofik Godi Centre',
      description: `Pickup order #${createData.orderNumber}`,
      orderId: createData.razorpayOrderId,
      email: createData.prefill.email,
      contact: createData.prefill.contact,
      themeColor: '#007AFF',
    });
    const { data, error } = await client.functions.invoke<VerifyResponse>(
      'verify-razorpay-payment',
      { body: { ...nativeResponse, orderNumber: createData.orderNumber } },
    );
    if (error) {
      throw new RazorpayVerificationPendingError(await edgeErrorMessage(error));
    }
    if (!data?.verified || data.paymentStatus !== 'paid') {
      throw new RazorpayVerificationPendingError('Payment could not be confirmed yet. Check My Orders before retrying.');
    }
    return data;
  }

  await loadCheckoutScript();
  if (!window.Razorpay) throw new Error('Razorpay Checkout is unavailable in this browser.');

  return new Promise<VerifyResponse>((resolve, reject) => {
    let settled = false;
    const finish = (value: VerifyResponse | Error) => {
      if (settled) return;
      settled = true;
      if (value instanceof Error) reject(value);
      else resolve(value);
    };

    const checkout = new window.Razorpay!({
      key: createData.keyId,
      amount: createData.amount,
      currency: createData.currency,
      name: 'Rofik Godi Centre',
      description: `Pickup order #${createData.orderNumber}`,
      order_id: createData.razorpayOrderId,
      prefill: createData.prefill,
      theme: { color: '#007AFF' },
      handler: async (response) => {
        try {
          const { data, error } = await client.functions.invoke<VerifyResponse>(
            'verify-razorpay-payment',
            { body: { ...response, orderNumber: createData.orderNumber } },
          );
          if (error) {
            finish(new RazorpayVerificationPendingError(await edgeErrorMessage(error)));
            return;
          }
          if (!data?.verified || data.paymentStatus !== 'paid') {
            finish(new RazorpayVerificationPendingError('Payment could not be confirmed yet. Check My Orders before retrying.'));
            return;
          }
          finish(data);
        } catch (err) {
          finish(
            new RazorpayVerificationPendingError(
              err instanceof Error ? err.message : 'Payment could not be confirmed yet. Check My Orders before retrying.',
            ),
          );
        }
      },
      modal: {
        ondismiss: () => finish(new Error('Payment was not completed. You can retry from checkout.')),
      },
    });

    checkout.on('payment.failed', (response) => {
      finish(new Error(response.error?.description || 'Razorpay could not complete this payment. Please retry.'));
    });
    checkout.open();
  });
}
