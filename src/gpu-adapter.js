// Shared by the in-game label and the dedicated GPU checks in scripts/.
export function classifyGPUAdapter(info = {}, fallbackName = '') {
  const vendor = String(info.vendor || '').trim();
  const architecture = String(info.architecture || '').trim();
  const device = String(info.device || '').trim();
  const description = String(info.description || fallbackName || '').trim();
  const combined = `${vendor} ${architecture} ${device} ${description}`.toLowerCase();

  const isSoftware = Boolean(info.isFallbackAdapter) || /swiftshader|llvmpipe|microsoft basic|warp|software/.test(combined);
  const isNvidia = /nvidia|geforce|rtx|gtx|quadro|ampere|ada|turing|blackwell/.test(combined);
  const isAmd = /\bamd\b|radeon|rdna/.test(combined);
  const isIntel = /\bintel\b|iris|uhd|gen-12|xe-lp/.test(combined);
  const isApple = /\bapple\b/.test(combined);

  const isDiscrete = !isSoftware && (isNvidia || (isAmd && !/integrated|vega\s*[0-9]\b|610m|680m|780m/.test(combined)));
  const isIntegrated = !isSoftware && !isDiscrete && (isIntel || isAmd);
  const tier = isSoftware ? 'software' : (isDiscrete ? 'discrete' : (isApple ? 'apple' : (isIntegrated ? 'integrated' : 'unknown')));

  let shortLabel = '';
  if (isSoftware) shortLabel = '软件渲染';
  else if (isNvidia) shortLabel = description && /rtx|gtx|geforce/i.test(description) ? description.replace(/^NVIDIA\s+/i, '').slice(0, 22) : 'NVIDIA 独显';
  else if (isDiscrete && isAmd) shortLabel = 'AMD 独显';
  else if (isIntel) shortLabel = 'Intel 核显';
  else if (isApple) shortLabel = 'Apple GPU';
  else if (vendor) shortLabel = vendor.toUpperCase();

  return {
    vendor,
    architecture,
    device,
    description,
    tier,
    isDiscrete,
    isIntegrated,
    isSoftware,
    shortLabel,
  };
}
