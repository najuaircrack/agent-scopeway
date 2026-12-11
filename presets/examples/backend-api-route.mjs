export function problem(status, title, detail, instance) {
  return {
    status,
    headers: { 'content-type': 'application/problem+json' },
    body: {
      type: `https://httpstatuses.io/${status}`,
      title,
      status,
      detail,
      ...(instance ? { instance } : {})
    }
  };
}

export function validateCreateOrder(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }
  const itemId = typeof payload.itemId === 'string' ? payload.itemId.trim() : '';
  const quantity = payload.quantity;
  if (!/^[a-z0-9_-]{1,64}$/i.test(itemId)) {
    return { ok: false, error: 'Field "itemId" must be a 1..64 character identifier.' };
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
    return { ok: false, error: 'Field "quantity" must be an integer between 1 and 100.' };
  }
  return { ok: true, value: { itemId, quantity } };
}

export async function createOrderHandler({ session, body, store, path = '/orders' }) {
  if (!session?.userId) {
    return problem(401, 'Unauthorized', 'Authentication is required to create an order.', path);
  }
  const parsed = validateCreateOrder(body);
  if (!parsed.ok) {
    return problem(400, 'Bad Request', parsed.error, path);
  }
  try {
    const order = await store.create({
      ownerId: session.userId,
      itemId: parsed.value.itemId,
      quantity: parsed.value.quantity
    });
    return { status: 201, headers: { 'content-type': 'application/json' }, body: { data: order } };
  } catch (error) {
    if (error?.code === 'OUT_OF_STOCK') {
      return problem(409, 'Conflict', 'Requested item is currently out of stock.', path);
    }
    return problem(500, 'Internal Server Error', 'Unable to create order.', path);
  }
}
