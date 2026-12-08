function enabled() {
  return process.env.MELHOR_ENVIO_ENABLED === 'true';
}

function shippingError(status, message) {
  return Object.assign(new Error(message), { shippingStatus: status });
}

function is473ml(beer) {
  return /^473\s*ml$/i.test(String(beer?.volume || '').trim());
}

function pilotWeight(lines, beerMap, componentBeers) {
  const quantity = lines.reduce((total, line) => total + line.quantity, 0);
  if (quantity >= 1 && quantity <= 12 && quantity !== 3 &&
      lines.every(line => line.item_type === 'beer' && is473ml(beerMap.get(line.beer_slug)))) {
    // 490 g per can and 620 g for the box and protective packing.
    return Math.ceil((quantity * 490 + 620) / 100) / 10;
  }

  const [kit] = lines;
  if (lines.length !== 1 || kit.item_type !== 'kit' || kit.quantity !== 1) return null;
  const name = kit.beer_name_snapshot.toLowerCase().trim();
  let cans = 0, cups = 0;
  for (const component of kit.components_snapshot) {
    if (component.beer_id && is473ml(componentBeers.get(component.beer_id))) {
      cans += component.quantity;
    } else if (component.inventory_item_id && /\bcopos?\b/i.test(component.name)) {
      cups += component.quantity;
    } else {
      return null;
    }
  }
  if (/^kit de leve\b/.test(name) && cans === 3 && cups === 0) return 2;
  if (/^kit de boa\b/.test(name) && cans === 6 && cups === 1) return 3.9;
  if (/^kit medalh?istas?\b/.test(name) && cans === 5 && cups === 1) return 3.4;
  return null;
}

async function quote(address, lines, subtotal, beerMap = new Map(), componentBeers = new Map(), kitMap = new Map()) {
  const cep = String(address?.cep || '').trim().replace('-', '');
  if (!/^\d{8}$/.test(cep)) throw shippingError(400, 'Informe um CEP válido.');
  const lookup = await fetch(`https://viacep.com.br/ws/${cep}/json/`, {
    signal: AbortSignal.timeout(5000)
  });
  if (!lookup.ok) throw shippingError(503, 'Não foi possível consultar o CEP agora.');
  const location = await lookup.json();
  if (location.erro || !location.ibge || !location.localidade || !location.uf) {
    throw shippingError(400, 'CEP não encontrado.');
  }
  const destination = { cep, city: location.localidade, state: location.uf };
  if (String(location.ibge) === '3548906') {
    return { destination, options: [{ id: 'local', label: 'Entrega em São Carlos', cents: 1000 }] };
  }
  const { MELHOR_ENVIO_TOKEN, MELHOR_ENVIO_ORIGIN_CEP, MELHOR_ENVIO_CONTACT_EMAIL,
    MELHOR_ENVIO_BOXES, MELHOR_ENVIO_SANDBOX } = process.env;
  if (!MELHOR_ENVIO_TOKEN || !/^\d{8}$/.test(MELHOR_ENVIO_ORIGIN_CEP || '') ||
      !MELHOR_ENVIO_CONTACT_EMAIL) {
    throw shippingError(503, 'O envio por transportadora está indisponível no momento.');
  }
  const quantities = new Map();
  for (const line of lines) {
    const key = `${line.item_type}:${line.beer_slug}`;
    quantities.set(key, (quantities.get(key) || 0) + line.quantity);
  }
  const cartKey = [...quantities].sort(([a], [b]) => a.localeCompare(b))
    .map(([key, quantity]) => `${key}=${quantity}`).join(',');
  const boxes = JSON.parse(MELHOR_ENVIO_BOXES || '{}');
  // The estimated package is only available for sandbox quotes.
  const sandbox = MELHOR_ENVIO_SANDBOX !== 'false';
  const weightEstimate = sandbox ? pilotWeight(lines, beerMap, componentBeers) : null;
  const pilotBox = weightEstimate ? { width: 20, height: 15.7, length: 26.5, weight: weightEstimate, services: [3] } : null;
  // Each registered unit ships in its own closed package.
  const configured = lines.map(line => {
    const product = (line.item_type === 'kit' ? kitMap : beerMap).get(line.beer_slug);
    if (!product?.shipping_package) return null;
    return {
      width: product.shipping_width, height: product.shipping_height,
      length: product.shipping_length, weight: product.shipping_weight,
      insurance: line.unit_price
    };
  });
  let services, volumes;
  if (lines.length && configured.every(Boolean)) {
    services = [3];
    if (!lines.every(line => Number.isSafeInteger(line.quantity) && line.quantity > 0 && line.quantity <= 24)) {
      throw shippingError(422, 'Quantidade inválida para envio.');
    }
    volumes = configured.flatMap((volume, i) => Array(lines[i].quantity).fill(volume));
  } else {
    const box = boxes[cartKey] || pilotBox;
    if (!box) throw shippingError(422, 'Este carrinho ainda não está disponível para envio por transportadora.');
    const { width, height, length, weight } = box;
    services = box.services;
    volumes = [{ width, height, length, weight, insurance: subtotal }];
  }
  if (!volumes.every(({width, height, length, weight}) =>
      [width, height, length, weight].every(value => Number.isFinite(value) && value > 0)) ||
      !Array.isArray(services) || !services.length ||
      !services.every(value => Number.isSafeInteger(value) && value > 0)) {
    throw shippingError(503, 'O envio para este carrinho está indisponível.');
  }
  const host = sandbox ? 'sandbox.melhorenvio.com.br' : 'melhorenvio.com.br';
  const response = await fetch(`https://${host}/api/v2/me/shipment/calculate`, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: `Bearer ${MELHOR_ENVIO_TOKEN}`,
      'User-Agent': `Cervejando com Diego (${MELHOR_ENVIO_CONTACT_EMAIL})`,
      Accept: 'application/json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: { postal_code: MELHOR_ENVIO_ORIGIN_CEP },
      to: { postal_code: cep },
      volumes,
      services: services.join(',')
    })
  });
  if (!response.ok) throw shippingError(503, 'Não foi possível consultar a transportadora agora.');
  const result = await response.json();
  if (!Array.isArray(result)) throw shippingError(503, 'A transportadora retornou uma cotação inválida.');
  const options = result.filter(service => services.includes(Number(service.id)) && !service.error)
    .map(service => ({
      id: String(service.id),
      label: [service.company?.name, service.name].filter(Boolean).join(' · '),
      cents: Math.round(Number(service.custom_price ?? service.price) * 100),
      days: Number(service.custom_delivery_time ?? service.delivery_time)
    })).filter(service => service.label && Number.isSafeInteger(service.cents) && service.cents > 0 &&
      Number.isInteger(service.days) && service.days > 0);
  return { destination, options, sandbox };
}

module.exports = { enabled, quote };
